/**
 * Prices a cart. Pure functions over what the database says: the app's
 * prices are never used. Money is integer cents throughout.
 */

/** A zone's customer fees, as stamped on every quote. */
export interface ZonePricing {
  readonly deliveryFeeCents: number;
  readonly serviceFeeBps: number;
  readonly serviceFeeMinCents: number;
  readonly serviceFeeMaxCents: number;
  readonly smallOrderThresholdCents: number;
  readonly smallOrderFeeCents: number;
  /** Interim flat sales tax until the P3 tax engine. */
  readonly taxBps: number;
}

export interface MoneyBreakdown {
  readonly currency: 'USD';
  readonly subtotalCents: number;
  readonly deliveryFeeCents: number;
  readonly serviceFeeCents: number;
  readonly smallOrderFeeCents: number;
  readonly taxCents: number;
  /** Always 0 until tipping arrives in P3. */
  readonly tipCents: 0;
  readonly totalCents: number;
}

/** Stripe's smallest card charge in US dollars. */
export const MIN_CHARGE_CENTS = 50;
/** A ceiling well above any real food order, far below Stripe's limit. */
export const MAX_SUBTOTAL_CENTS = 500_000;

/** Rounds a basis-point share of an amount to the nearest cent, half up. */
export function bpsOf(amountCents: number, bps: number): number {
  return Math.floor((amountCents * bps + 5_000) / 10_000);
}

/**
 * The itemised total. The service fee is a share of the subtotal, kept
 * between the zone's floor and cap. Orders under the threshold pay the
 * small-order fee. The interim sales tax is on the food subtotal only.
 */
export function priceOrder(
  subtotalCents: number,
  zone: ZonePricing,
): MoneyBreakdown {
  const serviceFeeCents = Math.min(
    zone.serviceFeeMaxCents,
    Math.max(zone.serviceFeeMinCents, bpsOf(subtotalCents, zone.serviceFeeBps)),
  );
  const smallOrderFeeCents =
    subtotalCents < zone.smallOrderThresholdCents ? zone.smallOrderFeeCents : 0;
  const taxCents = bpsOf(subtotalCents, zone.taxBps);
  const totalCents =
    subtotalCents +
    zone.deliveryFeeCents +
    serviceFeeCents +
    smallOrderFeeCents +
    taxCents;
  return {
    currency: 'USD',
    subtotalCents,
    deliveryFeeCents: zone.deliveryFeeCents,
    serviceFeeCents,
    smallOrderFeeCents,
    taxCents,
    tipCents: 0,
    totalCents,
  };
}

export interface CatalogOption {
  readonly id: string;
  readonly name: string;
  readonly priceCents: number;
  readonly isAvailable: boolean;
}

export interface CatalogGroup {
  readonly id: string;
  readonly name: string;
  readonly minChoices: number;
  readonly maxChoices: number;
  readonly options: readonly CatalogOption[];
}

/** An item as the database has it now, with the groups it uses. */
export interface CatalogItem {
  readonly id: string;
  readonly name: string;
  readonly priceCents: number;
  readonly isAvailable: boolean;
  readonly restrictionClass: string;
  readonly groups: readonly CatalogGroup[];
}

/** One line of the cart, as the app sends it. */
export interface CartLine {
  readonly itemId: string;
  readonly quantity: number;
  readonly optionIds: readonly string[];
}

export interface ChosenOption {
  readonly groupId: string;
  readonly optionId: string;
  readonly name: string;
  readonly priceCents: number;
}

export interface PricedLine {
  readonly itemId: string;
  readonly name: string;
  readonly quantity: number;
  /** The item's price plus its options, for one. */
  readonly unitPriceCents: number;
  readonly options: readonly ChosenOption[];
  readonly lineTotalCents: number;
}

export type PricedCart =
  | {
      readonly ok: true;
      readonly lines: readonly PricedLine[];
      readonly subtotalCents: number;
    }
  | {
      readonly ok: false;
      /** Which cart lines no longer work, as `lines.<index>`. */
      readonly fields: readonly string[];
    };

/**
 * Prices each line from the catalogue. A line fails when its item is gone,
 * sold out or age-restricted, when an option is gone or sold out or does
 * not belong to the item, or when a group has too few or too many choices.
 */
export function priceCart(
  catalog: ReadonlyMap<string, CatalogItem>,
  cart: readonly CartLine[],
): PricedCart {
  const failed: string[] = [];
  const lines: PricedLine[] = [];
  cart.forEach((line, index) => {
    const priced = priceLine(catalog.get(line.itemId), line);
    if (priced) lines.push(priced);
    else failed.push(`lines.${index}`);
  });
  if (failed.length > 0) return { ok: false, fields: failed };
  return {
    ok: true,
    lines,
    subtotalCents: lines.reduce((sum, l) => sum + l.lineTotalCents, 0),
  };
}

function priceLine(
  item: CatalogItem | undefined,
  line: CartLine,
): PricedLine | null {
  if (!item?.isAvailable || item.restrictionClass !== 'none') return null;
  const wanted = new Set(line.optionIds);
  const options: ChosenOption[] = [];
  for (const group of item.groups) {
    const chosen = group.options.filter((o) => wanted.has(o.id));
    if (
      chosen.length < group.minChoices ||
      chosen.length > group.maxChoices ||
      chosen.some((o) => !o.isAvailable)
    ) {
      return null;
    }
    for (const option of chosen) {
      wanted.delete(option.id);
      options.push({
        groupId: group.id,
        optionId: option.id,
        name: option.name,
        priceCents: option.priceCents,
      });
    }
  }
  // An option that is not on this item.
  if (wanted.size > 0) return null;
  const unitPriceCents =
    item.priceCents + options.reduce((sum, o) => sum + o.priceCents, 0);
  return {
    itemId: item.id,
    name: item.name,
    quantity: line.quantity,
    unitPriceCents,
    options,
    lineTotalCents: unitPriceCents * line.quantity,
  };
}
