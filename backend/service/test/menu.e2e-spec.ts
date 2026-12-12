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
import { AppModule } from '../src/app.module.js';
import type { RoleGrant, RoleStore } from '../src/auth/roles.js';
import { TokenVerifier } from '../src/auth/token-verifier.js';
import { configureApp } from '../src/bootstrap.js';
import { LIMITS, photoBaseUrl } from '../src/modules/menu/menu-input.js';
import { draftStore, FakeMenuStore } from './menu-fakes.js';
import { FakeApplicationStore } from './onboarding-fakes.js';

const ISSUER = 'https://project.supabase.co/auth/v1';
const STORE = '11111111-1111-4111-8111-111111111111';
const OTHER_STORE = '22222222-2222-4222-8222-222222222222';
const OWNER = '0f8fad5b-d9cb-469f-a165-70867728950e';
const STAFF = '1c6f2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b';
const OTHER_OWNER = '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a';
const CUSTOMER = '9e8d7c6b-5a4f-4e3d-9c2b-1a0f9e8d7c6b';
const ADMIN = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const PHOTO_BASE = photoBaseUrl(new URL('https://project.supabase.co'));
const photo = (store: string, ext = 'jpg') =>
  `${PHOTO_BASE}/${store}/b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e.${ext}`;

let signingKey: CryptoKey;
let publicJwk: JWK;

beforeAll(async () => {
  const pair = await generateKeyPair('ES256');
  signingKey = pair.privateKey;
  publicJwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256' };
});

const bearer = async (subject: string, aal: 'aal1' | 'aal2' = 'aal1') =>
  `Bearer ${await new SignJWT({ role: 'authenticated', aal, session_id: 's1' })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setSubject(subject)
    .setIssuer(ISSUER)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(signingKey)}`;

class Roles implements RoleStore {
  readonly byUser = new Map<string, RoleGrant[]>([
    [OWNER, [{ role: 'merchant_owner', storeId: STORE }]],
    [STAFF, [{ role: 'merchant_staff', storeId: STORE }]],
    [OTHER_OWNER, [{ role: 'merchant_owner', storeId: OTHER_STORE }]],
    [ADMIN, [{ role: 'admin', storeId: null }]],
  ]);
  async rolesOf(userId: string): Promise<RoleGrant[]> {
    return this.byUser.get(userId) ?? [{ role: 'customer', storeId: null }];
  }
}

let app: NestExpressApplication;
let menu: FakeMenuStore;
const http = () => request(app.getHttpServer() as App);

beforeEach(async () => {
  menu = new FakeMenuStore();
  menu.stores.set(STORE, draftStore(STORE, "Lucia's Taquería"));
  menu.stores.set(OTHER_STORE, draftStore(OTHER_STORE, 'Osteria Lucia'));
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule.register({
        tokenVerifier: new TokenVerifier(
          createLocalJWKSet({ keys: [publicJwk] }),
          ISSUER,
        ),
        roleStore: new Roles(),
        homeReader: {
          home: async () => ({ deliverable: false, verticals: [], stores: [] }),
        },
        accountStore: { deleteCustomer: async () => 'deleted' },
        applicationStore: new FakeApplicationStore(),
        onboardingPayments: null,
        menu: { store: menu, photoBaseUrl: PHOTO_BASE },
      }),
    ],
  }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  configureApp(app, { trustProxyHops: 0 });
  await app.init();
});

afterEach(async () => {
  await app?.close();
});

const ID = '33333333-3333-4333-8333-333333333333';
const group = {
  name: 'Salsa',
  minChoices: 1,
  maxChoices: 1,
  options: [
    { name: 'Verde', priceCents: 0 },
    { name: 'Roja', priceCents: 0 },
  ],
};

/** Every route of the panel, with a body that would be accepted. */
const ROUTES: [
  method: 'get' | 'patch' | 'put' | 'post' | 'delete',
  path: string,
  body?: object,
][] = [
  ['get', ''],
  ['patch', '', { acceptingOrders: false }],
  ['get', '/catalog'],
  ['put', '/hours', { hours: [] }],
  ['post', '/categories', { name: 'Tacos' }],
  ['put', '/categories/order', { categoryIds: [] }],
  ['patch', `/categories/${ID}`, { name: 'Tacos' }],
  ['delete', `/categories/${ID}`],
  ['post', '/items', { name: 'Taco', priceCents: 450 }],
  ['put', '/items/order', { categoryId: null, itemIds: [] }],
  ['patch', `/items/${ID}`, { isAvailable: false }],
  ['delete', `/items/${ID}`],
  ['post', '/modifier-groups', group],
  ['put', `/modifier-groups/${ID}`, group],
  ['delete', `/modifier-groups/${ID}`],
];

