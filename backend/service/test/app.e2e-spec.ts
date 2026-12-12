import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from 'jose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { AccountStore, DeleteOutcome } from '../src/account.js';
import { type AppDependencies, AppModule } from '../src/app.module.js';
import {
  type Caller,
  CurrentCaller,
  RequireRoles,
} from '../src/auth/auth.guard.js';
import type { RoleGrant, RoleStore } from '../src/auth/roles.js';
import { TokenVerifier } from '../src/auth/token-verifier.js';
import { configureApp } from '../src/bootstrap.js';
import {
  type GeoPoint,
  type Home,
  type HomeReader,
  verticalTiles,
} from '../src/modules/browse/home.js';
import { FakeApplicationStore } from './onboarding-fakes.js';

const ISSUER = 'https://project.supabase.co/auth/v1';
const USER = '0f8fad5b-d9cb-469f-a165-70867728950e';

type Key = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
let signingKey: Key;
let strangerKey: Key;
let publicJwk: JWK;

beforeAll(async () => {
  const ours = await generateKeyPair('ES256');
  signingKey = ours.privateKey;
  publicJwk = { ...(await exportJWK(ours.publicKey)), kid: 'k1', alg: 'ES256' };
  strangerKey = (await generateKeyPair('ES256')).privateKey;
});

interface TokenOptions {
  claims?: Record<string, unknown>;
  key?: Key;
  subject?: string;
  issuer?: string;
  audience?: string;
  expires?: string | number;
}

function token(options: TokenOptions = {}): Promise<string> {
  return new SignJWT({
    role: 'authenticated',
    aal: 'aal1',
    session_id: 'session-1',
    ...options.claims,
  })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setSubject(options.subject ?? USER)
    .setIssuer(options.issuer ?? ISSUER)
    .setAudience(options.audience ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(options.expires ?? '5m')
    .sign(options.key ?? signingKey);
}

class FakeHome implements HomeReader {
  asked: GeoPoint[] = [];
  fail = false;
  async home(point: GeoPoint): Promise<Home> {
    if (this.fail) throw new Error('relation "zones" does not exist');
    this.asked.push(point);
    return { deliverable: true, verticals: verticalTiles(true), stores: [] };
  }
}

class FakeRoles implements RoleStore {
  grants: RoleGrant[] = [{ role: 'customer', storeId: null }];
  fail = false;
  async rolesOf(): Promise<RoleGrant[]> {
    if (this.fail) throw new Error('connection refused at 10.0.0.5:5432');
    return this.grants;
  }
}

class FakeAccounts implements AccountStore {
  deleted: string[] = [];
  answer: DeleteOutcome = 'deleted';
  async deleteCustomer(userId: string): Promise<DeleteOutcome> {
    this.deleted.push(userId);
    return this.answer;
  }
}

@Controller('test-only')
class GuardedController {
  @Get('courier')
  @RequireRoles('courier')
  courier() {
    return { ok: true };
  }

  @Get('admin')
  @RequireRoles('admin')
  admin() {
    return { ok: true };
  }

  @Get('staff-or-merchant')
  @RequireRoles('support', 'merchant_owner')
  staffOrMerchant(@CurrentCaller() caller: Caller) {
    return { roles: caller.roles.map((grant) => grant.role) };
  }
}

async function start(
  roles: FakeRoles,
  overrides: Partial<AppDependencies> = {},
  accounts: AccountStore = new FakeAccounts(),
): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule.register({
        tokenVerifier: new TokenVerifier(
          createLocalJWKSet({ keys: [publicJwk] }),
          ISSUER,
        ),
        roleStore: roles,
        homeReader: new FakeHome(),
        accountStore: accounts,
        applicationStore: new FakeApplicationStore(),
        onboardingPayments: null,
        ...overrides,
      }),
    ],
    controllers: [GuardedController],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  configureApp(app, { trustProxyHops: 0 });
  await app.init();
  return app;
}

