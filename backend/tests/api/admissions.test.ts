import '../setup.js';
import { expect, it } from 'vitest';
import { clock } from '../../src/clock.js';
import { addDays, istDate } from '../../src/lib/time.js';
import { fixture, integration, trialIntegration } from './fixtures.js';

async function openEnquiry() {
  const { api, pool, createUser } = await fixture();
  const { auth } = await createUser('office');
  const { rows: [course] } = await pool.query(`INSERT INTO courses
    (code, name, vehicle_type, price_paise, lessons_included, lesson_minutes, includes_pickup)
    VALUES ('car', 'Car Learner', 'car', 750000, 20, 45, true) RETURNING id`);
  await pool.query(`INSERT INTO settings (key, value, description) VALUES
    ('gst_rate_bp', '1800', 'Sample rate'), ('prices_include_gst', 'true', 'Sample inclusive price')
    ON CONFLICT (key) DO NOTHING`);
  const { body: enquiry } = await api().post('/api/enquiries').set('Authorization', auth).send({
    source: 'call', vehicleType: 'car', courseId: course.id, wantsTrial: true, hasLearnerLicence: false,
    learner: { fullName: 'Asha Demo', phone: '0000000019', dateOfBirth: '2005-01-02' },
  }).expect(201);
  const enrolBody = {
    courseId: course.id, learnerEmail: 'asha@example.test', wantsPickup: false,
    wantsWomanInstructor: false, parent: { fullName: 'Demo Parent', email: 'parent@example.test' },
    governmentFees: [{ description: 'Sample fee', amountPaise: 15000 }],
  };
  const enrol = () => api().post(`/api/enquiries/${enquiry.id}/enrol`).set('Authorization', auth).send(enrolBody);
  return { api, pool, createUser, auth, enquiry, enrol, enrolBody };
}

async function enrolLearner() {
  const setup = await openEnquiry();
  const { body } = await setup.enrol().expect(201);
  const { email, temporaryPassword } = body.learnerLogin;
  const login = await setup.api().post('/api/auth/login').send({ email, password: temporaryPassword }).expect(200);
  return {
    ...setup, enrolment: body.enrolment, learnerAuth: 'Bearer ' + login.body.token,
    learnerId: setup.enquiry.learner.id,
  };
}

