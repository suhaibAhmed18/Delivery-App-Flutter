/**
 * Double-entry, append-only money ledger.
 *
 * Sign convention: a positive amount is a debit, a negative amount a credit.
 * Every entry sums to zero in one currency. Amounts are integer cents.
 * The database enforces the same balance rule at commit, so a bug here
 * cannot write an unbalanced entry.
 */

export const LEDGER_ACCOUNT_TYPES = [
  'asset',
  'liability',
  'revenue',
  'expense',
] as const;
export type LedgerAccountType = (typeof LEDGER_ACCOUNT_TYPES)[number];

/**
 * Accounts for the restaurant flow (P2 and P3). Retail, parcel and deal
 * accounts are added with those verticals. Must match the rows seeded by the
 * core schema migration; a database test checks this.
 */
export const LEDGER_ACCOUNTS = {
  stripe_balance: 'asset',
  order_clearing: 'liability',
  merchant_payable: 'liability',
  courier_payable: 'liability',
  courier_tips_payable: 'liability',
  sales_tax_payable: 'liability',
  provider_payable: 'liability',
  revenue_commission: 'revenue',
  revenue_delivery_fee: 'revenue',
  revenue_service_fee: 'revenue',
  expense_courier_pay: 'expense',
  expense_promo: 'expense',
  expense_processing: 'expense',
  expense_provider_delivery: 'expense',
  expense_refund_loss: 'expense',
  expense_dispute_loss: 'expense',
} as const satisfies Record<string, LedgerAccountType>;

export type LedgerAccountCode = keyof typeof LEDGER_ACCOUNTS;

export interface LedgerLine {
  readonly account: string;
  readonly amountCents: number;
  readonly currency: string;
}

export type LedgerError =
  | 'too_few_lines'
  | 'unknown_account'
  | 'not_integer_cents'
  | 'zero_amount'
  | 'invalid_currency'
  | 'mixed_currency'
  | 'unbalanced';

export type LedgerValidation =
  { readonly ok: true } | { readonly ok: false; readonly error: LedgerError };

const CURRENCY = /^[A-Z]{3}$/;

function isAccount(code: string): code is LedgerAccountCode {
  return Object.hasOwn(LEDGER_ACCOUNTS, code);
}

export function validateEntry(lines: readonly LedgerLine[]): LedgerValidation {
  if (lines.length < 2) return { ok: false, error: 'too_few_lines' };

  let sum = 0;
  for (const line of lines) {
    if (!isAccount(line.account))
      return { ok: false, error: 'unknown_account' };
    if (!Number.isSafeInteger(line.amountCents))
      return { ok: false, error: 'not_integer_cents' };
    if (line.amountCents === 0) return { ok: false, error: 'zero_amount' };
    if (!CURRENCY.test(line.currency))
      return { ok: false, error: 'invalid_currency' };
    sum += line.amountCents;
    // Partial sums of safe integers can leave the safe range on absurd input.
    if (!Number.isSafeInteger(sum))
      return { ok: false, error: 'not_integer_cents' };
  }

  if (new Set(lines.map((l) => l.currency)).size !== 1)
    return { ok: false, error: 'mixed_currency' };
  if (sum !== 0) return { ok: false, error: 'unbalanced' };
  return { ok: true };
}