describe('service (e2e)', () => {
  let app: NestExpressApplication;
  let roles: FakeRoles;
  const http = () => request(app.getHttpServer() as App);

  beforeEach(async () => {
    roles = new FakeRoles();
    app = await start(roles);
  });

  afterEach(async () => {
    await app.close();
  });

  describe('health and hardening', () => {
    it('GET /health is open and returns ok', () =>
      http().get('/health').expect(200).expect({ status: 'ok' }));

    it('sends security headers and hides the framework', async () => {
      const res = await http().get('/health');
      expect(res.headers['strict-transport-security']).toContain('max-age=');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-security-policy']).toContain(
        "default-src 'self'",
      );
      expect(res.headers['x-frame-options']).toBeDefined();
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('answers unknown routes with a bare code', () =>
      http().get('/').expect(404).expect({ code: 'not_found' }));
  });

  describe('sign-in tokens', () => {
    it('returns the caller and their roles for a valid token', async () => {
      roles.grants = [
        { role: 'courier', storeId: null },
        { role: 'customer', storeId: null },
      ];
      await http()
        .get('/v1/me')
        .set('Authorization', `Bearer ${await token()}`)
        .expect(200)
        .expect({ userId: USER, roles: roles.grants });
    });

    it.each<[string, () => Promise<string | undefined>]>([
      ['no header', async () => undefined],
      ['a non-bearer scheme', async () => `Basic ${await token()}`],
      ['garbage', async () => 'Bearer not-a-token'],
      [
        'an expired token',
        async () =>
          `Bearer ${await token({ expires: Math.floor(Date.now() / 1000) - 60 })}`,
      ],
      [
        'another issuer',
        async () =>
          `Bearer ${await token({ issuer: 'https://evil.example/auth/v1' })}`,
      ],
      [
        'another audience',
        async () => `Bearer ${await token({ audience: 'anon' })}`,
      ],
      [
        'a key we do not trust',
        async () => `Bearer ${await token({ key: strangerKey })}`,
      ],
      [
        'the anon role',
        async () => `Bearer ${await token({ claims: { role: 'anon' } })}`,
      ],
      [
        'an anonymous user',
        async () => `Bearer ${await token({ claims: { is_anonymous: true } })}`,
      ],
      [
        'a subject that is not a user id',
        async () => `Bearer ${await token({ subject: "1' or '1'='1" })}`,
      ],
      [
        'a shared-secret (HS256) token',
        async () =>
          `Bearer ${await new SignJWT({ role: 'authenticated' })
            .setProtectedHeader({ alg: 'HS256' })
            .setSubject(USER)
            .setIssuer(ISSUER)
            .setAudience('authenticated')
            .setIssuedAt()
            .setExpirationTime('5m')
            .sign(
              new TextEncoder().encode('legacy-jwt-secret-legacy-jwt-secret'),
            )}`,
      ],
      [
        'an unsigned (alg none) token',
        async () => {
          const part = (o: object) =>
            Buffer.from(JSON.stringify(o)).toString('base64url');
          const now = Math.floor(Date.now() / 1000);
          return `Bearer ${part({ alg: 'none' })}.${part({ sub: USER, role: 'authenticated', aud: 'authenticated', iss: ISSUER, iat: now, exp: now + 300 })}.`;
        },
      ],
    ])('refuses %s with a bare 401', async (_, header) => {
      const value = await header();
      const req = http().get('/v1/me');
      if (value) req.set('Authorization', value);
      await req.expect(401).expect({ code: 'unauthenticated' });
    });
  });

  describe('DELETE /v1/me', () => {
    let accounts: FakeAccounts;
    const now = () => Math.floor(Date.now() / 1000);
    const signedIn = (secondsAgo: number, method = 'password') => ({
      amr: [{ method, timestamp: now() - secondsAgo }],
    });
    const remove = async (claims: Record<string, unknown>) =>
      http()
        .delete('/v1/me')
        .set('Authorization', `Bearer ${await token({ claims })}`);

    beforeEach(async () => {
      await app.close();
      accounts = new FakeAccounts();
      app = await start(roles, {}, accounts);
    });

    it('deletes the account after a fresh password sign-in', async () => {
      const res = await remove(signedIn(30));
      expect(res.status).toBe(204);
      expect(accounts.deleted).toEqual([USER]);
    });

    it('accepts a fresh email-code sign-in', async () => {
      expect((await remove(signedIn(30, 'otp'))).status).toBe(204);
    });

    it.each<[string, Record<string, unknown>]>([
      ['no amr claim', {}],
      ['a sign-in older than 10 minutes', signedIn(11 * 60)],
      ['a sign-in from the future', signedIn(-5 * 60)],
      ['only a second factor', signedIn(30, 'totp')],
      ['a malformed amr claim', { amr: 'password' }],
    ])('asks to sign in again for %s', async (_, claims) => {
      const res = await remove(claims);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ code: 'reauthentication_required' });
      expect(accounts.deleted).toEqual([]);
    });

    it('counts an already deleted account as done', async () => {
      accounts.answer = 'not_found';
      expect((await remove(signedIn(30))).status).toBe(204);
    });

    it.each<DeleteOutcome>(['open_orders', 'staff_account'])(
      'refuses with %s',
      async (outcome) => {
        accounts.answer = outcome;
        const res = await remove(signedIn(30));
        expect(res.status).toBe(409);
        expect(res.body).toEqual({ code: outcome });
      },
    );

    it('needs a valid token', () =>
      http().delete('/v1/me').expect(401).expect({ code: 'unauthenticated' }));
  });

  describe('roles', () => {
    const get = async (path: string, claims: Record<string, unknown> = {}) =>
      http()
        .get(path)
        .set('Authorization', `Bearer ${await token({ claims })}`);

    it('keeps out callers without the role', async () => {
      const res = await get('/test-only/courier');
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ code: 'forbidden' });
    });

    it('lets in callers with the role, and stops them once it is revoked', async () => {
      roles.grants = [{ role: 'courier', storeId: null }];
      expect((await get('/test-only/courier')).status).toBe(200);
      roles.grants = [];
      expect((await get('/test-only/courier')).status).toBe(403);
    });

    it('asks staff for a second factor', async () => {
      roles.grants = [{ role: 'admin', storeId: null }];
      const without = await get('/test-only/admin');
      expect(without.status).toBe(403);
      expect(without.body).toEqual({ code: 'mfa_required' });
      expect((await get('/test-only/admin', { aal: 'aal2' })).status).toBe(200);
    });

    it('does not ask for a second factor when a non-staff role opens the route', async () => {
      roles.grants = [
        { role: 'support', storeId: null },
        {
          role: 'merchant_owner',
          storeId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
        },
      ];
      const aal1 = await get('/test-only/staff-or-merchant');
      expect(aal1.status).toBe(200);
      // The route opened through merchant_owner; support stays out of reach
      // of the handler until the second factor.
      expect(aal1.body).toEqual({ roles: ['merchant_owner'] });
      const aal2 = await get('/test-only/staff-or-merchant', { aal: 'aal2' });
      expect(aal2.body).toEqual({ roles: ['support', 'merchant_owner'] });
    });

    it('asks for a second factor when only a staff role would open the route', async () => {
      roles.grants = [
        { role: 'customer', storeId: null },
        { role: 'support', storeId: null },
      ];
      const res = await get('/test-only/staff-or-merchant');
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ code: 'mfa_required' });
    });
  });

  describe('errors', () => {
    it('fails as a server error, not a sign-out, when the keys cannot be fetched', async () => {
      await app.close();
      app = await start(roles, {
        tokenVerifier: new TokenVerifier(() => {
          throw new TypeError('fetch failed: getaddrinfo ENOTFOUND');
        }, ISSUER),
      });
      const res = await http()
        .get('/v1/me')
        .set('Authorization', `Bearer ${await token()}`);
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ code: 'internal' });
      expect(res.text).not.toContain('ENOTFOUND');
    });

    it('hides internal failures behind a bare 500', async () => {
      roles.fail = true;
      const res = await http()
        .get('/v1/me')
        .set('Authorization', `Bearer ${await token()}`);
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ code: 'internal' });
      expect(res.text).not.toContain('10.0.0.5');
    });

    it('refuses malformed and oversized bodies without echoing them', async () => {
      const auth = `Bearer ${await token()}`;
      const malformed = await http()
        .post('/v1/me')
        .set('Authorization', auth)
        .set('Content-Type', 'application/json')
        .send('{"oops": ');
      expect(malformed.status).toBe(400);
      expect(malformed.body).toEqual({ code: 'bad_request' });

      const big = await http()
        .post('/v1/me')
        .set('Authorization', auth)
        .send({ padding: 'x'.repeat(20_000) });
      expect(big.status).toBe(413);
      expect(big.body).toEqual({ code: 'bad_request' });
    });
  });
});