async function call(
  method: (typeof ROUTES)[number][0],
  path: string,
  who: string | null,
  body?: object,
  store = STORE,
) {
  const req = http()[method](`/v1/stores/${store}${path}`);
  if (who)
    req.set(
      'Authorization',
      await bearer(who, who === ADMIN ? 'aal2' : 'aal1'),
    );
  return body ? req.send(body) : req;
}

describe('restaurant panel access (e2e)', () => {
  it.each(ROUTES)('%s %s needs a sign-in', async (method, path, body) => {
    const res = await call(method, path, null, body);
    expect(res.status).toBe(401);
  });

  it.each(ROUTES)(
    '%s %s refuses customers and admins',
    async (method, path, body) => {
      for (const who of [CUSTOMER, ADMIN]) {
        const res = await call(method, path, who, body);
        expect(res.status).toBe(403);
        expect(res.body).toEqual({ code: 'forbidden' });
      }
    },
  );

  it.each(ROUTES)(
    '%s %s refuses the owner of another store',
    async (method, path, body) => {
      const res = await call(method, path, OTHER_OWNER, body);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ code: 'forbidden' });
    },
  );

  it('refuses a store id that is not a uuid', async () => {
    const res = await call('get', '/catalog', OWNER, undefined, 'lucias');
    expect(res.status).toBe(400);
  });

  it('lets staff see the store and the menu, pause, and mark items sold out', async () => {
    const item = await call('post', '/items', OWNER, {
      name: 'Carnitas taco',
      priceCents: 450,
    });
    expect(item.status).toBe(201);
    const id = item.body.id as string;

    expect((await call('get', '', STAFF)).status).toBe(200);
    expect((await call('get', '/catalog', STAFF)).body.items).toHaveLength(1);

    const paused = await call('patch', '', STAFF, { acceptingOrders: false });
    expect(paused.status).toBe(200);
    expect(paused.body.acceptingOrders).toBe(false);

    const soldOut = await call('patch', `/items/${id}`, STAFF, {
      isAvailable: false,
    });
    expect(soldOut.status).toBe(200);
    expect(soldOut.body.isAvailable).toBe(false);
    expect(menu.audit.at(-1)).toEqual({
      actor: { userId: STAFF, role: 'merchant_staff' },
      action: 'menu.item.update',
    });
  });

  it('keeps every other change to owners', async () => {
    const item = await call('post', '/items', OWNER, {
      name: 'Carnitas taco',
      priceCents: 450,
    });
    const id = item.body.id as string;
    const refused: [Parameters<typeof call>[0], string, object?][] = [
      ['patch', '', { prepMinutes: 30 }],
      ['patch', '', { acceptingOrders: false, prepMinutes: 30 }],
      ['patch', '', { imageUrl: null }],
      ['patch', `/items/${id}`, { priceCents: 1 }],
      ['patch', `/items/${id}`, { isAvailable: false, name: 'Free taco' }],
      ['delete', `/items/${id}`],
      // Everything else but the store and item changes checked above.
      ...ROUTES.filter(
        ([m, p]) => m !== 'get' && p !== '' && p !== `/items/${ID}`,
      ),
    ];
    for (const [method, path, body] of refused) {
      const res = await call(method, path, STAFF, body);
      expect({ method, path, status: res.status }).toEqual({
        method,
        path,
        status: 403,
      });
    }
    expect((await call('get', '/catalog', OWNER)).body.items[0]).toMatchObject({
      priceCents: 450,
      isAvailable: true,
    });
  });
});

