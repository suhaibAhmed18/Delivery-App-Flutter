import { Logger } from '@nestjs/common';
import type { Database, Queryable } from '../db/database.js';

/**
 * Work to do after a transaction commits: a call to Stripe or Firebase, or a
 * timer. Written in the same transaction as the change that causes it, so
 * the change and its follow-up happen together or not at all.
 */
export interface OutboxMessage {
  readonly topic: string;
  readonly payload: Readonly<Record<string, unknown>>;
  /** Run no earlier than this long after commit. A timer. */
  readonly delayMs?: number;
}

export async function enqueue(
  tx: Queryable,
  message: OutboxMessage,
): Promise<void> {
  await tx.query(
    `insert into private.outbox (topic, payload, available_at)
     values ($1, $2, now() + make_interval(secs => $3))`,
    [message.topic, message.payload, (message.delayMs ?? 0) / 1000],
  );
}

export interface ClaimedMessage {
  readonly id: string;
  readonly topic: string;
  readonly payload: Record<string, unknown>;
  /** 1 on the first try. */
  readonly attempt: number;
}

/**
 * Handles one message. It may run more than once (a crash after the work but
 * before the row is marked done), so every handler is idempotent and checks
 * the current state before acting.
 */
export type OutboxHandler = (message: ClaimedMessage) => Promise<void>;

export interface OutboxWorkerOptions {
  readonly batchSize: number;
  /** How long a claimed row stays claimed if its worker goes quiet. */
  readonly leaseSeconds: number;
  /** After this many failed tries a row is set aside for a person. */
  readonly maxAttempts: number;
  /** Pause between polls when there was nothing to do. */
  readonly idleMs: number;
}

export const DEFAULT_WORKER_OPTIONS: OutboxWorkerOptions = {
  batchSize: 10,
  leaseSeconds: 60,
  maxAttempts: 8,
  idleMs: 1_000,
};

/** Seconds before retry number `attempt` + 1: 5, 10, 20 … capped at an hour. */
export function backoffSeconds(attempt: number): number {
  return Math.min(5 * 2 ** Math.max(0, attempt - 1), 3_600);
}

/**
 * Drains the outbox. Rows are claimed in a short transaction with
 * `skip locked` and a lease, so several workers can run side by side, no
 * lock is held while a handler calls out, and a dead worker's rows return.
 */
export class OutboxWorker {
  private readonly logger = new Logger('Outbox');
  private running = false;
  private loop: Promise<void> | undefined;

  constructor(
    private readonly db: Database,
    private readonly handlers: ReadonlyMap<string, OutboxHandler>,
    private readonly options: OutboxWorkerOptions = DEFAULT_WORKER_OPTIONS,
  ) {}

  /** Claims and handles one batch. Returns how many rows it handled. */
  async runOnce(): Promise<number> {
    const { rows } = await this.db.query<{
      id: string;
      topic: string;
      payload: Record<string, unknown>;
      attempts: number;
    }>(
      `update private.outbox o
          set locked_until = now() + make_interval(secs => $2),
              attempts = o.attempts + 1
         from (select id
                 from private.outbox
                where processed_at is null
                  and dead_at is null
                  and available_at <= now()
                  and (locked_until is null or locked_until < now())
                order by available_at, id
                limit $1
                for update skip locked) due
        where o.id = due.id
       returning o.id, o.topic, o.payload, o.attempts`,
      [this.options.batchSize, this.options.leaseSeconds],
    );
    for (const row of rows) {
      await this.handle({
        id: row.id,
        topic: row.topic,
        payload: row.payload,
        attempt: row.attempts,
      });
    }
    return rows.length;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loop = (async () => {
      while (this.running) {
        let handled = 0;
        try {
          handled = await this.runOnce();
        } catch (error) {
          this.logger.error(`Claiming failed: ${describe(error)}`);
        }
        if (handled === 0 && this.running) {
          await new Promise((resolve) =>
            setTimeout(resolve, this.options.idleMs),
          );
        }
      }
    })();
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.loop;
  }

  private async handle(message: ClaimedMessage): Promise<void> {
    const handler = this.handlers.get(message.topic);
    try {
      if (!handler) throw new Error(`No handler for ${message.topic}`);
      await handler(message);
      await this.db.query(
        `update private.outbox
            set processed_at = now(), locked_until = null, last_error = null
          where id = $1`,
        [message.id],
      );
    } catch (error) {
      const dead = message.attempt >= this.options.maxAttempts;
      const text = describe(error);
      const line = `${message.topic} #${message.id} try ${message.attempt} failed: ${text}`;
      if (dead) this.logger.error(`${line} (set aside)`);
      else this.logger.warn(line);
      await this.db.query(
        `update private.outbox
            set locked_until = null,
                last_error = $2,
                available_at = now() + make_interval(secs => $3),
                dead_at = case when $4 then now() end
          where id = $1`,
        [message.id, text, backoffSeconds(message.attempt), dead],
      );
    }
  }
}

/** A short, log-safe description of an error: its kind and message only. */
function describe(error: unknown): string {
  const text =
    error instanceof Error ? `${error.name}: ${error.message}` : 'Non-error';
  return text.slice(0, 500);
}
