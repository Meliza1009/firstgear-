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

// Use the caller's transaction, including any course or lesson it has just saved.
// The history exposes document types, never file contents or credentials.
export async function learnerHistory(db: Database, learnerId: number): Promise<HistoryEvent[]> {
  const { rows } = await db.query<HistoryEvent>(`
    SELECT created_at AS at, 'enquiry' AS type,
           initcap(replace(source, '_', ' ')) || ' about ' || vehicle_type || ' lessons' AS text
    FROM enquiries WHERE learner_id = $1
    UNION ALL
    SELECT e.enrolled_at, 'enrolment', 'Enrolled in ' || c.name
    FROM enrolments e JOIN courses c ON c.id = e.course_id WHERE e.learner_id = $1
    UNION ALL
    SELECT e.signed_at, 'signature', 'Signed enrolment form for ' || c.name
    FROM enrolments e JOIN courses c ON c.id = e.course_id
    WHERE e.learner_id = $1 AND e.signed_at IS NOT NULL
    UNION ALL
    SELECT uploaded_at, 'document', 'Uploaded ' || replace(kind, '_', ' ')
    FROM files WHERE learner_id = $1 AND kind <> 'signature'
    UNION ALL
    SELECT coalesce(l.cancelled_at, l.completed_at, l.starts_at),
           CASE WHEN l.kind = 'trial' THEN 'trial' ELSE 'lesson' END,
           CASE WHEN l.needs_reschedule THEN 'Needs rescheduling'
                WHEN l.status = 'no_show' THEN 'Did not attend'
                WHEN l.status = 'cancelled_late' THEN 'Late cancellation'
                WHEN l.status = 'completed' THEN 'Completed ' || l.actual_minutes || ' min'
                ELSE initcap(l.status) END || ' · ' || u.full_name || ' · ' || v.label
    FROM lessons l JOIN instructors i ON i.id = l.instructor_id
    JOIN users u ON u.id = i.user_id JOIN vehicles v ON v.id = l.vehicle_id
    WHERE l.learner_id = $1
    UNION ALL
    SELECT s.attended_on::timestamp AT TIME ZONE 'Asia/Kolkata', 'session',
           initcap(replace(s.kind, '_', ' ')) || ' session'
    FROM course_sessions s JOIN enrolments e ON e.id = s.enrolment_id WHERE e.learner_id = $1
    UNION ALL
    SELECT submitted_at, 'practice_test', 'Scored ' || score || '/' || total
    FROM quiz_attempts WHERE learner_id = $1
    UNION ALL
    SELECT issued_on::timestamp AT TIME ZONE 'Asia/Kolkata', 'licence',
           'Learner’s licence issued for ' || vehicle_type
    FROM learner_licences WHERE learner_id = $1
    UNION ALL
    SELECT coalesce(outcome_recorded_at, starts_at), 'driving_test',
           'Attempt ' || attempt_no || ' · ' || CASE WHEN needs_reschedule THEN 'Needs rescheduling' ELSE initcap(outcome) END
    FROM driving_tests WHERE learner_id = $1
    UNION ALL
    SELECT created_at, 'review', 'Rated the course ' || rating || '/5'
    FROM reviews WHERE learner_id = $1
    UNION ALL
    SELECT created_at, 'invoice', 'Issued ' || invoice_no FROM invoices WHERE learner_id = $1
    UNION ALL
    SELECT p.received_at, 'payment', p.receipt_no || ' · ' || upper(p.method) || ' payment for ' || i.invoice_no
    FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE i.learner_id = $1
    ORDER BY at DESC, type, text`, [learnerId]);
  return rows;
}