describe('the store (e2e)', () => {
  it('shows a draft store with what is still missing', async () => {
    const res = await call('get', '', OWNER);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: STORE,
      status: 'draft',
      located: false,
      zone: null,
      hours: [],
    });
  });

  it('sets prep time, pause and photo, and refuses bad values', async () => {
    const res = await call('patch', '', OWNER, {
      prepMinutes: 35,
      imageUrl: photo(STORE, 'webp'),
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      prepMinutes: 35,
      imageUrl: photo(STORE, 'webp'),
      acceptingOrders: true,
    });

    for (const [body, fields] of [
      [{ prepMinutes: 4 }, ['prepMinutes']],
      [{ prepMinutes: 121 }, ['prepMinutes']],
      [{ imageUrl: photo(OTHER_STORE) }, ['imageUrl']],
      [{ imageUrl: 'https://example.com/x.jpg' }, ['imageUrl']],
      [{ acceptingOrders: 'no' }, ['acceptingOrders']],
      [{ status: 'active' }, ['status']],
      [{}, []],
    ] as const) {
      const bad = await call('patch', '', OWNER, body);
      expect(bad.status).toBe(400);
      expect(bad.body).toEqual({ code: 'bad_request', fields });
    }
  });

  it('sets weekly hours, past midnight too, and refuses overlaps', async () => {
    const hours = [
      { weekday: 5, opensAt: '17:00', closesAt: '02:00' },
      { weekday: 1, opensAt: '11:00', closesAt: '22:00' },
    ];
    const res = await call('put', '/hours', OWNER, { hours });
    expect(res.status).toBe(200);
    expect(res.body.hours).toEqual([hours[1], hours[0]]);

    const overlap = await call('put', '/hours', OWNER, {
      hours: [...hours, { weekday: 6, opensAt: '01:00', closesAt: '09:00' }],
    });
    expect(overlap.status).toBe(400);
    expect(overlap.body).toEqual({ code: 'bad_request', fields: ['hours'] });
    expect(
      (await call('put', '/hours', OWNER, { hours, extra: 1 })).status,
    ).toBe(400);
  });
});

