import type { PoolClient } from 'pg';
import { clock } from '../../clock.js';
import { withTransaction } from '../../db/pool.js';
import { addDays, instantFromIst, isoIst, istDate } from '../../lib/time.js';

type Period = 'today' | 'week' | 'month';
type IncomeSource = 'course_fee' | 'extra_lesson' | 'licence_service' | 'refresher';

function firstDay(period: Period, today: string) {
  if (period === 'month') return today.slice(0, 8) + '01';
  if (period === 'today') return today;
  // Noon in Pune has the same weekday in UTC. Count back to Monday.
  const weekday = instantFromIst(today, 12 * 60).getUTCDay();
  return addDays(today, -((weekday + 6) % 7));
}

async function income(db: PoolClient, from: string, to: string) {
  // Licence-service additions may omit the course on the line itself.
  const { rows } = await db.query<{
    category: IncomeSource | 'gst' | 'government_fee';
    courseId: number | null;
    amount: number;
  }>(`
    SELECT l.category, coalesce(l.course_id, e.course_id) AS "courseId", sum(l.amount_paise) AS amount
    FROM invoices i JOIN invoice_lines l ON l.invoice_id = i.id
    LEFT JOIN enrolments e ON e.id = i.enrolment_id
    WHERE i.issued_on BETWEEN $1 AND $2
    GROUP BY l.category, coalesce(l.course_id, e.course_id)`, [from, to]);

  const bySource = { course_fee: 0, extra_lesson: 0, licence_service: 0, refresher: 0 };
  const amounts = new Map<number, number>();
  let gstPaise = 0;
  let governmentFeesPaise = 0;
  for (const { category, courseId, amount } of rows) {
    if (category === 'gst') gstPaise += amount;
    else if (category === 'government_fee') governmentFeesPaise += amount;
    else {
      bySource[category] += amount;
      if (courseId != null) amounts.set(courseId, (amounts.get(courseId) ?? 0) + amount);
    }
  }

  const courses = await db.query<{ id: number; name: string }>('SELECT id, name FROM courses ORDER BY id');
  const byCourse = courses.rows.map(({ id, name }) => ({ courseId: id, name, amountPaise: amounts.get(id) ?? 0 }));
  return { bySource, byCourse, gstPaise, governmentFeesPaise };
}

async function fleetCosts(db: PoolClient, from: string, to: string, start: Date, now: Date) {
  // Aggregate independently so a vehicle with multiple services and fuel entries is counted once.
  const { rows } = await db.query<{
    vehicleId: number; label: string; servicePaise: number; fuelPaise: number; breakdowns: number;
  }>(`
    SELECT v.id AS "vehicleId", v.label, coalesce(s.cost, 0) AS "servicePaise",
           coalesce(f.cost, 0) AS "fuelPaise", coalesce(b.times, 0) AS breakdowns
    FROM vehicles v
    LEFT JOIN (SELECT vehicle_id, sum(cost_paise) AS cost FROM vehicle_services
               WHERE service_date BETWEEN $1 AND $2 GROUP BY vehicle_id) s ON v.id = s.vehicle_id
    LEFT JOIN (SELECT vehicle_id, sum(cost_paise) AS cost FROM vehicle_fuel
               WHERE fuel_date BETWEEN $1 AND $2 GROUP BY vehicle_id) f ON v.id = f.vehicle_id
    LEFT JOIN (SELECT vehicle_id, count(*) AS times FROM vehicle_unavailability
               WHERE kind = 'breakdown' AND starts_at BETWEEN $3 AND $4 GROUP BY vehicle_id) b ON v.id = b.vehicle_id
    ORDER BY v.id`, [from, to, start, now]);
  return rows.map(row => ({ ...row, totalPaise: row.servicePaise + row.fuelPaise }));
}

async function instructorPay(db: PoolClient, start: Date, now: Date) {
  // Round each lesson before summing. Use its historical rate, even if the instructor's rate later changed.
  const { rows } = await db.query<{ instructorId: number; name: string; minutes: number; payPaise: number }>(`
    SELECT i.id AS "instructorId", u.full_name AS name, sum(l.actual_minutes) AS minutes,
           sum((l.actual_minutes::bigint * l.pay_rate_paise + 30) / 60)::bigint AS "payPaise"
    FROM lessons l JOIN instructors i ON i.id = l.instructor_id JOIN users u ON u.id = i.user_id
    WHERE l.status = 'completed' AND l.completed_at BETWEEN $1 AND $2
    GROUP BY i.id, u.full_name ORDER BY i.id`, [start, now]);
  return rows;
}

