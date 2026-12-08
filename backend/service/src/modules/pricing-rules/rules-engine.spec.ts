import {
  resolveRule,
  type RuleDomain,
  type RuleParams,
  type RuleSet,
} from './rules-engine.js';

// Sample values only. Real values live in published rule sets with a citation.
const d = (iso: string) => new Date(iso);

function set<D extends RuleDomain>(
  domain: D,
  jurisdictionId: string,
  version: number,
  params: RuleParams[D],
  opts: Partial<Pick<RuleSet, 'status' | 'effectiveFrom' | 'effectiveTo'>> = {},
): RuleSet<D> {
  return {
    id: `${jurisdictionId}-${domain}-v${version}`,
    jurisdictionId,
    domain,
    version,
    status: opts.status ?? 'published',
    effectiveFrom: opts.effectiveFrom ?? d('2026-01-01T00:00:00Z'),
    effectiveTo: opts.effectiveTo ?? null,
    params,
  };
}

const AT = d('2026-12-08T12:00:00Z');

describe('resolveRule', () => {
  it('returns null with no sources when no jurisdiction has a rule', () => {
    expect(resolveRule('courier_pay_floor', ['state-x'], [], AT)).toEqual({
      value: null,
      sources: [],
    });
  });

  it('takes the stricter value across jurisdictions: highest pay floor', () => {
    const rules = [
      set('courier_pay_floor', 'state-x', 1, { minimumHourlyCents: 1_500 }),
      set('courier_pay_floor', 'city-y', 1, { minimumHourlyCents: 2_000 }),
    ];
    const result = resolveRule(
      'courier_pay_floor',
      ['state-x', 'city-y'],
      rules,
      AT,
    );
    expect(result.value).toEqual({ minimumHourlyCents: 2_000 });
    expect(result.sources.map((s) => s.id)).toEqual([
      'city-y-courier_pay_floor-v1',
      'state-x-courier_pay_floor-v1',
    ]);
  });

  it('takes the lowest cap field by field', () => {
    const rules = [
      set('commission_cap', 'city-y', 1, {
        maxDeliveryBps: 1_500,
        maxBasicBps: 500,
        maxTransactionBps: 400,
      }),
      set('commission_cap', 'county-z', 1, {
        maxDeliveryBps: 2_000,
        maxBasicBps: 300,
        maxTransactionBps: 300,
      }),
    ];
    expect(
      resolveRule('commission_cap', ['city-y', 'county-z'], rules, AT).value,
    ).toEqual({
      maxDeliveryBps: 1_500,
      maxBasicBps: 300,
      maxTransactionBps: 300,
    });
  });

  it('uses the highest published version in force, ignoring drafts and future or expired versions', () => {
    const rules = [
      set(
        'tip_minimum_option',
        'city-y',
        1,
        { minimumPercent: 5 },
        { effectiveTo: d('2026-06-01T00:00:00Z') },
      ),
      set(
        'tip_minimum_option',
        'city-y',
        2,
        { minimumPercent: 10 },
        { effectiveFrom: d('2026-06-01T00:00:00Z') },
      ),
      set(
        'tip_minimum_option',
        'city-y',
        3,
        { minimumPercent: 20 },
        { status: 'draft' },
      ),
      set(
        'tip_minimum_option',
        'city-y',
        4,
        { minimumPercent: 15 },
        { effectiveFrom: d('2027-01-01T00:00:00Z') },
      ),
    ];
    const result = resolveRule('tip_minimum_option', ['city-y'], rules, AT);
    expect(result.value).toEqual({ minimumPercent: 10 });
    expect(result.sources).toEqual([
      {
        id: 'city-y-tip_minimum_option-v2',
        jurisdictionId: 'city-y',
        version: 2,
      },
    ]);
  });

  it('treats effectiveTo as exclusive and effectiveFrom as inclusive', () => {
    const boundary = d('2026-06-01T00:00:00Z');
    const rules = [
      set(
        'tip_minimum_option',
        'city-y',
        1,
        { minimumPercent: 5 },
        { effectiveTo: boundary },
      ),
      set(
        'tip_minimum_option',
        'city-y',
        2,
        { minimumPercent: 10 },
        { effectiveFrom: boundary },
      ),
    ];
    expect(
      resolveRule('tip_minimum_option', ['city-y'], rules, boundary).value,
    ).toEqual({ minimumPercent: 10 });
    expect(
      resolveRule(
        'tip_minimum_option',
        ['city-y'],
        rules,
        d('2026-05-31T23:59:59Z'),
      ).value,
    ).toEqual({ minimumPercent: 5 });
  });

  it('ignores other domains and jurisdictions that do not apply', () => {
    const rules = [
      set('courier_pay_floor', 'city-elsewhere', 1, {
        minimumHourlyCents: 9_999,
      }),
      set('tip_minimum_option', 'city-y', 1, { minimumPercent: 10 }),
    ];
    expect(resolveRule('courier_pay_floor', ['city-y'], rules, AT)).toEqual({
      value: null,
      sources: [],
    });
  });
});
