import type { PoolClient } from 'pg';
import { conflict } from '../../lib/errors.js';
import { lockLearnerIfFree, reserveVehicle, type Period } from './resources.js';

export { rankTestCars } from './resources.js';

type TestReservation = Period & { testId: number; learnerId: number; vehicleId: number | null };

// Licensing writes the test in this transaction before replacing its hold.
// Exclude that row, even for a new test or one without a school vehicle.
export async function replaceTestReservations(client: PoolClient, input: TestReservation) {
  const { testId, learnerId, vehicleId } = input;
  if (!await lockLearnerIfFree(client, learnerId, input, { drivingTestId: testId })) {
    throw conflict('LEARNER_BUSY', 'The learner already has a booking at that time.');
  }
  await client.query('DELETE FROM reservations WHERE driving_test_id=$1', [testId]);
  await client.query(
    `INSERT INTO reservations(driving_test_id,learner_id,during)
     VALUES ($1,$2,tstzrange($3,$4,'[)'))`,
    [testId, learnerId, input.startsAt, input.endsAt],
  );
  if (vehicleId !== null) {
    await reserveVehicle(client, vehicleId, input, { drivingTestId: testId });
  }
}
