/**
 * The single place where order state transitions are decided.
 *
 * Each (kind, fulfilment) pair has its own path on one engine. The database
 * only checks that a state value is valid and that the version matches
 * (optimistic locking); whether a move is allowed is decided here.
 */

export const ORDER_KINDS = ['restaurant', 'retail', 'parcel'] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];

export const FULFILMENTS = ['delivery', 'pickup'] as const;
export type Fulfilment = (typeof FULFILMENTS)[number];

export const ORDER_STATES = [
  'pending_payment',
  'placed',
  'accepted',
  'picking',
  'packed',
  'ready',
  'courier_assigned',
  'picked_up',
  'delivered',
  'collected',
  'undeliverable',
  'returning',
  'returned',
  'completed',
  'cancelled',
  'rejected',
  'expired',
] as const;
export type OrderState = (typeof ORDER_STATES)[number];

export const ACTOR_ROLES = [
  'customer',
  'merchant',
  'courier',
  'provider',
  'system',
  'admin',
] as const;
export type ActorRole = (typeof ACTOR_ROLES)[number];

export const TERMINAL_ORDER_STATES: ReadonlySet<OrderState> =
  new Set<OrderState>([
    'completed',
    'cancelled',
    'rejected',
    'expired',
    'returned',
  ]);

export interface OrderTransition {
  readonly from: OrderState;
  readonly to: OrderState;
  readonly actors: readonly ActorRole[];
}

export type FlowKey = `${OrderKind}:${Fulfilment}`;

const t = (
  from: OrderState,
  to: OrderState,
  ...actors: ActorRole[]
): OrderTransition => ({ from, to, actors });

/** Every order starts here, whatever its kind. */
const PAYMENT: readonly OrderTransition[] = [
  t('pending_payment', 'placed', 'system'),
  t('pending_payment', 'expired', 'system'),
];

/** Before a merchant accepts, the customer may cancel and the system may time out. */
const MERCHANT_DECISION = (acceptedBy: ActorRole[]): OrderTransition[] => [
  t('placed', 'accepted', ...acceptedBy),
  t('placed', 'rejected', 'merchant'),
  t('placed', 'cancelled', 'customer', 'system', 'admin'),
];

/**
 * Hand-over to a courier or a third-party fleet. Once goods leave the store
 * the order is never cancelled; money is corrected with refund records.
 */
const COURIER_LEG: readonly OrderTransition[] = [
  t('picked_up', 'delivered', 'courier', 'provider'),
  t('picked_up', 'undeliverable', 'courier', 'provider'),
  t('delivered', 'completed', 'system'),
];

/** Goods that can go back (retail, parcels) return; food cannot. */
const RETURN_LEG: readonly OrderTransition[] = [
  t('undeliverable', 'returning', 'courier', 'provider', 'system'),
];

const FLOWS: Readonly<Record<FlowKey, readonly OrderTransition[]>> = {
  'restaurant:delivery': [
    ...PAYMENT,
    ...MERCHANT_DECISION(['merchant']),
    t('accepted', 'ready', 'merchant'),
    // Couriers may collect before the kitchen marks the order ready.
    t('accepted', 'picked_up', 'courier', 'provider'),
    t('ready', 'picked_up', 'courier', 'provider'),
    // The card is charged on acceptance; the system cancels if that fails.
    t('accepted', 'cancelled', 'merchant', 'system', 'admin'),
    t('ready', 'cancelled', 'admin'),
    ...COURIER_LEG,
    // Food is not brought back; the order closes after the claims window.
    t('undeliverable', 'completed', 'system'),
  ],
  'restaurant:pickup': [
    ...PAYMENT,
    ...MERCHANT_DECISION(['merchant']),
    t('accepted', 'ready', 'merchant'),
    t('ready', 'collected', 'merchant'),
    t('collected', 'completed', 'system'),
    t('accepted', 'cancelled', 'merchant', 'system', 'admin'),
    t('ready', 'cancelled', 'admin'),
  ],
  'retail:delivery': [
    ...PAYMENT,
    // Platform-owned stores accept automatically.
    ...MERCHANT_DECISION(['merchant', 'system']),
    t('accepted', 'picking', 'merchant'),
    t('picking', 'packed', 'merchant'),
    t('packed', 'picked_up', 'courier', 'provider'),
    t('accepted', 'cancelled', 'merchant', 'admin'),
    t('picking', 'cancelled', 'merchant', 'admin'),
    t('packed', 'cancelled', 'admin'),
    ...COURIER_LEG,
    ...RETURN_LEG,
    // The store confirms the goods are back.
    t('returning', 'returned', 'merchant'),
  ],
  'retail:pickup': [
    ...PAYMENT,
    ...MERCHANT_DECISION(['merchant', 'system']),
    t('accepted', 'picking', 'merchant'),
    t('picking', 'packed', 'merchant'),
    t('packed', 'collected', 'merchant'),
    t('collected', 'completed', 'system'),
    t('accepted', 'cancelled', 'merchant', 'admin'),
    t('picking', 'cancelled', 'merchant', 'admin'),
    t('packed', 'cancelled', 'admin'),
  ],
  'parcel:delivery': [
    ...PAYMENT,
    t('placed', 'courier_assigned', 'system'),
    t('placed', 'cancelled', 'customer', 'system', 'admin'),
    // The courier dropped the job before pickup: dispatch again.
    t('courier_assigned', 'placed', 'system'),
    // Includes a courier refusing a prohibited or oversize parcel at pickup.
    t(
      'courier_assigned',
      'cancelled',
      'customer',
      'courier',
      'system',
      'admin',
    ),
    t('courier_assigned', 'picked_up', 'courier', 'provider'),
    ...COURIER_LEG,
    ...RETURN_LEG,
    // The courier hands the parcel back to the sender, with proof.
    t('returning', 'returned', 'courier', 'provider'),
  ],
  // A parcel is always delivered; there is no parcel pick-up.
  'parcel:pickup': [],
};

export function flowFor(
  kind: OrderKind,
  fulfilment: Fulfilment,
): readonly OrderTransition[] {
  return FLOWS[`${kind}:${fulfilment}`];
}

export type TransitionError =
  | 'invalid_flow'
  | 'terminal_state'
  | 'not_allowed'
  | 'actor_not_permitted'
  | 'stale_version';

export type TransitionResult =
  | { readonly ok: true; readonly state: OrderState; readonly version: number }
  | { readonly ok: false; readonly error: TransitionError };

export interface OrderSnapshot {
  readonly kind: OrderKind;
  readonly fulfilment: Fulfilment;
  readonly state: OrderState;
  readonly version: number;
}

export interface TransitionRequest {
  readonly to: OrderState;
  readonly actor: ActorRole;
  /** The version the caller read; a mismatch means someone moved the order first. */
  readonly expectedVersion: number;
}

export function transitionOrder(
  order: OrderSnapshot,
  request: TransitionRequest,
): TransitionResult {
  const flow = flowFor(order.kind, order.fulfilment);
  if (flow.length === 0) return { ok: false, error: 'invalid_flow' };
  if (request.expectedVersion !== order.version)
    return { ok: false, error: 'stale_version' };
  if (TERMINAL_ORDER_STATES.has(order.state))
    return { ok: false, error: 'terminal_state' };

  const move = flow.find((m) => m.from === order.state && m.to === request.to);
  if (!move) return { ok: false, error: 'not_allowed' };
  if (!move.actors.includes(request.actor))
    return { ok: false, error: 'actor_not_permitted' };

  return { ok: true, state: move.to, version: order.version + 1 };
}
