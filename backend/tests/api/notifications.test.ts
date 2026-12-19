import '../setup.js';
import { expect, it } from 'vitest';
import { db } from '../../src/app.js';
import { notify } from '../../src/lib/notify.js';
import { integration, fixture } from './fixtures.js';

integration('Notification inbox', () => {
  it('deduplicates inside a transaction, rolls back, and marks only the signed-in inbox', async () => {
    const { api, createUser, pool } = await fixture();
    const owner = await createUser('owner');
    const other = await createUser('office');
    const notice = { userId: owner.id, title: 'Test booked', kind: 'test_booked', body: 'At 07:00.' };
    await expect(db!.withTransaction(async client => {
      await notify(client, notice);
      throw new Error('rollback');
    })).rejects.toThrow('rollback');
    await db!.withTransaction(async client => {
      await notify(client, { ...notice, dedupeKey: 'test:1' });
      await notify(client, { ...notice, dedupeKey: 'test:1' });
      await notify(client, { ...notice, userId: other.id, dedupeKey: 'test:1' });
      for (let i = 0; i < 50; i++) await notify(client, notice);
    });
    const inbox = (auth: string) => api().get('/api/notifications').set('Authorization', auth).expect(200);
    const { body } = await inbox(owner.auth);
    expect(body.unread).toBe(51);
    expect(body.items).toHaveLength(50);
    const path = '/api/notifications/' + body.items[0].id + '/read';
    await api().post(path).set('Authorization', other.auth).expect(404);
    await api().post(path).set('Authorization', owner.auth).expect(204);
    const first = await inbox(owner.auth);
    expect(first.body.unread).toBe(50);
    await api().post(path).set('Authorization', owner.auth).expect(204);
    expect((await inbox(owner.auth)).body.items[0].readAt).toBe(first.body.items[0].readAt);
    await api().post('/api/notifications/read-all').set('Authorization', owner.auth).expect(204);
    expect((await inbox(owner.auth)).body.unread).toBe(0);
    expect((await inbox(other.auth)).body.unread).toBe(1);
    expect((await pool.query('SELECT id FROM notifications WHERE read_at IS NULL')).rowCount).toBe(1);
  });
});
