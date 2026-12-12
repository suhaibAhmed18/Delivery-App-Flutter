import {
  cents,
  idList,
  menuDescription,
  menuName,
  parseCategory,
  parseGroup,
  parseItemChange,
  parseNewItem,
  parseStoreChange,
  photoBaseUrl,
  photoUrl,
} from './menu-input.js';
import { sameMembers } from './menu-store.js';

const STORE = '3f2b6c1e-8a4d-4c2b-9e5f-1a2b3c4d5e6f';
const OTHER = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const PHOTO = 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e';
const BASE = photoBaseUrl(new URL('https://abcd.supabase.co'));
const url = (store: string, name: string) => `${BASE}/${store}/${name}`;

describe('menu text', () => {
  it('trims and folds spaces, and keeps menu punctuation and emoji', () => {
    expect(menuName('  Pollo   asado  ', 120)).toBe('Pollo asado');
    expect(menuName('Jalapeño poppers (6) – 20% off*', 120)).toBe(
      'Jalapeño poppers (6) – 20% off*',
    );
    expect(menuName('Spicy 🌶 wings', 120)).toBe('Spicy 🌶 wings');
  });

  it('refuses empty, long and markup-like names', () => {
    expect(menuName('   ', 80)).toBeNull();
    expect(menuName('x'.repeat(81), 80)).toBeNull();
    expect(menuName('<b>Tacos</b>', 80)).toBeNull();
    expect(menuName('Tacos {al pastor}', 80)).toBeNull();
    expect(menuName('Tacos\u0000', 80)).toBeNull();
    expect(menuName(42, 80)).toBeNull();
  });

  it('keeps line breaks in descriptions, at most one blank line', () => {
    expect(
      menuDescription(' Corn tortillas,\r\n\r\n\r\n  salsa verde '),
    ).toEqual({
      ok: true,
      value: 'Corn tortillas,\n\nsalsa verde',
    });
    expect(menuDescription('')).toEqual({ ok: true, value: null });
    expect(menuDescription(null)).toEqual({ ok: true, value: null });
    expect(menuDescription('x'.repeat(1001))).toEqual({ ok: false });
    expect(menuDescription('<script>')).toEqual({ ok: false });
  });
});

describe('prices', () => {
  it('takes whole cents within the limit', () => {
    expect(cents(0, 100_000)).toBe(0);
    expect(cents(1299, 100_000)).toBe(1299);
    expect(cents(100_000, 100_000)).toBe(100_000);
  });

  it('refuses fractions, negatives, strings and amounts over the limit', () => {
    expect(cents(12.99, 100_000)).toBeNull();
    expect(cents(-1, 100_000)).toBeNull();
    expect(cents('1299', 100_000)).toBeNull();
    expect(cents(100_001, 100_000)).toBeNull();
    expect(cents(Number.NaN, 100_000)).toBeNull();
    expect(cents(2 ** 60, Number.MAX_VALUE)).toBeNull();
  });
});

describe('photos', () => {
  it('is always https, even for a local stack', () => {
    expect(photoBaseUrl(new URL('http://127.0.0.1:54321'))).toBe(
      'https://127.0.0.1:54321/storage/v1/object/public/store-photos',
    );
  });

  it('takes a generated name in the store’s own folder', () => {
    for (const ext of ['jpg', 'png', 'webp']) {
      const u = url(STORE, `${PHOTO}.${ext}`);
      expect(photoUrl(u, STORE, BASE)).toBe(u);
    }
    expect(photoUrl(null, STORE, BASE)).toBeNull();
  });

  it('refuses another store’s folder, other names, types and hosts', () => {
    expect(photoUrl(url(OTHER, `${PHOTO}.jpg`), STORE, BASE)).toBeUndefined();
    expect(photoUrl(url(STORE, 'menu.jpg'), STORE, BASE)).toBeUndefined();
    expect(photoUrl(url(STORE, `${PHOTO}.gif`), STORE, BASE)).toBeUndefined();
    expect(photoUrl(url(STORE, `${PHOTO}.svg`), STORE, BASE)).toBeUndefined();
    expect(photoUrl(url(STORE, `x/${PHOTO}.jpg`), STORE, BASE)).toBeUndefined();
    expect(
      photoUrl(`https://evil.example/${STORE}/${PHOTO}.jpg`, STORE, BASE),
    ).toBeUndefined();
    expect(
      photoUrl(
        url(STORE, `${PHOTO}.jpg`).replace('https:', 'http:'),
        STORE,
        BASE,
      ),
    ).toBeUndefined();
    expect(photoUrl(42, STORE, BASE)).toBeUndefined();
  });
});

