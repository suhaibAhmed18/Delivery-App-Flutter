/** Settings the service needs to start. Read once, at startup. */
export interface ServiceConfig {
  /** The Supabase project, e.g. https://abcd.supabase.co. Tokens come from here. */
  readonly supabaseUrl: URL;
  /** A login role that is a member of service_api, never postgres or service_role. */
  readonly databaseUrl: string;
  /**
   * Proxies in front of the service, so rate limits see the real client
   * address. Required: a wrong guess either puts every client in the proxy's
   * one bucket (too low) or lets clients pick their own address (too high).
   */
  readonly trustProxyHops: number;
  readonly port: number;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Reads and checks the settings. A missing or unsafe value stops the service
 * at startup instead of running half-configured.
 */
export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
): ServiceConfig {
  const supabaseUrl = parseUrl('SUPABASE_URL', env.SUPABASE_URL);
  if (
    supabaseUrl.protocol !== 'https:' &&
    !LOCAL_HOSTS.has(supabaseUrl.hostname)
  ) {
    throw new Error('SUPABASE_URL must use https (http only for localhost)');
  }
  const databaseUrl = required('DATABASE_URL', env.DATABASE_URL);
  return {
    supabaseUrl,
    databaseUrl,
    trustProxyHops: integer(
      'TRUST_PROXY_HOPS',
      required('TRUST_PROXY_HOPS', env.TRUST_PROXY_HOPS),
      0,
      0,
      5,
    ),
    port: integer('PORT', env.PORT, 3000, 1, 65535),
  };
}

function required(name: string, value: string | undefined): string {
  if (!value?.trim()) throw new Error(`${name} is not set`);
  return value.trim();
}

function parseUrl(name: string, value: string | undefined): URL {
  try {
    const url = new URL(required(name, value));
    if (url.username || url.password || url.search || url.hash) {
      throw new Error();
    }
    return url;
  } catch (error) {
    if (error instanceof Error && error.message.endsWith('is not set'))
      throw error;
    throw new Error(
      `${name} must be a plain URL such as https://<project>.supabase.co`,
    );
  }
}

function integer(
  name: string,
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}`);
  }
  return n;
}
