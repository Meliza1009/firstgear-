import { istDate } from '../../lib/time.js';

interface Booking {
  startsAt: Date;
  endsAt: Date;
  learnerId: number;
}

export interface Lesson extends Booking {
  lessonId: number;
  instructorId: number;
  instructorName: string;
  learnerName: string;
}

export interface TestDrive extends Booking {
  drivingTestId: number;
}

// A gap points to the previous instructor, or the first instructor before the day's first trip.
export function traceFine(offenceAt: Date, lessons: Lesson[], tests: TestDrive[]) {
  const covers = (booking: Booking) => booking.startsAt <= offenceAt && offenceAt < booking.endsAt;
  const lesson = lessons.find(covers);
  const test = tests.find(covers);
  let before: Lesson | null = null;
  let after: Lesson | null = null;
  if (!lesson && !test) {
    const day = istDate(offenceAt);
    for (const row of lessons) {
      if (istDate(row.startsAt) !== day) continue;
      if (row.endsAt <= offenceAt && (!before || row.endsAt > before.endsAt)) before = row;
      if (row.startsAt > offenceAt && (!after || row.startsAt < after.startsAt)) after = row;
    }
  }
  const neighbour = before ?? after;
  const basis = lesson ? 'lesson' : test ? 'test' : neighbour ? 'between_lessons' : undefined;
  return {
    basis,
    lessonId: lesson?.lessonId ?? null,
    drivingTestId: test?.drivingTestId ?? null,
    instructorId: lesson?.instructorId ?? neighbour?.instructorId ?? null,
    learnerId: lesson?.learnerId ?? test?.learnerId ?? null,
    before, after,
  } as const;
}
