import type { Database, Queryable } from '../../db/database.js';
import { sqlStateOf } from '../../db/database.js';
import type { RefundStatus } from '../../payments/gateway.js';
import type { ApplicationInput, ApplicationState } from './application.js';

/** An application as the restaurant and the operations team see it. */
export interface Application {
  readonly merchantId: string;
  readonly storeId: string;
  readonly state: ApplicationState;
  readonly restaurantName: string;
  readonly legalName: string;
  readonly contactName: string;
  readonly phone: string;
  readonly cuisine: string;
  readonly address: {
    readonly line1: string;
    readonly line2: string | null;
    readonly city: string;
    readonly state: string;
    readonly postalCode: string;
  };
  readonly timeZone: string;
  /** Set when the checkout is created; what the restaurant was shown. */
  readonly feeCents: number | null;
  readonly paidAt: string | null;
  readonly decidedAt: string | null;
  readonly declineReason: string | null;
  readonly refundStatus: RefundStatus | null;
  readonly createdAt: string;
}

/** The parts only the service uses: never sent to a client. */
export interface ApplicationRecord extends Application {
  readonly applicantId: string;
  readonly checkoutSessionId: string | null;
  readonly paymentIntentId: string | null;
  readonly refundId: string | null;
}

export interface PaymentProof {
  readonly checkoutSessionId: string;
  readonly paymentIntentId: string;
  readonly amountCents: number;
}

/**
 * What a payment came to: 'paid' moved the application to review;
 * 'already_paid' is the same payment again; 'refund_due' arrived after the
 * application was declined and is recorded as owed back; 'unexpected' fits
 * nothing (wrong amount, or a second payment) and is not recorded.
 */
export type MarkPaidOutcome =
  'paid' | 'already_paid' | 'refund_due' | 'unexpected' | 'not_found';
export type DecisionOutcome = 'done' | 'not_found' | 'invalid_state';

export const APPLICATION_STORE = Symbol('ApplicationStore');

export interface ApplicationStore {
  /** The person's newest application, or null. */
  forApplicant(userId: string): Promise<ApplicationRecord | null>;
  byMerchant(merchantId: string): Promise<ApplicationRecord | null>;
  list(
    state: ApplicationState | null,
    limit: number,
  ): Promise<ApplicationRecord[]>;
  /**
   * Creates the merchant, its first store (a draft) and the application,
   * together. 'already_applied' if the person has one open or approved.
   */
  create(
    userId: string,
    input: ApplicationInput,
  ): Promise<ApplicationRecord | 'already_applied'>;
  /** Records the checkout and the fee shown, while payment is awaited. */
  setCheckout(
    merchantId: string,
    checkoutSessionId: string,
    feeCents: number,
  ): Promise<boolean>;
  /** Records a payment: an unpaid application moves to review. */
  markPaid(merchantId: string, proof: PaymentProof): Promise<MarkPaidOutcome>;
  /** Approves, and grants the applicant the store's merchant_owner role. */
  approve(merchantId: string, adminId: string): Promise<DecisionOutcome>;
  /** Declines; a paid application is left owing a refund ('pending'). */
  decline(
    merchantId: string,
    adminId: string,
    reason: string,
  ): Promise<DecisionOutcome>;
  /** Records where the refund of a declined application stands. */
  recordRefund(
    merchantId: string,
    refundId: string,
    status: RefundStatus,
  ): Promise<void>;
  /** Stores a webhook event once; false if it was seen and processed before. */
  receiveWebhook(
    eventId: string,
    type: string,
    payload: unknown,
  ): Promise<boolean>;
  webhookProcessed(eventId: string): Promise<void>;
}

const COLUMNS = `
  a.merchant_id, a.store_id, a.applicant_id, a.state, s.name as restaurant_name,
  m.legal_name, a.contact_name, a.phone, a.cuisine, s.address_line1,
  s.address_line2, s.city, s.region, s.postal_code, s.timezone, a.fee_cents,
  a.checkout_session_id, a.payment_intent_id, a.paid_at, a.decided_at,
  a.decline_reason, a.refund_status, a.refund_id, a.created_at`;

const FROM = `
  from private.merchant_applications a
  join public.merchants m on m.id = a.merchant_id
  join public.stores s on s.id = a.store_id`;

