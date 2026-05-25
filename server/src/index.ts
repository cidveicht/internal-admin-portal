import { buildApp } from './app';
import { config } from './config';
import { log } from './logger';
import { pool } from './db/pool';

const app = buildApp();
const server = app.listen(config.port, () => {
  log.info(`API listening on :${config.port}`);
});

function shutdown(signal: string): void {
  log.info(`received ${signal}, shutting down`);
  server.close(err => {
    if (err) {
      log.error('http server close failed', { err: err.message });
      process.exit(1);
    }
    pool.end().finally(() => process.exit(0));
  });
  // hard timeout: if something is hanging we'd rather a clean exit than
  // k8s killing us
  setTimeout(() => {
    log.warn('forced shutdown after 10s');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));
