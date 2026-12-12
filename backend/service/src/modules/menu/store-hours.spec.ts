import { parseOpeningHours } from './store-hours.js';

const p = (weekday: number, opensAt: string, closesAt: string) => ({
  weekday,
  opensAt,
  closesAt,
});

describe('opening hours', () => {
  it('takes an empty week (closed every day)', () => {
    expect(parseOpeningHours([])).toEqual([]);
  });

  it('sorts by day and time', () => {
    expect(
      parseOpeningHours([
        p(2, '17:00', '22:00'),
        p(1, '11:00', '14:00'),
        p(2, '11:00', '14:00'),
      ]),
    ).toEqual([
      p(1, '11:00', '14:00'),
      p(2, '11:00', '14:00'),
      p(2, '17:00', '22:00'),
    ]);
  });

  it('takes a period that runs past midnight, and one that closes at midnight', () => {
    expect(
      parseOpeningHours([p(5, '18:00', '02:00'), p(6, '11:00', '00:00')]),
    ).toEqual([p(5, '18:00', '02:00'), p(6, '11:00', '00:00')]);
  });

  it('lets periods touch without overlapping', () => {
    expect(
      parseOpeningHours([p(1, '11:00', '14:00'), p(1, '14:00', '22:00')]),
    ).not.toBeNull();
    expect(
      parseOpeningHours([p(1, '20:00', '02:00'), p(2, '02:00', '10:00')]),
    ).not.toBeNull();
  });

  it('refuses periods that overlap on the same day', () => {
    expect(
      parseOpeningHours([p(1, '11:00', '15:00'), p(1, '14:00', '22:00')]),
    ).toBeNull();
    expect(
      parseOpeningHours([p(1, '11:00', '22:00'), p(1, '12:00', '13:00')]),
    ).toBeNull();
    expect(
      parseOpeningHours([p(1, '11:00', '14:00'), p(1, '11:00', '14:00')]),
    ).toBeNull();
  });

  it('refuses a late night that runs into the next day’s opening', () => {
    expect(
      parseOpeningHours([p(1, '20:00', '03:00'), p(2, '02:00', '10:00')]),
    ).toBeNull();
  });

  it('carries Saturday night into Sunday morning', () => {
    expect(
      parseOpeningHours([p(6, '20:00', '03:00'), p(0, '02:00', '10:00')]),
    ).toBeNull();
    expect(
      parseOpeningHours([p(6, '20:00', '02:00'), p(0, '02:00', '10:00')]),
    ).not.toBeNull();
  });

  it('refuses malformed periods', () => {
    for (const bad of [
      [p(7, '11:00', '14:00')],
      [p(-1, '11:00', '14:00')],
      [p(1.5, '11:00', '14:00')],
      [p(1, '24:00', '02:00')],
      [p(1, '9:00', '14:00')],
      [p(1, '11:00', '14:00:00')],
      [p(1, '11:00', '11:00')],
      [{ ...p(1, '11:00', '14:00'), extra: true }],
      ['monday'],
      [null],
    ]) {
      expect(parseOpeningHours(bad)).toBeNull();
    }
    expect(parseOpeningHours('11:00-14:00')).toBeNull();
    expect(parseOpeningHours(null)).toBeNull();
  });

  it('takes at most 21 periods', () => {
    const three = (d: number) => [
      p(d, '07:00', '10:00'),
      p(d, '11:00', '14:00'),
      p(d, '17:00', '22:00'),
    ];
    const week = [0, 1, 2, 3, 4, 5, 6].flatMap(three);
    expect(parseOpeningHours(week)).toHaveLength(21);
    expect(parseOpeningHours([...week, p(1, '23:00', '23:30')])).toBeNull();
  });
});
