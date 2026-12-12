import type pg from 'pg';

/** Anything that runs SQL: the pool, or a client inside a transaction. */
export interface Queryable {
  query<R extends pg.QueryResultRow = pg.QueryResultRow>(
    sql: string,
    params?: unknown[],
  ): Promise<pg.QueryResult<R>>;
}

/** A client inside an open transaction. */
export type Tx = Queryable;

// Serialization failures and deadlocks: the whole transaction can run again.
const RETRYABLE = new Set(['40001', '40P01']);

/**
 * The service's only way into Postgres. Transactions hold database work
 * only: outside calls (Stripe, Firebase, Google) happen after commit, from
 * the outbox, so a transaction never waits on the network.
 */
export class Database implements Queryable {
  constructor(private readonly pool: pg.Pool) {}

  query<R extends pg.QueryResultRow = pg.QueryResultRow>(
    sql: string,
    params?: unknown[],
  ): Promise<pg.QueryResult<R>> {
    return this.pool.query<R>(sql, params);
  }

  async transaction<T>(fn: (tx: Tx) => Promise<T>, attempts = 3): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const client = await this.pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('begin');
        const result = await fn(client);
        await client.query('commit');
        return result;
      } catch (error) {
        try {
          await client.query('rollback');
        } catch (rollbackError) {
          broken = rollbackError as Error;
        }
        if (attempt < attempts && RETRYABLE.has(sqlStateOf(error))) continue;
        throw error;
      } finally {
        // A client whose rollback failed is closed rather than reused.
        client.release(broken);
      }
    }
  }
}

/** The SQLSTATE of a database error, or an empty string. */
export function sqlStateOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : '';
}
