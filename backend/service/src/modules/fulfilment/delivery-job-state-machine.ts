/**
 * The delivery job is the logistics record for one trip (stops, proofs,
 * provider), separate from the order. A return trip is a new job.
 */

export const DELIVERY_PROVIDERS = [
  'own_fleet',
  'uber_direct',
  'doordash_drive',
] as const;
export type DeliveryProvider = (typeof DELIVERY_PROVIDERS)[number];

export const DELIVERY_JOB_STATES = [
  'unassigned',
  'offered',
  'assigned',
  'at_pickup',
  'picked_up',
  'at_dropoff',
  'delivered',
  'failed',
  'cancelled',
] as const;
export type DeliveryJobState = (typeof DELIVERY_JOB_STATES)[number];

export const JOB_ACTORS = ['courier', 'provider', 'system', 'admin'] as const;
export type JobActor = (typeof JOB_ACTORS)[number];

export const TERMINAL_JOB_STATES: ReadonlySet<DeliveryJobState> =
  new Set<DeliveryJobState>(['delivered', 'failed', 'cancelled']);

export interface JobTransition {
  readonly from: DeliveryJobState;
  readonly to: DeliveryJobState;
  readonly actors: readonly JobActor[];
}

const t = (
  from: DeliveryJobState,
  to: DeliveryJobState,
  ...actors: JobActor[]
): JobTransition => ({
  from,
  to,
  actors,
});

export const JOB_TRANSITIONS: readonly JobTransition[] = [
  // Own fleet: offer to one courier at a time.
  t('unassigned', 'offered', 'system'),
  t('offered', 'assigned', 'courier'),
  // Declined by the courier, or the offer timed out.
  t('offered', 'unassigned', 'courier', 'system'),
  // A third-party fleet assigns its own courier.
  t('unassigned', 'assigned', 'provider', 'admin'),
  // The courier drops the job before pickup, or dispatch reassigns it.
  t('assigned', 'unassigned', 'courier', 'system', 'admin'),
  t('assigned', 'at_pickup', 'courier', 'provider'),
  t('assigned', 'picked_up', 'courier', 'provider'),
  t('at_pickup', 'picked_up', 'courier', 'provider'),
  t('picked_up', 'at_dropoff', 'courier', 'provider'),
  // Fleet webhooks may skip the arrival event.
  t('picked_up', 'delivered', 'courier', 'provider'),
  t('at_dropoff', 'delivered', 'courier', 'provider'),
  t('picked_up', 'failed', 'courier', 'provider'),
  t('at_dropoff', 'failed', 'courier', 'provider'),
  // Cancelled only before the goods are collected.
  t('unassigned', 'cancelled', 'system', 'admin'),
  t('offered', 'cancelled', 'system', 'admin'),
  t('assigned', 'cancelled', 'system', 'admin', 'provider'),
  t('at_pickup', 'cancelled', 'system', 'admin', 'provider'),
];

export type JobTransitionError =
  'terminal_state' | 'not_allowed' | 'actor_not_permitted' | 'stale_version';

export type JobTransitionResult =
  | {
      readonly ok: true;
      readonly state: DeliveryJobState;
      readonly version: number;
    }
  | { readonly ok: false; readonly error: JobTransitionError };

export function transitionJob(
  job: { readonly state: DeliveryJobState; readonly version: number },
  request: {
    readonly to: DeliveryJobState;
    readonly actor: JobActor;
    readonly expectedVersion: number;
  },
): JobTransitionResult {
  if (request.expectedVersion !== job.version)
    return { ok: false, error: 'stale_version' };
  if (TERMINAL_JOB_STATES.has(job.state))
    return { ok: false, error: 'terminal_state' };

  const move = JOB_TRANSITIONS.find(
    (m) => m.from === job.state && m.to === request.to,
  );
  if (!move) return { ok: false, error: 'not_allowed' };
  if (!move.actors.includes(request.actor))
    return { ok: false, error: 'actor_not_permitted' };

  return { ok: true, state: move.to, version: job.version + 1 };
}