describe('items', () => {
  it('needs a name and a price, and fills in the rest', () => {
    expect(
      parseNewItem({ name: 'Carnitas taco', priceCents: 450 }, STORE, BASE),
    ).toEqual({
      ok: true,
      value: {
        name: 'Carnitas taco',
        priceCents: 450,
        description: null,
        categoryId: null,
        imageUrl: null,
        isAvailable: true,
        modifierGroupIds: [],
      },
    });
    expect(parseNewItem({}, STORE, BASE)).toEqual({
      ok: false,
      fields: ['name', 'priceCents'],
    });
    expect(parseNewItem(null, STORE, BASE)).toEqual({
      ok: false,
      fields: ['name', 'priceCents'],
    });
  });

  it('names every wrong field, and fields it does not take', () => {
    const result = parseNewItem(
      {
        name: '',
        priceCents: 4.5,
        categoryId: 'drinks',
        imageUrl: 'https://evil.example/x.jpg',
        isAvailable: 'yes',
        modifierGroupIds: [PHOTO, PHOTO],
        restrictionClass: 'age_21',
      },
      STORE,
      BASE,
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && [...result.fields].sort()).toEqual(
      [
        'categoryId',
        'imageUrl',
        'isAvailable',
        'modifierGroupIds',
        'name',
        'priceCents',
        'restrictionClass',
      ].sort(),
    );
  });

  it('changes only the fields sent', () => {
    expect(parseItemChange({ isAvailable: false }, STORE, BASE)).toEqual({
      ok: true,
      value: { isAvailable: false },
    });
    expect(
      parseItemChange({ priceCents: 1299, categoryId: null }, STORE, BASE),
    ).toEqual({
      ok: true,
      value: { priceCents: 1299, categoryId: null },
    });
    expect(parseItemChange({}, STORE, BASE)).toEqual({ ok: false, fields: [] });
  });

  it('takes at most 10 distinct option groups', () => {
    const ids = Array.from(
      { length: 11 },
      (_, i) => `${PHOTO.slice(0, -2)}${String(i).padStart(2, '0')}`,
    );
    expect(idList(ids.slice(0, 10), 10)).toHaveLength(10);
    expect(idList(ids, 10)).toBeNull();
    expect(idList([ids[0], ids[0]], 10)).toBeNull();
    expect(idList(['not-a-uuid'], 10)).toBeNull();
  });
});

describe('categories', () => {
  it('takes a name only', () => {
    expect(parseCategory({ name: ' Tacos ' })).toEqual({
      ok: true,
      value: { name: 'Tacos' },
    });
    expect(parseCategory({ name: 'Tacos', position: 3 })).toEqual({
      ok: false,
      fields: ['position'],
    });
    expect(parseCategory({ name: '' })).toEqual({
      ok: false,
      fields: ['name'],
    });
  });
});

