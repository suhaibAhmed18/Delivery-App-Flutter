import { etaRange, VERTICALS, verticalTiles } from './home.js';

describe('etaRange', () => {
  it('adds the kitchen, the ride and the hand-offs, to five minutes', () => {
    // 20 kitchen + 1 ride + 5 hand-offs = 26, shown as 25 to 35.
    expect(etaRange(20, 150)).toEqual({ min: 25, max: 35 });
    // 8 km: a 27-minute ride.
    expect(etaRange(20, 8000)).toEqual({ min: 50, max: 60 });
  });

  it('never counts a ride as free', () => {
    expect(etaRange(5, 1)).toEqual({ min: 10, max: 20 });
  });
});

describe('verticalTiles', () => {
  it('lists every service, with restaurants live where we deliver', () => {
    const tiles = verticalTiles(true);
    expect(tiles.map((tile) => tile.vertical)).toEqual([...VERTICALS]);
    expect(tiles.filter((tile) => tile.status === 'live')).toEqual([
      { vertical: 'restaurants', status: 'live' },
    ]);
  });

  it('shows nothing live where no zone delivers', () => {
    expect(
      verticalTiles(false).every((tile) => tile.status === 'coming_soon'),
    ).toBe(true);
  });
});
