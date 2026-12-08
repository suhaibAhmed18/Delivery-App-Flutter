/**
 * Compliance rules are data, not code: each jurisdiction has versioned rule
 * sets with effective dates. A rule set is never edited, only superseded by
 * a higher version. When several jurisdictions apply to one order (city,
 * county, state), the strictest value wins, field by field.
 *
 * Domains are added as the features that need them are built.
 */

export interface RuleParams {
  /** Minimum courier pay per engaged hour, before tips. Stricter = higher. */
  courier_pay_floor: { minimumHourlyCents: number };
  /** Caps on restaurant commission plans, in basis points. Stricter = lower. */
  commission_cap: {
    maxDeliveryBps: number;
    maxBasicBps: number;
    maxTransactionBps: number;
  };
  /** The lowest tip option the checkout must offer, in percent. Stricter = higher. */
  tip_minimum_option: { minimumPercent: number };
}

export type RuleDomain = keyof RuleParams;

type Strictest = 'max' | 'min';

const STRICTEST: {
  readonly [D in RuleDomain]: {
    readonly [K in keyof RuleParams[D]]: Strictest;
  };
} = {
  courier_pay_floor: { minimumHourlyCents: 'max' },
  commission_cap: {
    maxDeliveryBps: 'min',
    maxBasicBps: 'min',
    maxTransactionBps: 'min',
  },
  tip_minimum_option: { minimumPercent: 'max' },
};

export interface RuleSet<D extends RuleDomain = RuleDomain> {
  readonly id: string;
  readonly jurisdictionId: string;
  readonly domain: D;
  readonly version: number;
  /** Publishing needs a second approver; drafts never apply. */
  readonly status: 'draft' | 'published';
  readonly effectiveFrom: Date;
  /** Exclusive. Null means open-ended. */
  readonly effectiveTo: Date | null;
  readonly params: RuleParams[D];
}

export interface RuleSource {
  readonly id: string;
  readonly jurisdictionId: string;
  readonly version: number;
}

export interface ResolvedRule<D extends RuleDomain> {
  /** Null when no jurisdiction has a rule for this domain. */
  readonly value: RuleParams[D] | null;
  /** The rule sets used, to stamp on the quote, order, offer or pay calculation. */
  readonly sources: readonly RuleSource[];
}

function inForce(set: RuleSet, at: Date): boolean {
  const t = at.getTime();
  return (
    set.status === 'published' &&
    set.effectiveFrom.getTime() <= t &&
    (set.effectiveTo === null || t < set.effectiveTo.getTime())
  );
}

/** The highest published version in force at `at`, per jurisdiction. */
function currentPerJurisdiction<D extends RuleDomain>(
  domain: D,
  jurisdictionIds: readonly string[],
  ruleSets: readonly RuleSet[],
  at: Date,
): RuleSet<D>[] {
  const wanted = new Set(jurisdictionIds);
  const best = new Map<string, RuleSet<D>>();
  for (const set of ruleSets) {
    if (
      set.domain !== domain ||
      !wanted.has(set.jurisdictionId) ||
      !inForce(set, at)
    )
      continue;
    const current = best.get(set.jurisdictionId);
    if (!current || set.version > current.version)
      best.set(set.jurisdictionId, set as RuleSet<D>);
  }
  return [...best.values()].sort((a, b) =>
    a.jurisdictionId.localeCompare(b.jurisdictionId),
  );
}

export function resolveRule<D extends RuleDomain>(
  domain: D,
  jurisdictionIds: readonly string[],
  ruleSets: readonly RuleSet[],
  at: Date,
): ResolvedRule<D> {
  const sets = currentPerJurisdiction(domain, jurisdictionIds, ruleSets, at);
  if (sets.length === 0) return { value: null, sources: [] };

  const fields = STRICTEST[domain] as Record<string, Strictest>;
  const merged: Record<string, number> = {};
  for (const [field, rule] of Object.entries(fields)) {
    const values = sets.map(
      (s) => (s.params as unknown as Record<string, number>)[field],
    );
    merged[field] = rule === 'max' ? Math.max(...values) : Math.min(...values);
  }

  return {
    value: merged as unknown as RuleParams[D],
    sources: sets.map((s) => ({
      id: s.id,
      jurisdictionId: s.jurisdictionId,
      version: s.version,
    })),
  };
}
