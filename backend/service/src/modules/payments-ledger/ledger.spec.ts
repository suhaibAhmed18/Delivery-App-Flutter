import { validateEntry, type LedgerLine } from './ledger.js';

const usd = (account: string, amountCents: number): LedgerLine => ({
  account,
  amountCents,
  currency: 'USD',
});

describe('validateEntry', () => {
  it('accepts a balanced capture split across merchant, fees, tax and tip', () => {
    // $39.00 captured: $25.00 food ($21.25 to the restaurant after a 15%
    // commission of $3.75), $3.99 delivery, $2.50 service, $2.51 tax, $5.00 tip.
    const lines = [
      usd('stripe_balance', 3_900),
      usd('merchant_payable', -2_125),
      usd('revenue_commission', -375),
      usd('revenue_delivery_fee', -399),
      usd('revenue_service_fee', -250),
      usd('sales_tax_payable', -251),
      usd('courier_tips_payable', -500),
    ];
    expect(validateEntry(lines)).toEqual({ ok: true });
  });

  it('rejects an entry that does not sum to zero', () => {
    expect(
      validateEntry([
        usd('stripe_balance', 1_000),
        usd('order_clearing', -999),
      ]),
    ).toEqual({
      ok: false,
      error: 'unbalanced',
    });
  });

  it('rejects a single line', () => {
    expect(validateEntry([usd('stripe_balance', 0)])).toEqual({
      ok: false,
      error: 'too_few_lines',
    });
  });

  it('rejects unknown accounts, including inherited object keys', () => {
    expect(
      validateEntry([usd('stripe_balance', 1), usd('petty_cash', -1)]),
    ).toEqual({ ok: false, error: 'unknown_account' });
    expect(
      validateEntry([usd('stripe_balance', 1), usd('toString', -1)]),
    ).toEqual({ ok: false, error: 'unknown_account' });
  });

  it('rejects fractional cents and unsafe numbers', () => {
    expect(
      validateEntry([
        usd('stripe_balance', 10.5),
        usd('order_clearing', -10.5),
      ]),
    ).toEqual({ ok: false, error: 'not_integer_cents' });
    expect(
      validateEntry([
        usd('stripe_balance', Number.MAX_SAFE_INTEGER),
        usd('order_clearing', Number.MAX_SAFE_INTEGER),
      ]),
    ).toEqual({ ok: false, error: 'not_integer_cents' });
    expect(
      validateEntry([
        usd('stripe_balance', Number.NaN),
        usd('order_clearing', 0),
      ]),
    ).toEqual({ ok: false, error: 'not_integer_cents' });
  });

  it('rejects zero-amount lines', () => {
    expect(
      validateEntry([usd('stripe_balance', 0), usd('order_clearing', 0)]),
    ).toEqual({ ok: false, error: 'zero_amount' });
  });

  it('rejects malformed and mixed currencies', () => {
    expect(
      validateEntry([
        { account: 'stripe_balance', amountCents: 5, currency: 'usd' },
        usd('order_clearing', -5),
      ]),
    ).toEqual({ ok: false, error: 'invalid_currency' });
    expect(
      validateEntry([
        { account: 'stripe_balance', amountCents: 5, currency: 'CAD' },
        usd('order_clearing', -5),
      ]),
    ).toEqual({ ok: false, error: 'mixed_currency' });
  });
});
