import {
  CensusGeocoder,
  censusPlaceId,
  splitMatched,
} from './census-geocoder.js';
import { GooglePlaces, googlePlace } from './google-places.js';
import { distanceM, PlacesUnavailableError, titleCase } from './places.js';
import { parseAddressCreate, parseAddressUpdate } from './address-book.js';

const CONGRESS = {
  matchedAddress: '600 CONGRESS AVE, AUSTIN, TX, 78701',
  coordinates: { x: -97.742855438237, y: 30.268138288606 },
};

/** A fetch that answers from a list and records what was asked. */
function fakeFetch(...answers: { status: number; body: unknown }[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const answer = answers.shift();
    if (!answer) throw new TypeError('fetch failed');
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

describe('titleCase', () => {
  it('reads like an address', () => {
    expect(titleCase('600 CONGRESS AVE')).toBe('600 Congress Ave');
    expect(titleCase('1200 NW 1ST ST')).toBe('1200 NW 1st St');
    expect(titleCase('AUSTIN')).toBe('Austin');
  });
});

describe('distanceM', () => {
  it('measures a block in Austin', () => {
    const d = distanceM(
      { lat: 30.2681, lng: -97.7428 },
      { lat: 30.2691, lng: -97.7428 },
    );
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(118);
  });
});

describe('CensusGeocoder', () => {
  it('suggests matched addresses with an id that names them', async () => {
    const { fetcher, calls } = fakeFetch({
      status: 200,
      body: { result: { addressMatches: [CONGRESS, CONGRESS] } },
    });
    const suggestions = await new CensusGeocoder(fetcher).autocomplete(
      '600 congress ave austin',
    );
    expect(suggestions).toEqual([
      {
        placeId: censusPlaceId(CONGRESS.matchedAddress),
        primaryText: '600 Congress Ave',
        secondaryText: 'Austin, TX 78701',
      },
    ]);
    const url = new URL(calls[0]!.url);
    expect(url.hostname).toBe('geocoding.geo.census.gov');
    expect(url.searchParams.get('address')).toBe('600 congress ave austin');
    expect(url.searchParams.get('benchmark')).toBe('Public_AR_Current');
  });

  it('does not call out for text with no house number', async () => {
    const { fetcher, calls } = fakeFetch();
    expect(await new CensusGeocoder(fetcher).autocomplete('congress')).toEqual(
      [],
    );
    expect(calls).toHaveLength(0);
  });

  it('looks the place up again for its details', async () => {
    const { fetcher, calls } = fakeFetch({
      status: 200,
      body: { result: { addressMatches: [CONGRESS] } },
    });
    const id = censusPlaceId(CONGRESS.matchedAddress);
    expect(await new CensusGeocoder(fetcher).details(id)).toEqual({
      ok: true,
      place: {
        placeId: id,
        address: {
          line1: '600 Congress Ave',
          line2: null,
          city: 'Austin',
          region: 'TX',
          postalCode: '78701',
        },
        location: { lat: 30.268138288606, lng: -97.742855438237 },
      },
    });
    expect(new URL(calls[0]!.url).searchParams.get('address')).toBe(
      CONGRESS.matchedAddress,
    );
  });

  it('refuses ids it did not make, without calling out', async () => {
    const { fetcher, calls } = fakeFetch();
    const census = new CensusGeocoder(fetcher);
    expect(await census.details('ChIJabc')).toEqual({
      ok: false,
      reason: 'not_found',
    });
    expect(await census.details(censusPlaceId('not, an, address'))).toEqual({
      ok: false,
      reason: 'not_found',
    });
    expect(calls).toHaveLength(0);
  });

  it('reports a place that no longer matches as not found', async () => {
    const { fetcher } = fakeFetch({
      status: 200,
      body: { result: { addressMatches: [] } },
    });
    expect(
      await new CensusGeocoder(fetcher).details(
        censusPlaceId(CONGRESS.matchedAddress),
      ),
    ).toEqual({ ok: false, reason: 'not_found' });
  });

  it('turns outages into PlacesUnavailableError', async () => {
    await expect(
      new CensusGeocoder(fakeFetch().fetcher).autocomplete('600 congress ave'),
    ).rejects.toBeInstanceOf(PlacesUnavailableError);
    await expect(
      new CensusGeocoder(
        fakeFetch({ status: 500, body: null }).fetcher,
      ).autocomplete('600 congress ave'),
    ).rejects.toBeInstanceOf(PlacesUnavailableError);
  });

  it('splits only well-formed matches', () => {
    expect(splitMatched('600 CONGRESS AVE, AUSTIN, TX, 78701')).toEqual({
      street: '600 CONGRESS AVE',
      city: 'AUSTIN',
      region: 'TX',
      postalCode: '78701',
    });
    expect(splitMatched('CONGRESS AVE, AUSTIN, TX, 78701')).toBeNull();
    expect(splitMatched('600 CONGRESS AVE, AUSTIN, TEXAS, 78701')).toBeNull();
  });
});

describe('GooglePlaces', () => {
  const details = {
    id: 'ChIJ123',
    location: { latitude: 30.2681, longitude: -97.7428 },
    addressComponents: [
      { longText: '600', shortText: '600', types: ['street_number'] },
      {
        longText: 'Congress Avenue',
        shortText: 'Congress Ave',
        types: ['route'],
      },
      {
        longText: 'Austin',
        shortText: 'Austin',
        types: ['locality', 'political'],
      },
      {
        longText: 'Texas',
        shortText: 'TX',
        types: ['administrative_area_level_1', 'political'],
      },
      { longText: 'United States', shortText: 'US', types: ['country'] },
      { longText: '78701', shortText: '78701', types: ['postal_code'] },
    ],
  };

  it('asks for US addresses with the session token and key header', async () => {
    const { fetcher, calls } = fakeFetch({
      status: 200,
      body: {
        suggestions: [
          {
            placePrediction: {
              placeId: 'ChIJ123',
              structuredFormat: {
                mainText: { text: '600 Congress Ave' },
                secondaryText: { text: 'Austin, TX, USA' },
              },
            },
          },
        ],
      },
    });
    const places = new GooglePlaces('AIza-test', fetcher);
    expect(
      await places.autocomplete('600 cong', 'token-1', {
        lat: 30.2,
        lng: -97.7,
      }),
    ).toEqual([
      {
        placeId: 'ChIJ123',
        primaryText: '600 Congress Ave',
        secondaryText: 'Austin, TX, USA',
      },
    ]);
    const { url, init } = calls[0]!;
    expect(url).toBe('https://places.googleapis.com/v1/places:autocomplete');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'AIza-test',
    );
    const sent = JSON.parse(init.body as string);
    expect(sent).toMatchObject({
      input: '600 cong',
      sessionToken: 'token-1',
      includedRegionCodes: ['us'],
      locationBias: {
        circle: { center: { latitude: 30.2, longitude: -97.7 } },
      },
    });
  });

  it('reads a US street address from place details', async () => {
    const { fetcher, calls } = fakeFetch({ status: 200, body: details });
    const lookup = await new GooglePlaces('k', fetcher).details('ChIJ123', 't');
    expect(lookup).toEqual({
      ok: true,
      place: {
        placeId: 'ChIJ123',
        address: {
          line1: '600 Congress Ave',
          line2: null,
          city: 'Austin',
          region: 'TX',
          postalCode: '78701',
        },
        location: { lat: 30.2681, lng: -97.7428 },
      },
    });
    expect(calls[0]!.url).toBe(
      'https://places.googleapis.com/v1/places/ChIJ123?sessionToken=t',
    );
  });

  it('refuses a city, a foreign address and an unknown id', async () => {
    const city = {
      ...details,
      addressComponents: details.addressComponents.filter(
        (c) => !c.types.includes('street_number'),
      ),
    };
    expect(googlePlace('x', city)).toEqual({
      ok: false,
      reason: 'not_street_address',
    });
    const abroad = {
      ...details,
      addressComponents: details.addressComponents.map((c) =>
        c.types.includes('country') ? { ...c, shortText: 'MX' } : c,
      ),
    };
    expect(googlePlace('x', abroad).ok).toBe(false);
    const { fetcher } = fakeFetch({ status: 404, body: {} });
    expect(
      await new GooglePlaces('k', fetcher).details('ChIJnope', null),
    ).toEqual({ ok: false, reason: 'not_found' });
    expect(
      await new GooglePlaces('k', fetcher).details('../etc', null),
    ).toEqual({ ok: false, reason: 'not_found' });
  });
});

describe('address bodies', () => {
  it('takes a place, a pin and courier details', () => {
    expect(
      parseAddressCreate({
        placeId: 'census:abc',
        pin: { lat: 30.27, lng: -97.74 },
        line2: ' Apt 4B ',
        label: 'Home',
        instructions: 'Gate 1234\nRing twice',
        dropoff: 'leave_at_door',
      }),
    ).toEqual({
      ok: true,
      value: {
        placeId: 'census:abc',
        pin: { lat: 30.27, lng: -97.74 },
        details: {
          line2: 'Apt 4B',
          label: 'Home',
          instructions: 'Gate 1234\nRing twice',
          dropoff: 'leave_at_door',
        },
      },
    });
  });

  it('defaults the details and names wrong fields', () => {
    expect(parseAddressCreate({ placeId: 'p' })).toEqual({
      ok: true,
      value: {
        placeId: 'p',
        pin: null,
        details: {
          line2: null,
          label: null,
          instructions: null,
          dropoff: 'hand_to_me',
        },
      },
    });
    expect(
      parseAddressCreate({
        placeId: '',
        pin: { lat: 91, lng: 0 },
        dropoff: 'porch',
        label: 'x'.repeat(41),
        street: '1 Main St',
      }),
    ).toEqual({
      ok: false,
      fields: ['street', 'placeId', 'pin', 'label', 'dropoff'],
    });
  });

  it('takes a change of details only', () => {
    expect(parseAddressUpdate({ instructions: null })).toEqual({
      ok: true,
      value: { instructions: null },
    });
    expect(parseAddressUpdate({})).toEqual({ ok: false, fields: [] });
    expect(parseAddressUpdate({ placeId: 'p' })).toEqual({
      ok: false,
      fields: ['placeId'],
    });
  });
});
