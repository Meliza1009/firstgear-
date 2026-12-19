import { app, db, loadModule } from './app.js';
import { clock } from './clock.js';
import { config } from './config.js';

async function start() {
  if (db) {
    const { rows } = await db.pool.query("SELECT value FROM settings WHERE key = 'clock_offset_seconds'");
    clock.setOffsetSeconds(Number(rows[0]?.value ?? 0));
  }

  const jobs = await loadModule<{ startReminderWorker(): () => void }>(
    './modules/notifications/jobs', ['startReminderWorker'],
  );
  const server = app.listen(config.port);
  server.once('error', () => {
    console.error('Unable to listen on the configured API port.');
    process.exitCode = 1;
    void db?.pool.end();
  });
  server.once('listening', () => {
    console.info('FirstGear listening on port', config.port);
    const stopWorker = jobs?.startReminderWorker();
    const shutdown = () => {
      stopWorker?.();
      server.close(async () => { await db?.pool.end(); });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  });
}

start().catch(async () => {
  console.error('API startup failed. Check database connectivity, migrations and worker exports.');
  process.exitCode = 1;
  await db?.pool.end();
});
