import type { Reservations } from '../../app.js';
import { conflict } from '../../lib/errors.js';
import { addDays } from '../../lib/time.js';
import type { Outcome } from './schemas.js';

type Dates = { earliestTestOn: string; expiresOn: string };

type Progress = {
  documents: string[];
  llTestOn: string | null;
  earliestTestOn: string | null;
  expiresOn: string | null;
  outcome: Outcome | 'scheduled' | null;
};

export function stage(progress: Progress, today: string) {
  if (progress.outcome === 'passed') return 'Passed';
  if (progress.outcome === 'failed') return 'Failed, needs new test date';
  if (progress.outcome === 'scheduled') return 'Test booked';
  if (progress.expiresOn && progress.earliestTestOn) {
    if (today > progress.expiresOn) return 'Licence expired';
    if (today < progress.earliestTestOn) return 'Waiting (30 days)';
    return 'Eligible for test';
  }
  if (progress.llTestOn) return "Learner's licence test scheduled";
  const complete = ['id_proof', 'address_proof', 'photo'].every(kind => progress.documents.includes(kind));
  return complete ? 'Documents collected' : 'Documents pending';
}

export function flags(daysToExpiry: number | null, reminderDays: number, passed: boolean) {
  return !passed && daysToExpiry !== null && daysToExpiry >= 0 && daysToExpiry <= reminderDays
    ? ['LICENCE_EXPIRING']
    : [];
}

export function checkTestDate(licence: Dates | undefined, date: string): asserts licence is Dates {
  if (!licence) throw conflict('NO_LICENCE', 'Record a learner’s licence first.');
  const { earliestTestOn, expiresOn } = licence;
  if (date < earliestTestOn) {
    throw conflict('TEST_TOO_EARLY', 'Choose a date at least 30 days after issue.', { earliestTestOn });
  }
  if (date > expiresOn) {
    throw conflict('LICENCE_EXPIRED', 'Choose a date on or before expiry.', { expiresOn });
  }
}

export function retestDates(licence: Dates, today: string) {
  const tomorrow = addDays(today, 1);
  return {
    earliestRetestOn: tomorrow > licence.earliestTestOn ? tomorrow : licence.earliestTestOn,
    licenceExpiresOn: licence.expiresOn,
  };
}

type RankedCars = Awaited<ReturnType<Reservations['rankTestCars']>>;

export function rankCars(cars: RankedCars) {
  return [...cars].sort((a, b) => b.practiceMinutes - a.practiceMinutes || a.vehicleId - b.vehicleId);
}

export function unavailable(alternatives: RankedCars) {
  return conflict('VEHICLE_UNAVAILABLE', 'That car is unavailable. Choose another car or time.', { alternatives });
}

export function selectCar(ranked: RankedCars, requested?: number) {
  // A busy favourite needs an office decision. Never silently substitute a lower-ranked car.
  const car = requested === undefined ? ranked[0] : ranked.find(row => row.vehicleId === requested);
  if (!car?.free) throw unavailable(ranked);
  return car.vehicleId;
}
