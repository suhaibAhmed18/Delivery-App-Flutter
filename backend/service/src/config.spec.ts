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