interface Row {
  merchant_id: string;
  store_id: string;
  applicant_id: string;
  state: ApplicationState;
  restaurant_name: string;
  legal_name: string;
  contact_name: string;
  phone: string;
  cuisine: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  region: string;
  postal_code: string;
  timezone: string;
  fee_cents: number | null;
  checkout_session_id: string | null;
  payment_intent_id: string | null;
  paid_at: Date | null;
  decided_at: Date | null;
  decline_reason: string | null;
  refund_status: RefundStatus | null;
  refund_id: string | null;
  created_at: Date;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

function toRecord(r: Row): ApplicationRecord {
  return {
    merchantId: r.merchant_id,
    storeId: r.store_id,
    applicantId: r.applicant_id,
    state: r.state,
    restaurantName: r.restaurant_name,
    legalName: r.legal_name,
    contactName: r.contact_name,
    phone: r.phone,
    cuisine: r.cuisine,
    address: {
      line1: r.address_line1,
      line2: r.address_line2,
      city: r.city,
      state: r.region,
      postalCode: r.postal_code,
    },
    timeZone: r.timezone,
    feeCents: r.fee_cents,
    checkoutSessionId: r.checkout_session_id,
    paymentIntentId: r.payment_intent_id,
    paidAt: iso(r.paid_at),
    decidedAt: iso(r.decided_at),
    declineReason: r.decline_reason,
    refundStatus: r.refund_status,
    refundId: r.refund_id,
    createdAt: r.created_at.toISOString(),
  };
}

/** What a client may see of a record. */
export function publicView(record: ApplicationRecord): Application {
  const {
    applicantId: _a,
    checkoutSessionId: _c,
    paymentIntentId: _p,
    refundId: _r,
    ...view
  } = record;
  return view;
}

export class PgApplicationStore implements ApplicationStore {
  constructor(private readonly db: Database) {}