describe('home (e2e)', () => {
  let app: NestExpressApplication;
  let home: FakeHome;
  const http = () => request(app.getHttpServer() as App);

  beforeEach(async () => {
    home = new FakeHome();
    app = await start(new FakeRoles(), { homeReader: home });
  });

  afterEach(async () => {
    await app.close();
  });

  it('is open to guests and reads the point it was given', async () => {
    const res = await http()
      .get('/v1/home?lat=30.2672&lng=-97.7431')
      .expect(200);
    expect(res.body).toEqual({
      deliverable: true,
      verticals: verticalTiles(true),
      stores: [],
    });
    expect(home.asked).toEqual([{ lat: 30.2672, lng: -97.7431 }]);
  });

  it.each([
    ['no point', ''],
    ['no longitude', '?lat=30.2'],
    ['a word', '?lat=north&lng=-97.7'],
    ['an exponent', '?lat=3e1&lng=-97.7'],
    ['a latitude past the pole', '?lat=90.5&lng=-97.7'],
    ['a longitude past the date line', '?lat=30.2&lng=-180.1'],
    ['a repeated parameter', '?lat=30.2&lat=30.3&lng=-97.7'],
    ['an empty value', '?lat=&lng=-97.7'],
  ])('refuses %s', async (_, query) => {
    await http()
      .get(`/v1/home${query}`)
      .expect(400)
      .expect({ code: 'bad_request' });
    expect(home.asked).toEqual([]);
  });

  it('hides database errors behind a bare code', async () => {
    home.fail = true;
    const res = await http().get('/v1/home?lat=30.2&lng=-97.7').expect(500);
    expect(res.body).toEqual({ code: 'internal' });
  });
});

describe('rate limits (e2e)', () => {
  it('slows down a caller who sends too many requests', async () => {
    const app = await start(new FakeRoles(), {
      rateLimit: { limit: 3, windowMs: 60_000 },
    });
    try {
      const server = app.getHttpServer() as App;
      const auth = `Bearer ${await token()}`;
      for (let i = 0; i < 3; i += 1) {
        await request(server)
          .get('/v1/me')
          .set('Authorization', auth)
          .expect(200);
      }
      await request(server)
        .get('/v1/me')
        .set('Authorization', auth)
        .expect(429)
        .expect({ code: 'rate_limited' });
      // Health checks are never limited.
      await request(server).get('/health').expect(200);
    } finally {
      await app.close();
    }
  });
});