describe('option groups', () => {
  const salsa = { name: 'Salsa', priceCents: 0 };
  const guac = { name: 'Guacamole', priceCents: 150 };

  it('takes a required single choice, and keeps option ids', () => {
    const result = parseGroup({
      name: 'Salsa',
      minChoices: 1,
      maxChoices: 1,
      options: [
        { ...salsa, id: PHOTO },
        { ...guac, isAvailable: false },
      ],
    });
    expect(result).toEqual({
      ok: true,
      value: {
        name: 'Salsa',
        minChoices: 1,
        maxChoices: 1,
        options: [
          { id: PHOTO, name: 'Salsa', priceCents: 0, isAvailable: true },
          { id: null, name: 'Guacamole', priceCents: 150, isAvailable: false },
        ],
      },
    });
  });

  it('refuses bounds the options cannot meet', () => {
    const group = (minChoices: number, maxChoices: number) =>
      parseGroup({
        name: 'Extras',
        minChoices,
        maxChoices,
        options: [salsa, guac],
      });
    expect(group(0, 2).ok).toBe(true);
    expect(group(3, 3)).toEqual({
      ok: false,
      fields: ['minChoices', 'maxChoices'],
    });
    expect(group(0, 3)).toEqual({ ok: false, fields: ['maxChoices'] });
    expect(group(2, 1)).toEqual({ ok: false, fields: ['maxChoices'] });
    expect(group(0, 0)).toEqual({ ok: false, fields: ['maxChoices'] });
    expect(group(-1, 1)).toEqual({ ok: false, fields: ['minChoices'] });
  });

  it('refuses no options, too many, bad prices and a kept id twice', () => {
    const base = { name: 'Extras', minChoices: 0, maxChoices: 1 };
    expect(parseGroup({ ...base, options: [] })).toEqual({
      ok: false,
      fields: ['options'],
    });
    expect(
      parseGroup({
        ...base,
        options: Array.from({ length: 31 }, (_, i) => ({
          name: `O${i}`,
          priceCents: 0,
        })),
      }),
    ).toEqual({ ok: false, fields: ['options'] });
    expect(
      parseGroup({
        ...base,
        options: [{ name: 'Cheese', priceCents: 10_001 }],
      }),
    ).toEqual({
      ok: false,
      fields: ['options'],
    });
    expect(
      parseGroup({ ...base, options: [{ name: 'Cheese', priceCents: -50 }] }),
    ).toEqual({
      ok: false,
      fields: ['options'],
    });
    expect(
      parseGroup({
        ...base,
        options: [
          { ...salsa, id: PHOTO },
          { ...guac, id: PHOTO },
        ],
      }),
    ).toEqual({ ok: false, fields: ['options'] });
  });
});

describe('store settings', () => {
  it('takes pause, prep time and photo, each alone', () => {
    expect(parseStoreChange({ acceptingOrders: false }, STORE, BASE)).toEqual({
      ok: true,
      value: { acceptingOrders: false },
    });
    expect(parseStoreChange({ prepMinutes: 5 }, STORE, BASE).ok).toBe(true);
    expect(parseStoreChange({ prepMinutes: 120 }, STORE, BASE).ok).toBe(true);
    expect(parseStoreChange({ imageUrl: null }, STORE, BASE)).toEqual({
      ok: true,
      value: { imageUrl: null },
    });
  });

  it('keeps prep time between 5 and 120 whole minutes', () => {
    for (const prepMinutes of [4, 121, 12.5, '20']) {
      expect(parseStoreChange({ prepMinutes }, STORE, BASE)).toEqual({
        ok: false,
        fields: ['prepMinutes'],
      });
    }
  });

  it('refuses an empty change and fields it does not take', () => {
    expect(parseStoreChange({}, STORE, BASE)).toEqual({
      ok: false,
      fields: [],
    });
    expect(parseStoreChange({ status: 'active' }, STORE, BASE)).toEqual({
      ok: false,
      fields: ['status'],
    });
  });
});

describe('reordering', () => {
  it('needs exactly the current ids, each once', () => {
    expect(sameMembers(['a', 'b', 'c'], ['c', 'a', 'b'])).toBe(true);
    expect(sameMembers(['a', 'b', 'c'], ['a', 'b'])).toBe(false);
    expect(sameMembers(['a', 'b'], ['a', 'b', 'x'])).toBe(false);
    expect(sameMembers(['a', 'b'], ['a', 'a'])).toBe(false);
    expect(sameMembers([], [])).toBe(true);
  });
});
