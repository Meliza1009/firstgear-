import type { PoolClient } from 'pg';
import { notify } from '../../lib/notify.js';
import { puneTimestamp } from './resources.js';

export async function clearLessonReminders(client: PoolClient, lessonId: number) {
  await client.query('DELETE FROM notifications WHERE read_at IS NULL AND dedupe_key LIKE $1',
    [`lesson:${lessonId}:%`]);
}

export async function lessonNotice(client: PoolClient, lessonId: number, action: 'booked' | 'moved' | 'cancelled',
  previousInstructor?: number, includeLearner = true) {
  const { rows: [lesson] } = await client.query(
    `SELECT l.starts_at, s.user_id AS learner, i.user_id AS instructor, old.user_id AS previous
       FROM lessons l JOIN learners s ON s.id=l.learner_id JOIN instructors i ON i.id=l.instructor_id
       LEFT JOIN instructors old ON old.id=$2 WHERE l.id=$1`, [lessonId, previousInstructor],
  );
  const time = puneTimestamp(lesson.starts_at).slice(0, 16).replace('T', ' ');
  const recipients = new Set([lesson.instructor, lesson.previous, includeLearner && lesson.learner]);
  for (const userId of recipients) {
    if (userId) await notify(client, {
      userId, kind: `lesson_${action}`, title: `Lesson ${action}`,
      body: `Lesson #${lessonId} ${action}. Scheduled time ${time} IST.`,
    });
  }
}
