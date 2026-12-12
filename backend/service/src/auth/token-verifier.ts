import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTPayload,
  type JWTVerifyGetKey,
} from 'jose';

/** Who is calling, as proven by their access token. */
export interface Principal {
  readonly userId: string;
  /** aal2 once the user has passed a second factor in this session. */
  readonly aal: 'aal1' | 'aal2';
  readonly sessionId: string | null;
  /**
   * When the user last proved who they are with a password or an email
   * code in this session (epoch seconds), or null. A refreshed token keeps
   * this time, so it shows how fresh the sign-in is, not the token.
   */
  readonly signedInAt: number | null;
}

// Sign-in methods that prove the person, as named in Supabase's amr claim.
const FIRST_FACTORS: ReadonlySet<string> = new Set(['password', 'otp']);

/** The latest first-factor sign-in time in an amr claim, or null. */
export function signedInAtOf(amr: unknown): number | null {
  if (!Array.isArray(amr)) return null;
  let latest: number | null = null;
  for (const entry of amr as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { method, timestamp } = entry as {
      method?: unknown;
      timestamp?: unknown;
    };
    if (typeof method !== 'string' || !FIRST_FACTORS.has(method)) continue;
    if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) continue;
    if (latest === null || timestamp > latest) latest = timestamp;
  }
  return latest;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Failures that mean the token itself is bad. Anything else (the key set
// could not be fetched, timed out or was unreadable) is ours, not the
// caller's, and must not look like a rejected session.
const TOKEN_FAULTS: ReadonlySet<string> = new Set([
  errors.JWTExpired.code,
  errors.JWTClaimValidationFailed.code,
  errors.JWTInvalid.code,
  errors.JWSInvalid.code,
  errors.JWSSignatureVerificationFailed.code,
  errors.JOSEAlgNotAllowed.code,
  errors.JOSENotSupported.code,
  errors.JWKSNoMatchingKey.code,
  errors.JWKSMultipleMatchingKeys.code,
]);

/**
 * Checks Supabase access tokens locally against the project's published
 * public keys. Only asymmetric algorithms are accepted: a token signed with
 * a shared secret (the legacy JWT secret, or "none") is refused, so leaking
 * that secret cannot mint tokens this service trusts.
 */
export class TokenVerifier {
  constructor(
    private readonly keys: JWTVerifyGetKey,
    private readonly issuer: string,
  ) {}

  /**
   * The caller, or null for any token that is not valid and current.
   * Throws when the keys cannot be checked, so the request fails as a
   * server error the app retries, not as a sign-out.
   */
  async verify(token: string): Promise<Principal | null> {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(token, this.keys, {
        issuer: this.issuer,
        audience: 'authenticated',
        algorithms: ['ES256', 'RS256'],
        requiredClaims: ['sub', 'exp', 'iat'],
        clockTolerance: 5,
      }));
    } catch (error) {
      if (error instanceof errors.JOSEError && TOKEN_FAULTS.has(error.code)) {
        return null;
      }
      throw error;
    }
    const {
      sub,
      role,
      aal,
      session_id: sessionId,
      is_anonymous: anonymous,
      amr,
    } = payload;
    if (typeof sub !== 'string' || !UUID.test(sub)) return null;
    if (role !== 'authenticated' || anonymous === true) return null;
    return {
      userId: sub.toLowerCase(),
      aal: aal === 'aal2' ? 'aal2' : 'aal1',
      sessionId: typeof sessionId === 'string' ? sessionId : null,
      signedInAt: signedInAtOf(amr),
    };
  }
}

/** The verifier for a Supabase project, using its key discovery endpoint. */
export function supabaseTokenVerifier(supabaseUrl: URL): TokenVerifier {
  const base = supabaseUrl.origin;
  const keys = createRemoteJWKSet(
    new URL(`${base}/auth/v1/.well-known/jwks.json`),
    { timeoutDuration: 5_000, cooldownDuration: 30_000, cacheMaxAge: 600_000 },
  );
  return new TokenVerifier(keys, `${base}/auth/v1`);
}
