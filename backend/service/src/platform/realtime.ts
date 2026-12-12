import type { Tx } from '../db/database.js';

/** Topics clients may listen on, as the realtime policy allows them. */
export type Topic = `order:${string}` | `store:${string}` | `courier:${string}`;

/**
 * Queues a hint on a private realtime topic. It goes out only if the
 * transaction commits. Clients treat it as a cue to refetch from the
 * service, never as data, so it carries ids, states and versions only.
 */
export async function broadcast(
  tx: Tx,
  topic: Topic,
  event: string,
  payload: Readonly<Record<string, string | number>>,
): Promise<void> {
  await tx.query('select private.broadcast($1, $2, $3)', [
    topic,
    event,
    payload,
  ]);
}
