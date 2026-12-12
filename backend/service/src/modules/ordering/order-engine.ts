import type { Tx } from '../../db/database.js';
import { broadcast } from '../../platform/realtime.js';
import {
  type DeliveryJobState,
  type JobActor,
  type JobTransitionError,
  transitionJob,
} from '../fulfilment/delivery-job-state-machine.js';
import {
  type ActorRole,
  type Fulfilment,
  type OrderKind,
  type OrderState,
  type TransitionError,
  transitionOrder,
} from './order-state-machine.js';

/*
 * Every change to an order or its delivery job goes through here, inside one
 * transaction that also holds its money and follow-ups (ledger entries and
 * outbox rows). Rows are always locked in the same order: the order, then
 * its job, then the job's offer, then courier status. Two paths that take
 * locks in one order cannot deadlock each other.
 */

/** An order locked until the transaction ends. */
export interface LockedOrder {
  readonly id: string;
  readonly kind: OrderKind;
  readonly fulfilment: Fulfilment;
  readonly state: OrderState;
  readonly version: number;
  readonly customerId: string;
  readonly storeId: string | null;
  readonly totalCents: number;
  readonly currency: string;
}

/** Locks an order. Always the first lock a transaction takes. */
export async function lockOrder(
  tx: Tx,
  orderId: string,
): Promise<LockedOrder | null> {
  const { rows } = await tx.query<{
    id: string;
    kind: OrderKind;
    fulfilment: Fulfilment;
    state: OrderState;
    state_version: number;
    customer_id: string;
    store_id: string | null;
    total_cents: number;
    currency: string;
  }>(
    `select id, kind, fulfilment, state, state_version, customer_id, store_id,
            total_cents, currency
       from public.orders
      where id = $1
        for update`,
    [orderId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    fulfilment: row.fulfilment,
    state: row.state,
    version: row.state_version,
    customerId: row.customer_id,
    storeId: row.store_id,
    totalCents: row.total_cents,
    currency: row.currency,
  };
}

export interface OrderMove {
  readonly to: OrderState;
  readonly actor: ActorRole;
  /** The person acting; null for the system and third-party fleets. */
  readonly actorId: string | null;
  /** The version the caller read, or the version a timer was set at. */
  readonly expectedVersion: number;
  readonly reason?: string;
}

export type OrderMoveResult =
  | { readonly ok: true; readonly order: LockedOrder }
  | { readonly ok: false; readonly error: TransitionError };

/**
 * Moves a locked order one step if the transition table and version allow
 * it, and records the step: new state, a history row, and hints to the
 * order's and store's listeners. Writes nothing when it refuses.
 */
export async function moveOrder(
  tx: Tx,
  order: LockedOrder,
  move: OrderMove,
): Promise<OrderMoveResult> {
  const result = transitionOrder(order, move);
  if (!result.ok) return result;

  const updated = await tx.query(
    `update public.orders set state = $2, state_version = $3
      where id = $1 and state_version = $4`,
    [order.id, result.state, result.version, order.version],
  );
  if (updated.rowCount !== 1) {
    throw new Error(`Order ${order.id} changed while locked`);
  }
  await tx.query(
    `insert into public.order_events
       (order_id, from_state, to_state, actor_role, actor_id, state_version, reason)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      order.id,
      order.state,
      result.state,
      move.actor,
      move.actorId,
      result.version,
      move.reason ?? null,
    ],
  );

  const hint = {
    orderId: order.id,
    state: result.state,
    version: result.version,
  };
  await broadcast(tx, `order:${order.id}`, 'order.updated', hint);
  if (order.storeId) {
    await broadcast(tx, `store:${order.storeId}`, 'order.updated', hint);
  }
  return {
    ok: true,
    order: { ...order, state: result.state, version: result.version },
  };
}

/** A delivery job locked until the transaction ends. */
export interface LockedJob {
  readonly id: string;
  readonly orderId: string;
  readonly courierId: string | null;
  readonly state: DeliveryJobState;
  readonly version: number;
}

/**
 * Locks one of a locked order's delivery jobs. Taking the order first is
 * what keeps a courier's step and a customer's cancel from deadlocking.
 */
export async function lockJob(
  tx: Tx,
  order: LockedOrder,
  jobId: string,
): Promise<LockedJob | null> {
  const { rows } = await tx.query<{
    id: string;
    order_id: string;
    courier_id: string | null;
    state: DeliveryJobState;
    state_version: number;
  }>(
    `select id, order_id, courier_id, state, state_version
       from public.delivery_jobs
      where id = $1 and order_id = $2
        for update`,
    [jobId, order.id],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id,
    courierId: row.courier_id,
    state: row.state,
    version: row.state_version,
  };
}

export interface JobMove {
  readonly to: DeliveryJobState;
  readonly actor: JobActor;
  readonly expectedVersion: number;
  /** The courier taking the job, when it becomes assigned. */
  readonly courierId?: string;
}

export type JobMoveResult =
  | { readonly ok: true; readonly job: LockedJob }
  | { readonly ok: false; readonly error: JobTransitionError };

/**
 * Moves a locked job one step and tells its listeners: the order's, and the
 * courier who has it or just lost it. A job sent back to unassigned keeps no
 * courier.
 */
export async function moveJob(
  tx: Tx,
  job: LockedJob,
  move: JobMove,
): Promise<JobMoveResult> {
  const result = transitionJob(job, move);
  if (!result.ok) return result;

  const courierId =
    result.state === 'unassigned' ? null : (move.courierId ?? job.courierId);
  const updated = await tx.query(
    `update public.delivery_jobs
        set state = $2, state_version = $3, courier_id = $4
      where id = $1 and state_version = $5`,
    [job.id, result.state, result.version, courierId, job.version],
  );
  if (updated.rowCount !== 1) {
    throw new Error(`Delivery job ${job.id} changed while locked`);
  }

  const hint = {
    orderId: job.orderId,
    jobId: job.id,
    state: result.state,
    version: result.version,
  };
  await broadcast(tx, `order:${job.orderId}`, 'job.updated', hint);
  for (const courier of new Set([job.courierId, courierId])) {
    if (courier) await broadcast(tx, `courier:${courier}`, 'job.updated', hint);
  }
  return {
    ok: true,
    job: { ...job, courierId, state: result.state, version: result.version },
  };
}
