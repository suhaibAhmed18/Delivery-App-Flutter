import {
  DELIVERY_JOB_STATES,
  JOB_ACTORS,
  JOB_TRANSITIONS,
  TERMINAL_JOB_STATES,
  transitionJob,
  type DeliveryJobState,
} from './delivery-job-state-machine.js';

describe('delivery job state machine', () => {
  it('lists each move once', () => {
    const keys = JOB_TRANSITIONS.map((m) => `${m.from}->${m.to}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('allows each listed move for permitted actors only', () => {
    for (const move of JOB_TRANSITIONS) {
      for (const actor of JOB_ACTORS) {
        const result = transitionJob(
          { state: move.from, version: 1 },
          { to: move.to, actor, expectedVersion: 1 },
        );
        expect(result).toEqual(
          move.actors.includes(actor)
            ? { ok: true, state: move.to, version: 2 }
            : { ok: false, error: 'actor_not_permitted' },
        );
      }
    }
  });

  it('rejects unlisted moves and moves out of terminal states', () => {
    for (const from of DELIVERY_JOB_STATES) {
      for (const to of DELIVERY_JOB_STATES) {
        if (JOB_TRANSITIONS.some((m) => m.from === from && m.to === to))
          continue;
        const result = transitionJob(
          { state: from, version: 0 },
          { to, actor: 'admin', expectedVersion: 0 },
        );
        expect(result).toEqual({
          ok: false,
          error: TERMINAL_JOB_STATES.has(from)
            ? 'terminal_state'
            : 'not_allowed',
        });
      }
    }
  });

  it('never cancels a job after pickup', () => {
    const after: DeliveryJobState[] = ['picked_up', 'at_dropoff'];
    expect(
      JOB_TRANSITIONS.some(
        (m) => after.includes(m.from) && m.to === 'cancelled',
      ),
    ).toBe(false);
  });

  it('refuses a stale version, so two couriers cannot both accept', () => {
    const first = transitionJob(
      { state: 'offered', version: 4 },
      { to: 'assigned', actor: 'courier', expectedVersion: 4 },
    );
    expect(first).toEqual({ ok: true, state: 'assigned', version: 5 });
    const second = transitionJob(
      { state: 'assigned', version: 5 },
      { to: 'assigned', actor: 'courier', expectedVersion: 4 },
    );
    expect(second).toEqual({ ok: false, error: 'stale_version' });
  });
});
