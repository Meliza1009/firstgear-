import '../setup.js';
import { afterEach, expect, it } from 'vitest';
import { clock } from '../../src/clock.js';
import { instantFromIst } from '../../src/lib/time.js';
import { fixture, integration } from './fixtures.js';

integration('Lookups', () => {
  afterEach(() => clock.setTestNow(null));

  it('returns course prices and settings, filters by vehicle and restricts instructor pay', async () => {
    const { api, createUser, pool } = await fixture();
    const teacher = await createUser('instructor');
    const owner = await createUser('owner');
    const learner = await createUser('learner');
    const office = await createUser('office');
    const at = (minute: number) => instantFromIst('2026-12-21', minute);
    clock.setTestNow(at(360));
    const { rows: [instructor] } = await pool.query(`
      INSERT INTO instructors (user_id, hourly_rate_paise) VALUES ($1, 25000)
      ON CONFLICT (user_id) DO UPDATE SET hourly_rate_paise = 25000 RETURNING id`, [teacher.id]);
    await pool.query(`
      INSERT INTO instructor_absences (instructor_id, starts_at, ends_at, created_at)
      VALUES ($1, $2, $3, $4)`, [instructor.id, at(360), at(420), clock.now()]);
    await pool.query(`
      INSERT INTO courses (code, name, vehicle_type, price_paise, lessons_included, lesson_minutes)
      VALUES ('car', 'Car Learner', 'car', 750000, 20, 45)`);
    await pool.query(`
      INSERT INTO settings (key, value, description) VALUES ('quiz_ready_percent','80','Sample')
      ON CONFLICT (key) DO UPDATE SET value = excluded.value`);
    await pool.query("INSERT INTO skills (vehicle_type, name) VALUES ('car','Parking'), ('scooter','Balance')");
    const get = (path: string, auth: string) => api().get('/api/' + path).set('Authorization', auth);
    await api().get('/api/courses').expect(401);
    expect((await get('courses', learner.auth).expect(200)).body[0].pricePaise).toBe(750000);
    expect((await get('settings', learner.auth).expect(200)).body.quiz_ready_percent).toBe(80);
    expect((await get('skills?vehicleType=car', learner.auth).expect(200)).body)
      .toEqual([expect.objectContaining({ name: 'Parking' })]);
    const invalid = await get('skills?vehicleType=bus', office.auth).expect(400);
    expect(invalid.body.details[0].path).toBe('vehicleType');
    await get('instructors', learner.auth).expect(403);
    expect((await get('instructors', owner.auth).expect(200)).body[0])
      .toMatchObject({ hourlyRatePaise: 25000, absentNow: true });
    clock.setTestNow(at(420));
    for (const user of [office, teacher]) {
      const { body } = await get('instructors', user.auth).expect(200);
      expect(body[0].absentNow).toBe(false);
      expect(body[0]).not.toHaveProperty('hourlyRatePaise');
    }
  });
});
