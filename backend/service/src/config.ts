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
  /** Card payments through Stripe, or null when not set up yet. */
  readonly payments: PaymentsConfig | null;
  /**
   * A server-side Google Maps key for Places, or null: addresses are then
   * looked up with the US Census geocoder, which needs no key.
   */
  readonly googleMapsServerKey: string | null;
}

export interface PaymentsConfig {
  /** A Stripe test-mode secret or restricted key. Live keys wait for launch. */
  readonly stripeSecretKey: string;
  /** The signing secret of the webhook endpoint (whsec_...). */
  readonly stripeWebhookSecret: string;
  /** The restaurant activation fee, in US cents. */
  readonly activationFeeCents: number;
  /** The restaurant website, where Stripe sends people back after paying. */
  readonly websiteUrl: URL;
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
    payments: loadPayments(env),
    googleMapsServerKey: loadMapsKey(env),
  };
}

function loadMapsKey(env: NodeJS.ProcessEnv): string | null {
  const key = env.GOOGLE_MAPS_SERVER_KEY?.trim();
  if (!key) return null;
  if (!/^AIza[0-9A-Za-z_-]{35}$/.test(key)) {
    throw new Error('GOOGLE_MAPS_SERVER_KEY must be a Google Maps API key');
  }
  return key;
}

/**
 * Stripe settings, all or none: without a key the service runs and refuses
 * payment requests with payment_unavailable. Only test-mode keys are taken
 * until the platform launches with real money.
 */
function loadPayments(env: NodeJS.ProcessEnv): PaymentsConfig | null {
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  if (!/^(sk|rk)_test_[A-Za-z0-9]+$/.test(key)) {
    throw new Error(
      'STRIPE_SECRET_KEY must be a Stripe test-mode key (sk_test_ or rk_test_)',
    );
  }
  const webhookSecret = required(
    'STRIPE_WEBHOOK_SECRET',
    env.STRIPE_WEBHOOK_SECRET,
  );
  if (!/^whsec_[A-Za-z0-9]+$/.test(webhookSecret)) {
    throw new Error('STRIPE_WEBHOOK_SECRET must be a webhook signing secret');
  }
  const websiteUrl = parseUrl('WEBSITE_URL', env.WEBSITE_URL);
  if (
    websiteUrl.protocol !== 'https:' &&
    !LOCAL_HOSTS.has(websiteUrl.hostname)
  ) {
    throw new Error('WEBSITE_URL must use https (http only for localhost)');
  }
  return {
    stripeSecretKey: key,
    stripeWebhookSecret: webhookSecret,
    activationFeeCents: integer(
      'ACTIVATION_FEE_CENTS',
      required('ACTIVATION_FEE_CENTS', env.ACTIVATION_FEE_CENTS),
      0,
      50,
      10_000_000,
    ),
    websiteUrl,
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
      `${name} must be a plain URL, with no credentials, query or fragment`,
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
  // Digits only: "199.00" or "1e3" must not slip through as a number.
  const n = /^[0-9]{1,9}$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}`);
  }
  return n;
}
