import {
  bpsOf,
  type CatalogItem,
  priceCart,
  priceOrder,
  type ZonePricing,
} from './pricing.js';

// The demo zone: $2.99 delivery, 10% service ($1.99 to $8), $2 under $10,
// 8.25% interim tax.
const AUSTIN: ZonePricing = {
  deliveryFeeCents: 299,
  serviceFeeBps: 1000,
  serviceFeeMinCents: 199,
  serviceFeeMaxCents: 800,
  smallOrderThresholdCents: 1000,
  smallOrderFeeCents: 200,
  taxBps: 825,
};

const PASTA: CatalogItem = {
  id: 'pasta',
  name: 'Tagliatelle al ragù',
  priceCents: 1800,
  isAvailable: true,
  restrictionClass: 'none',
  groups: [
    {
      id: 'size',
      name: 'Size',
      minChoices: 1,
      maxChoices: 1,
      options: [
        { id: 'regular', name: 'Regular', priceCents: 0, isAvailable: true },
        { id: 'large', name: 'Large', priceCents: 400, isAvailable: true },
      ],
    },
    {
      id: 'addon',
      name: 'Add on',
      minChoices: 0,
      maxChoices: 2,
      options: [
        {
          id: 'parm',
          name: 'Extra parmesan',
          priceCents: 150,
          isAvailable: true,
        },
        { id: 'burrata', name: 'Burrata', priceCents: 450, isAvailable: true },
        {
          id: 'chili',
          name: 'Chili flakes',
          priceCents: 0,
          isAvailable: false,
        },
      ],
    },
  ],
};
const WATER: CatalogItem = {
  id: 'water',
  name: 'Sparkling water',
  priceCents: 350,
  isAvailable: true,
  restrictionClass: 'none',
  groups: [],
};
const WINE: CatalogItem = { ...WATER, id: 'wine', restrictionClass: 'age_21' };
const TIRAMISU: CatalogItem = { ...WATER, id: 'tiramisu', isAvailable: false };

const catalog = new Map(
  [PASTA, WATER, WINE, TIRAMISU].map((item) => [item.id, item]),
);

describe('bpsOf', () => {
  it('rounds half up to the cent', () => {
    expect(bpsOf(1000, 825)).toBe(83); // 82.5
    expect(bpsOf(999, 825)).toBe(82); // 82.4175
    expect(bpsOf(0, 1000)).toBe(0);
  });
});

describe('priceOrder', () => {
  it('itemises a normal order and adds it up', () => {
    const money = priceOrder(3600, AUSTIN);
    expect(money).toEqual({
      currency: 'USD',
      subtotalCents: 3600,
      deliveryFeeCents: 299,
      serviceFeeCents: 360,
      smallOrderFeeCents: 0,
      taxCents: 297,
      tipCents: 0,
      totalCents: 3600 + 299 + 360 + 297,
    });
  });

  it('keeps the service fee between the floor and the cap', () => {
    expect(priceOrder(1500, AUSTIN).serviceFeeCents).toBe(199);
    expect(priceOrder(20_000, AUSTIN).serviceFeeCents).toBe(800);
  });

  it('adds the small-order fee only under the threshold', () => {
    expect(priceOrder(999, AUSTIN).smallOrderFeeCents).toBe(200);
    expect(priceOrder(1000, AUSTIN).smallOrderFeeCents).toBe(0);
  });

  it('taxes the food subtotal only', () => {
    expect(priceOrder(350, AUSTIN)).toMatchObject({
      taxCents: 29, // 28.875
      totalCents: 350 + 299 + 199 + 200 + 29,
    });
  });
});

describe('priceCart', () => {
  it('prices items with their options from the catalogue', () => {
    const cart = priceCart(catalog, [
      { itemId: 'pasta', quantity: 2, optionIds: ['large', 'parm'] },
      { itemId: 'water', quantity: 1, optionIds: [] },
    ]);
    expect(cart).toEqual({
      ok: true,
      subtotalCents: (1800 + 400 + 150) * 2 + 350,
      lines: [
        {
          itemId: 'pasta',
          name: 'Tagliatelle al ragù',
          quantity: 2,
          unitPriceCents: 2350,
          options: [
            {
              groupId: 'size',
              optionId: 'large',
              name: 'Large',
              priceCents: 400,
            },
            {
              groupId: 'addon',
              optionId: 'parm',
              name: 'Extra parmesan',
              priceCents: 150,
            },
          ],
          lineTotalCents: 4700,
        },
        {
          itemId: 'water',
          name: 'Sparkling water',
          quantity: 1,
          unitPriceCents: 350,
          options: [],
          lineTotalCents: 350,
        },
      ],
    });
  });

  it.each([
    [
      'a missing required choice',
      { itemId: 'pasta', quantity: 1, optionIds: [] },
    ],
    [
      'too many choices',
      { itemId: 'pasta', quantity: 1, optionIds: ['regular', 'large'] },
    ],
    [
      'a sold-out option',
      { itemId: 'pasta', quantity: 1, optionIds: ['regular', 'chili'] },
    ],
    [
      'an option of another item',
      { itemId: 'water', quantity: 1, optionIds: ['regular'] },
    ],
    [
      'an unknown option',
      { itemId: 'pasta', quantity: 1, optionIds: ['regular', 'nope'] },
    ],
    ['a sold-out item', { itemId: 'tiramisu', quantity: 1, optionIds: [] }],
    ['an age-restricted item', { itemId: 'wine', quantity: 1, optionIds: [] }],
    ['an unknown item', { itemId: 'ghost', quantity: 1, optionIds: [] }],
  ])('refuses %s, naming the line', (_, line) => {
    expect(
      priceCart(catalog, [
        { itemId: 'water', quantity: 1, optionIds: [] },
        line,
      ]),
    ).toEqual({ ok: false, fields: ['lines.1'] });
  });
});
