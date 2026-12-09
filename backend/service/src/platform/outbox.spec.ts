import { backoffSeconds } from './outbox.js';

describe('outbox backoff', () => {
  it('doubles from five seconds and stops at an hour', () => {
    expect([1, 2, 3, 4].map(backoffSeconds)).toEqual([5, 10, 20, 40]);
    expect(backoffSeconds(10)).toBe(2_560);
    expect(backoffSeconds(11)).toBe(3_600);
    expect(backoffSeconds(60)).toBe(3_600);
  });
});
