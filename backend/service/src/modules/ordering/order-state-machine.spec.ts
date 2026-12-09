import {
  ACTOR_ROLES,
  FULFILMENTS,
  ORDER_KINDS,
  ORDER_STATES,
  TERMINAL_ORDER_STATES,
  flowFor,
  transitionOrder,
  type Fulfilment,
  type OrderKind,
  type OrderState,
} from './order-state-machine.js';

const VALID_FLOWS: ReadonlyArray<[OrderKind, Fulfilment]> = [
  ['restaurant', 'delivery'],
  ['restaurant', 'pickup'],
  ['retail', 'delivery'],
  ['retail', 'pickup'],
  ['parcel', 'delivery'],
];

function reachableFrom(
  start: OrderState,
  kind: OrderKind,
  fulfilment: Fulfilment,
): Set<OrderState> {
  const flow = flowFor(kind, fulfilment);
  const seen = new Set<OrderState>([start]);
  const queue: OrderState[] = [start];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const move of flow.filter((m) => m.from === current)) {
      if (!seen.has(move.to)) {
        seen.add(move.to);
        queue.push(move.to);
      }
    }
  }
  return seen;
}

describe('order state machine', () => {
  describe.each(VALID_FLOWS)('%s %s', (kind, fulfilment) => {
    const flow = flowFor(kind, fulfilment);

    it('lists each move once', () => {
      const keys = flow.map((m) => `${m.from}->${m.to}`);
      expect(new Set(keys).size).toBe(keys.length);
    });

    it('allows every listed move for each permitted actor, and only for them', () => {
      for (const move of flow) {
        for (const actor of ACTOR_ROLES) {
          const result = transitionOrder(
            { kind, fulfilment, state: move.from, version: 3 },
            { to: move.to, actor, expectedVersion: 3 },
          );
          if (move.actors.includes(actor)) {
            expect(result).toEqual({ ok: true, state: move.to, version: 4 });
          } else {
            expect(result).toEqual({ ok: false, error: 'actor_not_permitted' });
          }
        }
      }
    });

    it('rejects every move that is not listed', () => {
      for (const from of ORDER_STATES) {
        if (TERMINAL_ORDER_STATES.has(from)) continue;
        for (const to of ORDER_STATES) {
          if (flow.some((m) => m.from === from && m.to === to)) continue;
          const result = transitionOrder(
            { kind, fulfilment, state: from, version: 0 },
            { to, actor: 'admin', expectedVersion: 0 },
          );
          expect(result).toEqual({ ok: false, error: 'not_allowed' });
        }
      }
    });

    it('has no moves out of a terminal state', () => {
      for (const move of flow) {
        expect(TERMINAL_ORDER_STATES.has(move.from)).toBe(false);
      }
      const result = transitionOrder(
        { kind, fulfilment, state: 'completed', version: 9 },
        { to: 'cancelled', actor: 'admin', expectedVersion: 9 },
      );
      expect(result).toEqual({ ok: false, error: 'terminal_state' });
    });

    it('reaches every state it uses from pending_payment, and can complete or end', () => {
      const used = new Set<OrderState>(flow.flatMap((m) => [m.from, m.to]));
      const reachable = reachableFrom('pending_payment', kind, fulfilment);
      for (const state of used) expect(reachable.has(state)).toBe(true);
      expect(reachable.has('completed') || reachable.has('returned')).toBe(
        true,
      );
    });

    it('lets every non-terminal state it uses reach a terminal state', () => {
      const used = new Set<OrderState>(flow.flatMap((m) => [m.from, m.to]));
      for (const state of used) {
        if (TERMINAL_ORDER_STATES.has(state)) continue;
        const reachable = reachableFrom(state, kind, fulfilment);
        expect([...reachable].some((s) => TERMINAL_ORDER_STATES.has(s))).toBe(
          true,
        );
      }
    });

    it('never cancels once goods have left the store', () => {
      for (const from of [
        'picked_up',
        'delivered',
        'undeliverable',
        'returning',
      ] as const) {
        expect(flow.some((m) => m.from === from && m.to === 'cancelled')).toBe(
          false,
        );
      }
    });

    it('only lets the system place or expire an unpaid order', () => {
      for (const move of flow.filter((m) => m.from === 'pending_payment')) {
        expect(move.actors).toEqual(['system']);
      }
    });
  });

  it('lets the system cancel an accepted restaurant order, whose charge can fail', () => {
    for (const fulfilment of FULFILMENTS) {
      const result = transitionOrder(
        { kind: 'restaurant', fulfilment, state: 'accepted', version: 3 },
        { to: 'cancelled', actor: 'system', expectedVersion: 3 },
      );
      expect(result).toEqual({ ok: true, state: 'cancelled', version: 4 });
    }
  });

  it('defines a flow for every kind and fulfilment, with parcel pick-up empty', () => {
    for (const kind of ORDER_KINDS) {
      for (const fulfilment of FULFILMENTS) {
        const expectEmpty = kind === 'parcel' && fulfilment === 'pickup';
        expect(flowFor(kind, fulfilment).length === 0).toBe(expectEmpty);
      }
    }
  });

  it('refuses a parcel pick-up order', () => {
    const result = transitionOrder(
      {
        kind: 'parcel',
        fulfilment: 'pickup',
        state: 'pending_payment',
        version: 0,
      },
      { to: 'placed', actor: 'system', expectedVersion: 0 },
    );
    expect(result).toEqual({ ok: false, error: 'invalid_flow' });
  });

  it('refuses a move made against a stale version', () => {
    const result = transitionOrder(
      {
        kind: 'restaurant',
        fulfilment: 'delivery',
        state: 'placed',
        version: 2,
      },
      { to: 'accepted', actor: 'merchant', expectedVersion: 1 },
    );
    expect(result).toEqual({ ok: false, error: 'stale_version' });
  });

  it('walks a restaurant delivery from payment to completion', () => {
    const steps: Array<[OrderState, (typeof ACTOR_ROLES)[number]]> = [
      ['placed', 'system'],
      ['accepted', 'merchant'],
      ['ready', 'merchant'],
      ['picked_up', 'courier'],
      ['delivered', 'courier'],
      ['completed', 'system'],
    ];
    let order = {
      kind: 'restaurant' as const,
      fulfilment: 'delivery' as const,
      state: 'pending_payment' as OrderState,
      version: 0,
    };
    for (const [to, actor] of steps) {
      const result = transitionOrder(order, {
        to,
        actor,
        expectedVersion: order.version,
      });
      expect(result.ok).toBe(true);
      if (result.ok)
        order = { ...order, state: result.state, version: result.version };
    }
    expect(order).toMatchObject({ state: 'completed', version: 6 });
  });

  it('sends undeliverable retail goods back to the store', () => {
    const order = {
      kind: 'retail' as const,
      fulfilment: 'delivery' as const,
      version: 0,
    };
    expect(
      transitionOrder(
        { ...order, state: 'undeliverable' },
        { to: 'returning', actor: 'courier', expectedVersion: 0 },
      ).ok,
    ).toBe(true);
    expect(
      transitionOrder(
        { ...order, state: 'returning' },
        { to: 'returned', actor: 'merchant', expectedVersion: 0 },
      ).ok,
    ).toBe(true);
    expect(
      transitionOrder(
        { ...order, state: 'undeliverable' },
        { to: 'completed', actor: 'system', expectedVersion: 0 },
      ),
    ).toEqual({ ok: false, error: 'not_allowed' });
  });
});
