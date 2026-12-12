/** One opening on a weekday, in the store's own time zone. */
export interface OpeningHours {
  /** 0 is Sunday, 6 is Saturday, as Postgres extract(dow) counts. */
  readonly weekday: number;
  /** HH:MM, 24-hour. */
  readonly opensAt: string;
  /** HH:MM. Earlier than opensAt means the period runs past midnight. */
  readonly closesAt: string;
}

/** Enough for three openings a day (say breakfast, lunch and dinner). */
export const MAX_OPENINGS = 21;

const TIME = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;
const DAY = 24 * 60;
const WEEK = 7 * DAY;

function minutes(time: string): number {
  const [h, m] = time.split(':');
  return Number(h) * 60 + Number(m);
}

/** How long a period lasts, in minutes; past midnight wraps to the next day. */
function length(opensAt: string, closesAt: string): number {
  return (minutes(closesAt) - minutes(opensAt) + DAY) % DAY;
}

/**
 * Checks a week of opening hours: each period well formed and not empty,
 * and no two overlapping. A period that runs past midnight counts against
 * the next day's periods, and Saturday night runs into Sunday morning.
 * Periods that only touch (one closes at 14:00, the next opens at 14:00)
 * do not overlap. Returns them sorted by day and time, or null.
 */
export function parseOpeningHours(value: unknown): OpeningHours[] | null {
  if (!Array.isArray(value) || value.length > MAX_OPENINGS) return null;
  const periods: OpeningHours[] = [];
  for (const raw of value as unknown[]) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return null;
    }
    const keys = Object.keys(raw);
    if (keys.some((k) => !['weekday', 'opensAt', 'closesAt'].includes(k))) {
      return null;
    }
    const { weekday, opensAt, closesAt } = raw as Record<string, unknown>;
    if (
      typeof weekday !== 'number' ||
      !Number.isInteger(weekday) ||
      weekday < 0 ||
      weekday > 6 ||
      typeof opensAt !== 'string' ||
      typeof closesAt !== 'string' ||
      !TIME.test(opensAt) ||
      !TIME.test(closesAt) ||
      opensAt === closesAt
    ) {
      return null;
    }
    periods.push({ weekday, opensAt, closesAt });
  }

  const spans = periods
    .map((p) => ({
      start: p.weekday * DAY + minutes(p.opensAt),
      length: length(p.opensAt, p.closesAt),
    }))
    .sort((a, b) => a.start - b.start);
  for (let i = 0; i < spans.length; i++) {
    const current = spans[i]!;
    const next = spans[(i + 1) % spans.length]!;
    // The last period is compared with the first one a week later.
    const nextStart = i + 1 < spans.length ? next.start : next.start + WEEK;
    if (spans.length > 1 && current.start + current.length > nextStart) {
      return null;
    }
  }

  return [...periods].sort(
    (a, b) => a.weekday - b.weekday || minutes(a.opensAt) - minutes(b.opensAt),
  );
}