  private async one(q: Queryable, where: string, params: unknown[]) {
    const { rows } = await q.query<Row>(
      `select ${COLUMNS} ${FROM} where ${where} order by a.created_at desc limit 1`,
      params,
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }

  forApplicant(userId: string) {
    return this.one(this.db, 'a.applicant_id = $1', [userId]);
  }

  byMerchant(merchantId: string) {
    return this.one(this.db, 'a.merchant_id = $1', [merchantId]);
  }

  async list(state: ApplicationState | null, limit: number) {
    const { rows } = await this.db.query<Row>(
      `select ${COLUMNS} ${FROM}
        where ($1::text is null or a.state = $1)
        order by a.created_at desc
        limit $2`,
      [state, limit],
    );
    return rows.map(toRecord);
  }

  async create(userId: string, input: ApplicationInput) {
    try {
      return await this.db.transaction(async (tx) => {
        // One at a time per person; the unique index backs this up.
        const { rows: existing } = await tx.query(
          `select 1 from private.merchant_applications
            where applicant_id = $1
              and state in ('awaiting_payment', 'in_review', 'approved')
            for update`,
          [userId],
        );
        if (existing.length) return 'already_applied' as const;

        const { rows: m } = await tx.query<{ id: string }>(
          `insert into public.merchants (legal_name) values ($1) returning id`,
          [input.legalName],
        );
        const merchantId = m[0]!.id;
        const { rows: s } = await tx.query<{ id: string }>(
          `insert into public.stores
             (merchant_id, kind, name, timezone, address_line1, address_line2,
              city, region, postal_code)
           values ($1, 'restaurant', $2, $3, $4, $5, $6, $7, $8)
           returning id`,
          [
            merchantId,
            input.restaurantName,
            input.timeZone,
            input.addressLine1,
            input.addressLine2,
            input.city,
            input.state,
            input.postalCode,
          ],
        );
        const storeId = s[0]!.id;
        await tx.query(
          `insert into private.merchant_applications
             (merchant_id, store_id, applicant_id, contact_name, phone, cuisine)
           values ($1, $2, $3, $4, $5, $6)`,
          [
            merchantId,
            storeId,
            userId,
            input.contactName,
            input.phone,
            input.cuisine,
          ],
        );
        return (await this.one(tx, 'a.merchant_id = $1', [merchantId]))!;
      });
    } catch (error) {
      // A second request racing the first lands on the unique index.
      if (sqlStateOf(error) === '23505') return 'already_applied';
      throw error;
    }
  }

  async setCheckout(
    merchantId: string,
    checkoutSessionId: string,
    feeCents: number,
  ) {
    const { rowCount } = await this.db.query(
      `update private.merchant_applications
          set checkout_session_id = $2, fee_cents = $3
        where merchant_id = $1 and state = 'awaiting_payment'`,
      [merchantId, checkoutSessionId, feeCents],
    );
    return rowCount === 1;
  }

  markPaid(merchantId: string, proof: PaymentProof): Promise<MarkPaidOutcome> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{
        state: ApplicationState;
        fee_cents: number | null;
        payment_intent_id: string | null;
      }>(
        `select state, fee_cents, payment_intent_id
           from private.merchant_applications
          where merchant_id = $1
          for update`,
        [merchantId],
      );
      const row = rows[0];
      if (!row) return 'not_found';
      if (row.payment_intent_id === proof.paymentIntentId)
        return 'already_paid';
      // Only the fee this application was shown counts as its payment.
      if (
        row.payment_intent_id !== null ||
        row.fee_cents !== proof.amountCents
      ) {
        return 'unexpected';
      }
      if (row.state === 'declined') {
        // Declined while the checkout page was still open, then paid: keep
        // the payment on record as owed back.
        await tx.query(
          `update private.merchant_applications
              set paid_at = now(), checkout_session_id = $2,
                  payment_intent_id = $3, refund_status = 'pending'
            where merchant_id = $1`,
          [merchantId, proof.checkoutSessionId, proof.paymentIntentId],
        );
        return 'refund_due';
      }
      if (row.state !== 'awaiting_payment') return 'unexpected';
      await tx.query(
        `update private.merchant_applications
            set state = 'in_review', paid_at = now(),
                checkout_session_id = $2, payment_intent_id = $3
          where merchant_id = $1`,
        [merchantId, proof.checkoutSessionId, proof.paymentIntentId],
      );
      return 'paid';
    });
  }

  approve(merchantId: string, adminId: string): Promise<DecisionOutcome> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{
        state: ApplicationState;
        store_id: string;
        applicant_id: string;
      }>(
        `select state, store_id, applicant_id from private.merchant_applications
          where merchant_id = $1 for update`,
        [merchantId],
      );
      const row = rows[0];
      if (!row) return 'not_found';
      if (row.state !== 'in_review') return 'invalid_state';
      await tx.query(
        `update private.merchant_applications
            set state = 'approved', decided_at = now(), decided_by = $2
          where merchant_id = $1`,
        [merchantId, adminId],
      );
      // The merchant is now in business; its store opens to customers only
      // once it has a location, a zone and a menu.
      await tx.query(
        `update public.merchants set status = 'active' where id = $1`,
        [merchantId],
      );
      // The role is the access: the restaurant panel opens with it.
      await tx.query(
        `insert into public.role_assignments (user_id, role, store_id)
         values ($1, 'merchant_owner', $2)
         on conflict on constraint role_assignments_unique do nothing`,
        [row.applicant_id, row.store_id],
      );
      await audit(
        tx,
        adminId,
        'application.approve',
        merchantId,
        'in_review',
        'approved',
      );
      return 'done';
    });
  }

  decline(
    merchantId: string,
    adminId: string,
    reason: string,
  ): Promise<DecisionOutcome> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query<{
        state: ApplicationState;
        paid: boolean;
      }>(
        `select state, paid_at is not null as paid
           from private.merchant_applications
          where merchant_id = $1 for update`,
        [merchantId],
      );
      const row = rows[0];
      if (!row) return 'not_found';
      if (row.state !== 'in_review' && row.state !== 'awaiting_payment') {
        return 'invalid_state';
      }
      await tx.query(
        `update private.merchant_applications
            set state = 'declined', decided_at = now(), decided_by = $2,
                decline_reason = $3,
                refund_status = case when paid_at is null then null else 'pending' end
          where merchant_id = $1`,
        [merchantId, adminId, reason],
      );
      await audit(
        tx,
        adminId,
        'application.decline',
        merchantId,
        row.state,
        'declined',
      );
      return 'done';
    });
  }

  async recordRefund(
    merchantId: string,
    refundId: string,
    status: RefundStatus,
  ) {
    // Stripe's events can arrive out of order: a settled refund never goes
    // back to pending, and a succeeded one never changes.
    await this.db.query(
      `update private.merchant_applications
          set refund_id = $2, refund_status = $3
        where merchant_id = $1 and refund_status is not null
          and (refund_id is null or refund_id = $2)
          and refund_status <> 'succeeded'
          and not (refund_status = 'failed' and $3 = 'pending')`,
      [merchantId, refundId, status],
    );
  }

  async receiveWebhook(eventId: string, type: string, payload: unknown) {
    await this.db.query(
      `insert into private.webhook_events (provider, event_id, type, payload)
       values ('stripe', $1, $2, $3)
       on conflict (provider, event_id) do nothing`,
      [eventId, type, payload],
    );
    const { rows } = await this.db.query(
      `select 1 from private.webhook_events_processed
        where provider = 'stripe' and event_id = $1`,
      [eventId],
    );
    // New, or seen before but never finished (a crash mid-way): process it.
    return rows.length === 0;
  }

  async webhookProcessed(eventId: string) {
    await this.db.query(
      `insert into private.webhook_events_processed (provider, event_id)
       values ('stripe', $1)
       on conflict do nothing`,
      [eventId],
    );
  }
}

async function audit(
  tx: Queryable,
  actorId: string,
  action: string,
  merchantId: string,
  from: string,
  to: string,
): Promise<void> {
  await tx.query(
    `insert into private.audit_log
       (actor_id, actor_role, action, target_table, target_id, before, after)
     values ($1, 'admin', $2, 'merchant_applications', $3, $4, $5)`,
    [actorId, action, merchantId, { state: from }, { state: to }],
  );
}
