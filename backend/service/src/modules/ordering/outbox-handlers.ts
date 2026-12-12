import type { ClaimedMessage, OutboxHandler } from '../../platform/outbox.js';
import type { Checkout } from './checkout.js';
import {
  PAYMENT_TIMEOUT_TOPIC,
  RELEASE_HOLD_TOPIC,
} from './pg-checkout-store.js';

function orderId(message: ClaimedMessage): string {
  const id = message.payload.orderId;
  if (typeof id !== 'string') throw new Error('Message without an orderId');
  return id;
}

/** The worker's handlers for ordering's outbox topics. */
export function orderingHandlers(
  checkout: Checkout,
): Map<string, OutboxHandler> {
  return new Map<string, OutboxHandler>([
    [
      PAYMENT_TIMEOUT_TOPIC,
      (m) => {
        const version = m.payload.version;
        if (typeof version !== 'number') {
          throw new Error('Timer without a version');
        }
        return checkout.paymentTimeout(orderId(m), version);
      },
    ],
    [RELEASE_HOLD_TOPIC, (m) => checkout.releaseHold(orderId(m))],
  ]);
}