integration('Admissions', () => {
  it('A28 tracks follow-ups without closing open enquiries or duplicating a learner', async () => {
    const { api, auth, enquiry, pool } = await openEnquiry();
    const today = istDate(clock.now());
    expect(enquiry.followUpOn).toBe(addDays(today, 1));
    const { body: second } = await api().post('/api/enquiries').set('Authorization', auth).send({
      source: 'walk_in', vehicleType: 'car', wantsTrial: false, hasLearnerLicence: false,
      learnerId: enquiry.learner.id, followUpOn: addDays(today, -1),
    }).expect(201);
    expect((await pool.query('SELECT id FROM learners')).rowCount).toBe(1);
    const list = async () => (await api().get('/api/enquiries?status=open').set('Authorization', auth)
      .expect(200)).body.map((row: { id: number }) => row.id);
    expect(await list()).toEqual([second.id, enquiry.id]);

    const url = '/api/enquiries/' + second.id;
    const changes = { followUpOn: addDays(today, 3), notes: 'Call back at 5' };
    const { body } = await api().patch(url).set('Authorization', auth).send(changes).expect(200);
    expect(body).toMatchObject({ ...changes, status: 'open' });
    expect(await list()).toEqual([enquiry.id, second.id]);
    await api().patch(url).set('Authorization', auth).send({}).expect(400);
    await api().patch(url).set('Authorization', auth).send({ followUpOn: null }).expect(400);
    const closed = await api().patch(url).set('Authorization', auth).send({ status: 'closed' }).expect(200);
    expect(closed.body).toMatchObject({ ...changes, status: 'closed' });
    expect(await list()).toEqual([enquiry.id]);
  });

  it('A2 requires a birth date, validates it and saves it atomically with enrolment', async () => {
    const { api, pool, auth, enrolBody } = await openEnquiry();
    const { body: enquiry } = await api().post('/api/enquiries').set('Authorization', auth).send({
      source: 'call', vehicleType: 'car', wantsTrial: false, hasLearnerLicence: false,
      learner: { fullName: 'Demo Learner', phone: '00000 00091' },
    }).expect(201);
    const result = await api().get('/api/learners?q=0000000091').set('Authorization', auth).expect(200);
    expect(result.body.map((row: { id: number }) => row.id)).toEqual([enquiry.learner.id]);

    const submit = (changes: object) => api().post(`/api/enquiries/${enquiry.id}/enrol`)
      .set('Authorization', auth).send({ ...enrolBody, ...changes });
    const missing = await submit({}).expect(400);
    expect(missing.body.details[0].path).toBe('dateOfBirth');
    await submit({ dateOfBirth: addDays(istDate(clock.now()), 1) }).expect(400);
    const dateOfBirth = addDays(istDate(clock.now()), -17 * 365);
    await submit({ dateOfBirth, parent: { ...enrolBody.parent, email: enrolBody.learnerEmail } }).expect(409);
    const getDate = async () => (await pool.query('SELECT date_of_birth FROM learners WHERE id=$1',
      [enquiry.learner.id])).rows[0].date_of_birth;
    expect(await getDate()).toBeNull();
    await submit({ dateOfBirth }).expect(201);
    expect(await getDate()).toBe(dateOfBirth);
  });

  it('exposes linked login IDs only to staff and preserves a paying parent on further enrolment', async () => {
    const { api, auth, learnerId, learnerAuth, enrolBody } = await enrolLearner();
    const path = '/api/learners/' + learnerId;
    const profile = async (token: string) =>
      (await api().get(path).set('Authorization', token).expect(200)).body;
    const office = await profile(auth);
    expect(office.userId).toEqual(expect.any(Number));
    expect(office.parents).toEqual([{
      ...enrolBody.parent, userId: expect.any(Number), paysForCourse: false,
    }]);
    const self = await profile(learnerAuth);
    expect(self).not.toHaveProperty('userId');
    expect(self).not.toHaveProperty('parents');
    for (const paysForCourse of [true, false]) {
      await api().post(path + '/enrolments').set('Authorization', auth).send({
        ...enrolBody, parent: { ...enrolBody.parent, paysForCourse },
      }).expect(201);
      expect((await profile(auth)).parents[0].paysForCourse).toBe(true);
    }
  });

  it('A2 enrols the original learner exactly once under concurrent submissions', async () => {
    const { api, pool, createUser, auth, enrol, enrolBody, enquiry } = await openEnquiry();
    const responses = await Promise.all([enrol(), enrol()]);
    const [created, rejected] = responses.sort((a, b) => a.status - b.status);
    expect(created.status).toBe(201);
    expect(rejected.status).toBe(409);
    const { learner } = enquiry;
    const { enrolment, invoice, learnerLogin, parentLogin } = created.body;
    expect(enrolment.learnerId).toBe(learner.id);
    expect(invoice.totalPaise).toBe(765000);
    expect((await pool.query('SELECT pays_for_course FROM learner_parents WHERE learner_id = $1',
      [learner.id])).rows[0].pays_for_course).toBe(false);
    expect(Boolean(learnerLogin.temporaryPassword && parentLogin.temporaryPassword)).toBe(true);
    expect(rejected.body).toMatchObject({
      code: 'ENQUIRY_ALREADY_ENROLLED', details: { enrolmentId: enrolment.id },
    });
    for (const sql of ['SELECT id FROM learners', 'SELECT id FROM enrolments',
      'SELECT id FROM invoices', 'SELECT learner_id FROM learner_parents']) {
      expect((await pool.query(sql)).rowCount).toBe(1);
    }

    const instructor = await createUser('instructor');
    for (const q of ['asha', learner.phone, learner.learnerCode]) {
      const result = await api().get('/api/learners').set('Authorization', instructor.auth).query({ q }).expect(200);
      expect(result.body.map((row: { id: number }) => row.id)).toEqual([learner.id]);
    }
    await api().get(`/api/learners/${learner.id}/history`).set('Authorization', instructor.auth).expect(403);

    const extra = await api().post(`/api/learners/${learner.id}/enrolments`)
      .set('Authorization', auth).send(enrolBody).expect(201);
    expect(extra.body.learnerLogin).toBeNull();
    expect(extra.body.parentLogin).toBeUndefined();
  });

  it('A2 rolls back new logins and enrolment on a parent email conflict', async () => {
    const { api, pool, auth, enrolBody, enquiry } = await openEnquiry();
    const response = await api().post(`/api/enquiries/${enquiry.id}/enrol`).set('Authorization', auth).send({
      ...enrolBody, parent: { ...enrolBody.parent, email: enrolBody.learnerEmail.toUpperCase() },
    }).expect(409);
    expect(response.body.code).toBe('EMAIL_IN_USE');
    expect((await pool.query("SELECT id FROM users WHERE role IN ('learner', 'parent')")).rowCount).toBe(0);
    expect((await pool.query('SELECT user_id FROM learners')).rows[0].user_id).toBeNull();
    expect((await pool.query('SELECT id FROM enrolments')).rowCount).toBe(0);
  });

  it('A3 round-trips and replaces proof, keeps photos and rejects wrong type, size and owner', async () => {
    const { api, pool, learnerId, learnerAuth, createUser } = await enrolLearner();
    const path = `/api/learners/${learnerId}/files`;
    const put = (kind: string, type: string, bytes: Buffer) => api().post(path).query({ kind })
      .set('Authorization', learnerAuth).set('Content-Type', type).set('X-Filename', 'proof.pdf').send(bytes);
    const pdf = Buffer.from('%PDF-1.4\n%%EOF');
    const first = await put('id_proof', 'application/pdf', pdf).expect(201);
    const fileUrl = `/api/files/${first.body.id}`;
    const download = await api().get(fileUrl).set('Authorization', learnerAuth).expect(200);
    expect(download.body).toEqual(pdf);
    const second = Buffer.from('%PDF-1.5\n%%EOF');
    await put('id_proof', 'application/pdf', second).expect(201);
    expect((await api().get(fileUrl).set('Authorization', learnerAuth).expect(200)).body).toEqual(second);
    for (let i = 0; i < 2; i++) {
      await api().post(path).query({ kind: 'photo', filename: 'photo.jpg' }).set('Authorization', learnerAuth)
        .set('Content-Type', 'image/jpeg').send(Buffer.from('ffd8ffdbffd9', 'hex')).expect(201);
    }
    const list = await api().get(path).set('Authorization', learnerAuth).expect(200);
    expect(list.body).toHaveLength(3);
    for (const row of list.body) expect(row).not.toHaveProperty('content');
    const invalid = await put('photo', 'image/png', pdf).expect(400);
    expect(invalid.body.code).toBe('FILE_TYPE');
    const large = await put('photo', 'image/jpeg', Buffer.alloc(2097153)).expect(413);
    expect(large.body.code).toBe('FILE_TOO_LARGE');
    const other = await createUser('learner');
    await pool.query(`INSERT INTO learners (user_id, full_name, phone, created_at)
      VALUES ($1, 'Other Learner', '0000000020', $2) ON CONFLICT (user_id) DO NOTHING`, [other.id, clock.now()]);
    await api().get(fileUrl).set('Authorization', other.auth).expect(403);
    await api().get(path).set('Authorization', other.auth).expect(403);
  });

  it('A4 signs the displayed form once, preserving the timestamp and bytes', async () => {
    const { api, pool, enrolment, learnerAuth } = await enrolLearner();
    const path = `/api/enrolments/${enrolment.id}`;
    const form = await api().get(path).set('Authorization', learnerAuth).expect(200);
    expect(form.body.signedAt).toBeNull();
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const sign = () => api().post(path + '/sign').set('Authorization', learnerAuth)
      .send({ signaturePng: png.toString('base64') });
    const signed = await sign().expect(200);
    const repeat = await sign().expect(409);
    expect(repeat.body.code).toBe('ALREADY_SIGNED');
    const { rows } = await pool.query(`SELECT e.signed_at, e.form_text, f.content
      FROM enrolments e JOIN files f ON f.id = e.signature_file_id WHERE e.id = $1`, [enrolment.id]);
    expect(rows[0].signed_at.getTime()).toBe(Date.parse(signed.body.signedAt));
    expect(rows[0].form_text).toBe(form.body.formText);
    expect(rows[0].content).toEqual(png);
    expect((await pool.query("SELECT id FROM files WHERE kind = 'signature'")).rowCount).toBe(1);
  });
});