export async function ownerReport(period: Period) {
  const now = clock.now();
  const to = istDate(now);
  const from = firstDay(period, to);
  const start = instantFromIst(from, 0);
  return withTransaction(async db => {
    // All sections must see the same snapshot if a payment is recorded while the report is loading.
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const { rows: [collected] } = await db.query<{ cash: number; card: number; upi: number }>(`
      SELECT coalesce(sum(amount_paise) FILTER (WHERE method = 'cash'), 0) AS cash,
             coalesce(sum(amount_paise) FILTER (WHERE method = 'card'), 0) AS card,
             coalesce(sum(amount_paise) FILTER (WHERE method = 'upi'), 0) AS upi
      FROM payments WHERE received_at BETWEEN $1 AND $2`, [start, now]);

    const { rows: [{ outstanding }] } = await db.query<{ outstanding: number }>(`
      SELECT coalesce((SELECT sum(l.amount_paise) FROM invoice_lines l
                       JOIN invoices i ON i.id = l.invoice_id WHERE i.issued_on <= $1), 0)
           - coalesce((SELECT sum(amount_paise) FROM payments WHERE received_at <= $2), 0) AS outstanding`,
    [to, now]);
    const { rows: [{ passed, attempts }] } = await db.query<{ passed: number; attempts: number }>(`
      SELECT count(*) FILTER (WHERE outcome = 'passed') AS passed, count(*) AS attempts
      FROM driving_tests WHERE attempt_no = 1 AND outcome IN ('passed', 'failed')
        AND outcome_recorded_at BETWEEN $1 AND $2`, [start, now]);
    const { rows: [{ enrolled, enquiries }] } = await db.query<{ enrolled: number; enquiries: number }>(`
      SELECT count(e.id) AS enrolled, count(*) AS enquiries
      FROM enquiries q LEFT JOIN enrolments e ON e.enquiry_id = q.id AND e.enrolled_at <= $2
      WHERE q.created_at BETWEEN $1 AND $2`, [start, now]);

    return {
      period, from, to, generatedAt: isoIst(now),
      income: await income(db, from, to),
      collected, outstandingPaise: outstanding,
      vehicles: await fleetCosts(db, from, to, start, now),
      firstTryPassRate: { passed, attempts, rate: attempts ? passed / attempts : null },
      enquiryConversion: { enrolled, enquiries, rate: enquiries ? enrolled / enquiries : null },
      instructorPay: await instructorPay(db, start, now),
    };
  });
}

// Whitelist only static labels, validated dates, IDs and numeric totals. Never export user-supplied text.
export function ownerCsv(report: Awaited<ReturnType<typeof ownerReport>>) {
  const { income, collected, vehicles, instructorPay, firstTryPassRate, enquiryConversion } = report;
  const rows = [
    ['Metric', 'Total', 'Unit'],
    ['Period', report.period, ''], ['From', report.from, ''], ['To', report.to, ''],
    ...Object.entries(income.bySource).map(([source, value]) => [source, value, 'paise']),
    ...income.byCourse.map(row => ['Course ' + row.courseId, row.amountPaise, 'paise']),
    ['GST', income.gstPaise, 'paise'], ['Government fees', income.governmentFeesPaise, 'paise'],
    ...Object.entries(collected).map(([method, value]) => [method, value, 'paise']),
    ['Still owed', report.outstandingPaise, 'paise'],
    ['First-try pass rate', firstTryPassRate.rate ?? 'not available', 'ratio'],
    ['Enquiry conversion', enquiryConversion.rate ?? 'not available', 'ratio'],
    ['Fuel', vehicles.reduce((total, row) => total + row.fuelPaise, 0), 'paise'],
    ['Service', vehicles.reduce((total, row) => total + row.servicePaise, 0), 'paise'],
    ['Breakdowns', vehicles.reduce((total, row) => total + row.breakdowns, 0), 'count'],
    ['Teaching time', instructorPay.reduce((total, row) => total + row.minutes, 0), 'minutes'],
    ['Instructor pay', instructorPay.reduce((total, row) => total + row.payPaise, 0), 'paise'],
  ];
  return rows.map(row => row.join(',')).join('\r\n') + '\r\n';
}
