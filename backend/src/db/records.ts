import type { Pool, PoolClient } from 'pg';
import { notFound } from '../lib/errors.js';

type Database = Pool | PoolClient;

export interface LessonCounts {
  entitled: number;
  counted: number;
  left: number;
  bookable: number;
}

export async function lessonCounts(db: Database, enrolmentId: number): Promise<LessonCounts> {
  const { rows: [row] } = await db.query<{
    entitled: number;
    counted: number;
    booked: number;
  }>(`
    SELECT e.lessons_purchased::bigint + e.extra_lessons AS entitled,
           count(l.id) FILTER (WHERE l.status IN ('completed', 'no_show', 'cancelled_late')) AS counted,
           count(l.id) FILTER (WHERE l.status = 'booked') AS booked
    FROM enrolments e LEFT JOIN lessons l ON l.enrolment_id = e.id
    WHERE e.id = $1 GROUP BY e.id
  `, [enrolmentId]);
  if (!row) throw notFound();
  return {
    entitled: row.entitled,
    counted: row.counted,
    left: row.entitled - row.counted,
    bookable: row.entitled - row.counted - row.booked,
  };
}

export interface HistoryEvent {
  at: Date;
  type: string;
  text: string;
}

export async function learnerHistory(db: Database, learnerId: number): Promise<HistoryEvent[]> {
  const { rows } = await db.query<HistoryEvent>(`
    SELECT created_at AS at, 'enquiry' AS type,
           'Enquiry received (' || replace(source, '_', ' ') || ')' AS text
    FROM enquiries WHERE learner_id = $1
    UNION ALL
    SELECT e.enrolled_at AS at, 'enrolment' AS type,
           'Enrolled in ' || c.name AS text
    FROM enrolments e JOIN courses c ON c.id = e.course_id
    WHERE e.learner_id = $1
    UNION ALL
    SELECT coalesce(l.completed_at, l.cancelled_at, l.created_at) AS at,
           'lesson' AS type,
           'Lesson ' || replace(l.status, '_', ' ') AS text
    FROM lessons l WHERE l.learner_id = $1
    UNION ALL
    SELECT created_at AS at, 'licence' AS type,
           'Learner licence recorded (' || vehicle_type || ')' AS text
    FROM learner_licences WHERE learner_id = $1
    UNION ALL
    SELECT coalesce(outcome_recorded_at, created_at) AS at, 'driving_test' AS type,
           'Driving test ' || outcome AS text
    FROM driving_tests WHERE learner_id = $1
    UNION ALL
    SELECT created_at AS at, 'invoice' AS type,
           'Invoice ' || invoice_no || ' issued' AS text
    FROM invoices WHERE learner_id = $1
    UNION ALL
    SELECT p.received_at AS at, 'payment' AS type,
           'Payment received (' || p.method || ')' AS text
    FROM payments p JOIN invoices i ON i.id = p.invoice_id
    WHERE i.learner_id = $1
    ORDER BY at DESC, type, text
  `, [learnerId]);
  return rows;
}