trialIntegration('Admissions with trial booking', () => {
  it('A2 keeps the same learner through enquiry, trial and enrolment', async () => {
    const { api, pool, createUser, enquiry, auth, enrol } = await openEnquiry();
    const instructor = await createUser('instructor');
    await pool.query(`INSERT INTO instructors (user_id, hourly_rate_paise) VALUES ($1, 20000)
      ON CONFLICT (user_id) DO NOTHING`, [instructor.id]);
    await pool.query("INSERT INTO vehicles (label, plate, vehicle_type) VALUES ('Car 1', 'DEMO-01', 'car')");
    await pool.query(`INSERT INTO settings (key, value, description) VALUES
      ('opening_time', '"06:00"', 'Open'), ('closing_time', '"20:00"', 'Close'),
      ('morning_shift', '{"start":"06:00","end":"13:00"}', 'Morning'),
      ('evening_shift', '{"start":"13:00","end":"20:00"}', 'Evening'),
      ('slot_step_minutes', '15', 'Slots') ON CONFLICT (key) DO NOTHING`);
    const startsAt = addDays(istDate(clock.now()), 1) + 'T07:00:00+05:30';
    const trial = await api().post(`/api/enquiries/${enquiry.id}/trial`).set('Authorization', auth)
      .send({ startsAt }).expect(201);
    expect(trial.body.learnerId).toBe(enquiry.learner.id);
    const result = await enrol().expect(201);
    expect(result.body.enrolment.learnerId).toBe(enquiry.learner.id);
    await enrol().expect(409);
    expect((await pool.query('SELECT id FROM learners')).rowCount).toBe(1);
  });
});
