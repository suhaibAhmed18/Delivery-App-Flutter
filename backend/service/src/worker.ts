import { Logger } from '@nestjs/common';
import pg from 'pg';
import { loadConfig } from './config.js';
import { Database } from './db/database.js';
import { Checkout } from './modules/ordering/checkout.js';
import { orderingHandlers } from './modules/ordering/outbox-handlers.js';
import { PgCheckoutStore } from './modules/ordering/pg-checkout-store.js';
import { StripeCardHolds } from './payments/card-holds.js';
import { OutboxWorker } from './platform/outbox.js';

/**
 * The outbox worker: timers and the calls to Stripe that follow a commit.
 * The same build as the API, started on its own (`pnpm start:worker`), so
 * a slow Stripe call never holds a request. Every topic any module enqueues
 * needs a handler here; a topic without one is retried, then set aside.
 */
async function main() {
  const config = loadConfig();
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    application_name: 'delivery-worker',
    max: 4,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    query_timeout: 5_000,
  });
  const db = new Database(pool);
  const checkout = new Checkout(
    new PgCheckoutStore(db),
    config.payments && new StripeCardHolds(config.payments.stripeSecretKey),
  );
  const handlers = orderingHandlers(checkout);
  const worker = new OutboxWorker(db, handlers);
  const logger = new Logger('Worker');
  worker.start();
  logger.log(`Worker started for ${[...handlers.keys()].join(', ')}`);

  const stop = async () => {
    await worker.stop();
    await pool.end();
    process.exit(0);
  };
  process.once('SIGINT', () => void stop());
  process.once('SIGTERM', () => void stop());
}
await main();
