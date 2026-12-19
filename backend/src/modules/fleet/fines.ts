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

// Lessons come from the offence's Pune day. A neighbour is context, never an assignment.
export function traceFine(offenceAt: Date, lessons: Lesson[], tests: TestDrive[]) {
  const covers = (booking: Booking) => booking.startsAt <= offenceAt && offenceAt < booking.endsAt;
  const lesson = lessons.find(covers);
  const test = tests.find(covers);
  let before: Lesson | null = null;
  let after: Lesson | null = null;
  if (!lesson && !test) {
    for (const row of lessons) {
      if (row.endsAt <= offenceAt && (!before || row.endsAt > before.endsAt)) before = row;
      if (row.startsAt > offenceAt && (!after || row.startsAt < after.startsAt)) after = row;
    }
  }
  return {
    lessonId: lesson?.lessonId ?? null,
    drivingTestId: test?.drivingTestId ?? null,
    instructorId: lesson?.instructorId ?? null,
    learnerId: lesson?.learnerId ?? test?.learnerId ?? null,
    before, after,
  };
}
