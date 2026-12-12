import type { Queryable } from './db/database.js';

/** What deleting a customer account came to. */
export type DeleteOutcome =
  'deleted' | 'not_found' | 'open_orders' | 'staff_account';

const OUTCOMES: ReadonlySet<string> = new Set<DeleteOutcome>([
  'deleted',
  'not_found',
  'open_orders',
  'staff_account',
]);

export const ACCOUNT_STORE = Symbol('AccountStore');

export interface AccountStore {
  /** Deletes the account in one transaction, or says why it cannot. */
  deleteCustomer(userId: string): Promise<DeleteOutcome>;
}

/** Runs the database's own deletion, which holds every rule. */
export class PgAccountStore implements AccountStore {
  constructor(private readonly db: Queryable) {}

  async deleteCustomer(userId: string): Promise<DeleteOutcome> {
    const { rows } = await this.db.query<{ outcome: string }>(
      'select private.delete_customer_account($1) as outcome',
      [userId],
    );
    const outcome = rows[0]?.outcome;
    if (outcome === undefined || !OUTCOMES.has(outcome)) {
      throw new Error('Unexpected answer from delete_customer_account');
    }
    return outcome as DeleteOutcome;
  }
}
