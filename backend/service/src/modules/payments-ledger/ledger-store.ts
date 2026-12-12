import type { Tx } from '../../db/database.js';
import { type LedgerLine, validateEntry } from './ledger.js';

export interface LedgerEntryInput {
  readonly orderId: string | null;
  /** What happened, such as capture, delivery_split or refund. */
  readonly kind: string;
  /** Built from our own ids, so a repeated business event posts once. */
  readonly idempotencyKey: string;
  readonly memo?: string;
  readonly lines: readonly LedgerLine[];
}

/**
 * Posts a balanced entry in the caller's transaction. Returns false, and
 * writes nothing, when an entry with the same key was already posted. The
 * database checks the balance again when the transaction commits.
 */
export async function postEntry(
  tx: Tx,
  entry: LedgerEntryInput,
): Promise<boolean> {
  const check = validateEntry(entry.lines);
  if (!check.ok) {
    throw new Error(`Ledger entry ${entry.kind} refused: ${check.error}`);
  }
  const { rows } = await tx.query<{ id: string }>(
    `insert into private.ledger_entries (order_id, kind, idempotency_key, memo)
     values ($1, $2, $3, $4)
     on conflict (idempotency_key) do nothing
     returning id`,
    [entry.orderId, entry.kind, entry.idempotencyKey, entry.memo ?? null],
  );
  const posted = rows[0];
  if (!posted) return false;
  await tx.query(
    `insert into private.ledger_lines (entry_id, account_code, amount_cents, currency)
     select $1, l.account, l.amount, l.currency
       from unnest($2::text[], $3::bigint[], $4::text[]) as l(account, amount, currency)`,
    [
      posted.id,
      entry.lines.map((l) => l.account),
      entry.lines.map((l) => l.amountCents),
      entry.lines.map((l) => l.currency),
    ],
  );
  return true;
}
