import { loadConfig } from './config.js';

const base = {
  SUPABASE_URL: 'https://abcd.supabase.co',
  DATABASE_URL: 'postgres://service_login@db:5432/postgres',
  TRUST_PROXY_HOPS: '1',
};

describe('loadConfig', () => {
  it('reads valid settings and applies defaults', () => {
    const config = loadConfig(base);
    expect(config.supabaseUrl.origin).toBe('https://abcd.supabase.co');
    expect(config.port).toBe(3000);
    expect(config.trustProxyHops).toBe(1);
    expect(loadConfig({ ...base, TRUST_PROXY_HOPS: '0' }).trustProxyHops).toBe(
      0,
    );
  });

  it('allows plain http only for a local Supabase', () => {
    expect(
      loadConfig({ ...base, SUPABASE_URL: 'http://127.0.0.1:54321' })
        .supabaseUrl.port,
    ).toBe('54321');
    expect(() =>
      loadConfig({ ...base, SUPABASE_URL: 'http://abcd.supabase.co' }),
    ).toThrow('https');
  });

  it.each([
    [
      'a missing project URL',
      { SUPABASE_URL: undefined },
      'SUPABASE_URL is not set',
    ],
    [
      'a missing database URL',
      { DATABASE_URL: ' ' },
      'DATABASE_URL is not set',
    ],
    [
      'credentials in the project URL',
      { SUPABASE_URL: 'https://u:p@abcd.supabase.co' },
      'plain URL',
    ],
    [
      'a query in the project URL',
      { SUPABASE_URL: 'https://abcd.supabase.co/?x=1' },
      'plain URL',
    ],
    ['a port that is not a number', { PORT: '80a' }, 'PORT'],
    [
      'an unstated number of proxies',
      { TRUST_PROXY_HOPS: undefined },
      'TRUST_PROXY_HOPS is not set',
    ],
    ['too many proxy hops', { TRUST_PROXY_HOPS: '9' }, 'TRUST_PROXY_HOPS'],
  ])('refuses %s', (_, change, message) => {
    expect(() => loadConfig({ ...base, ...change })).toThrow(message);
  });
});

describe('payment settings', () => {
  const stripe = {
    STRIPE_SECRET_KEY: 'sk_test_abc123',
    STRIPE_WEBHOOK_SECRET: 'whsec_abc123',
    ACTIVATION_FEE_CENTS: '19900',
    WEBSITE_URL: 'http://127.0.0.1:3001',
  };

  it('are off without a key', () => {
    expect(loadConfig(base).payments).toBeNull();
  });

  it('are read whole when a test key is set', () => {
    const payments = loadConfig({ ...base, ...stripe }).payments;
    expect(payments?.activationFeeCents).toBe(19900);
    expect(payments?.websiteUrl.origin).toBe('http://127.0.0.1:3001');
    expect(
      loadConfig({ ...base, ...stripe, STRIPE_SECRET_KEY: 'rk_test_x1' })
        .payments,
    ).not.toBeNull();
  });

  it.each([
    ['a live key', { STRIPE_SECRET_KEY: 'sk_live_abc' }, 'test-mode'],
    ['a publishable key', { STRIPE_SECRET_KEY: 'pk_test_abc' }, 'test-mode'],
    [
      'a missing webhook secret',
      { STRIPE_WEBHOOK_SECRET: undefined },
      'STRIPE_WEBHOOK_SECRET is not set',
    ],
    [
      'a webhook secret of the wrong kind',
      { STRIPE_WEBHOOK_SECRET: 'sk_test_abc' },
      'signing secret',
    ],
    [
      'a missing fee',
      { ACTIVATION_FEE_CENTS: undefined },
      'ACTIVATION_FEE_CENTS is not set',
    ],
    [
      'a fee under Stripe minimum',
      { ACTIVATION_FEE_CENTS: '49' },
      'ACTIVATION_FEE_CENTS',
    ],
    [
      'a fee with cents as a decimal',
      { ACTIVATION_FEE_CENTS: '199.00' },
      'ACTIVATION_FEE_CENTS',
    ],
    [
      'a public http website',
      { WEBSITE_URL: 'http://example.org' },
      'WEBSITE_URL must use https',
    ],
  ])('refuse %s', (_, change, message) => {
    expect(() => loadConfig({ ...base, ...stripe, ...change })).toThrow(
      message,
    );
  });
});