describe('the menu (e2e)', () => {
  it('builds a menu: categories, items with options, order and moves', async () => {
    const tacos = (await call('post', '/categories', OWNER, { name: 'Tacos' }))
      .body;
    const drinks = (
      await call('post', '/categories', OWNER, { name: ' Drinks ' })
    ).body;
    expect(drinks).toMatchObject({ name: 'Drinks', position: 1 });

    const salsa = await call('post', '/modifier-groups', OWNER, group);
    expect(salsa.status).toBe(201);
    expect(salsa.body.options).toHaveLength(2);

    const taco = await call('post', '/items', OWNER, {
      name: 'Al pastor',
      description: 'Pork, pineapple, onion, cilantro.',
      priceCents: 475,
      categoryId: tacos.id,
      imageUrl: photo(STORE),
      modifierGroupIds: [salsa.body.id],
    });
    expect(taco.status).toBe(201);
    expect(taco.body).toMatchObject({
      categoryId: tacos.id,
      priceCents: 475,
      isAvailable: true,
      modifierGroupIds: [salsa.body.id],
    });

    const price = await call('patch', `/items/${taco.body.id}`, OWNER, {
      priceCents: 525,
      categoryId: drinks.id,
    });
    expect(price.body).toMatchObject({
      priceCents: 525,
      categoryId: drinks.id,
    });

    const order = await call('put', '/categories/order', OWNER, {
      categoryIds: [drinks.id, tacos.id],
    });
    expect(order.status).toBe(200);
    expect(order.body.categories.map((c: { name: string }) => c.name)).toEqual([
      'Drinks',
      'Tacos',
    ]);

    const items = await call('put', '/items/order', OWNER, {
      categoryId: drinks.id,
      itemIds: [taco.body.id],
    });
    expect(items.status).toBe(200);

    const renamed = await call('patch', `/categories/${tacos.id}`, OWNER, {
      name: 'Street tacos',
    });
    expect(renamed.body.name).toBe('Street tacos');

    const kept = salsa.body.options[0];
    const replaced = await call(
      'put',
      `/modifier-groups/${salsa.body.id}`,
      OWNER,
      {
        ...group,
        maxChoices: 2,
        options: [
          { id: kept.id, name: 'Verde', priceCents: 0, isAvailable: false },
          { name: 'Habanero', priceCents: 50 },
        ],
      },
    );
    expect(replaced.status).toBe(200);
    expect(replaced.body.options[0]).toEqual({
      id: kept.id,
      name: 'Verde',
      priceCents: 0,
      isAvailable: false,
    });

    expect(
      (await call('delete', `/categories/${drinks.id}`, OWNER)).status,
    ).toBe(204);
    expect(
      (await call('get', '/catalog', OWNER)).body.items[0].categoryId,
    ).toBeNull();
    expect(
      (await call('delete', `/modifier-groups/${salsa.body.id}`, OWNER)).status,
    ).toBe(204);
    expect((await call('delete', `/items/${taco.body.id}`, OWNER)).status).toBe(
      204,
    );
    expect((await call('get', '/catalog', OWNER)).body).toEqual({
      categories: [{ id: tacos.id, name: 'Street tacos', position: 1 }],
      items: [],
      modifierGroups: [],
    });
    expect(menu.audit.every((a) => a.actor.role === 'merchant_owner')).toBe(
      true,
    );
  });

  it('names the wrong fields of an item', async () => {
    const res = await call('post', '/items', OWNER, {
      name: '<b>Taco</b>',
      priceCents: 4.75,
      restrictionClass: 'age_21',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('bad_request');
    // Unknown fields are named first, then the wrong ones.
    expect(res.body.fields).toEqual(['restrictionClass', 'name', 'priceCents']);
  });

  it('refuses another store’s category, groups and items', async () => {
    const theirs = (
      await call(
        'post',
        '/categories',
        OTHER_OWNER,
        { name: 'Pasta' },
        OTHER_STORE,
      )
    ).body;
    const theirGroup = (
      await call('post', '/modifier-groups', OTHER_OWNER, group, OTHER_STORE)
    ).body;
    const theirItem = (
      await call(
        'post',
        '/items',
        OTHER_OWNER,
        { name: 'Cacio e pepe', priceCents: 1800 },
        OTHER_STORE,
      )
    ).body;

    const withCategory = await call('post', '/items', OWNER, {
      name: 'Taco',
      priceCents: 450,
      categoryId: theirs.id,
    });
    expect(withCategory.body).toEqual({
      code: 'bad_request',
      fields: ['categoryId'],
    });
    const withGroup = await call('post', '/items', OWNER, {
      name: 'Taco',
      priceCents: 450,
      modifierGroupIds: [theirGroup.id],
    });
    expect(withGroup.body).toEqual({
      code: 'bad_request',
      fields: ['modifierGroupIds'],
    });

    for (const [method, path, body] of [
      ['patch', `/items/${theirItem.id}`, { isAvailable: false }],
      ['delete', `/items/${theirItem.id}`],
      ['patch', `/categories/${theirs.id}`, { name: 'Mine now' }],
      ['delete', `/categories/${theirs.id}`],
      ['put', `/modifier-groups/${theirGroup.id}`, group],
      ['delete', `/modifier-groups/${theirGroup.id}`],
      ['put', '/items/order', { categoryId: theirs.id, itemIds: [] }],
    ] as const) {
      const res = await call(method, path, OWNER, body);
      expect({ path, status: res.status }).toEqual({ path, status: 404 });
    }
    expect(
      (await call('get', '/catalog', OTHER_OWNER, undefined, OTHER_STORE)).body
        .items[0],
    ).toMatchObject({
      name: 'Cacio e pepe',
      isAvailable: true,
    });
  });

  it('refuses an order that does not list exactly the current menu', async () => {
    const a = (await call('post', '/categories', OWNER, { name: 'A' })).body;
    await call('post', '/categories', OWNER, { name: 'B' });
    const res = await call('put', '/categories/order', OWNER, {
      categoryIds: [a.id],
    });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ code: 'not_allowed' });
    expect(
      (
        await call('put', '/categories/order', OWNER, {
          categoryIds: [a.id, a.id],
        })
      ).status,
    ).toBe(400);
  });

  it('refuses a category past the limit', async () => {
    for (let i = 0; i < LIMITS.categories; i++) {
      menu.categories.push({
        id: crypto.randomUUID(),
        storeId: STORE,
        name: `C${i}`,
        position: i,
      });
    }
    const res = await call('post', '/categories', OWNER, { name: 'One more' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ code: 'not_allowed' });
  });

  it('refuses keeping an option of another group', async () => {
    const created = (await call('post', '/modifier-groups', OWNER, group)).body;
    const other = (await call('post', '/modifier-groups', OWNER, group)).body;
    const res = await call('put', `/modifier-groups/${created.id}`, OWNER, {
      ...group,
      options: [{ id: other.options[0].id, name: 'Verde', priceCents: 0 }],
    });
    expect(res.body).toEqual({ code: 'bad_request', fields: ['options'] });
  });

  it('answers 404 for a missing item', async () => {
    const res = await call('patch', `/items/${ID}`, OWNER, {
      isAvailable: false,
    });
    expect(res.status).toBe(404);
  });
});
