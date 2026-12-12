import { VALID_APPLICATION } from '../../../test/onboarding-fakes.js';
import { declineReason, parseApplication, usPhone } from './application.js';

describe('usPhone', () => {
  it.each([
    ['(512) 555-0142', '+15125550142'],
    ['512-555-0142', '+15125550142'],
    ['512.555.0142', '+15125550142'],
    ['+1 512 555 0142', '+15125550142'],
    ['15125550142', '+15125550142'],
  ])('reads %s', (input, e164) => {
    expect(usPhone(input)).toBe(e164);
  });

  it.each([
    ['too short', '555-0142'],
    ['an area code starting with 1', '(112) 555-0142'],
    ['an exchange starting with 0', '(512) 055-0142'],
    ['another country', '+44 20 7946 0958'],
    ['letters', '512-555-CALL'],
    ['a number that is not a string', 5125550142],
  ])('refuses %s', (_, input) => {
    expect(usPhone(input)).toBeNull();
  });
});

describe('parseApplication', () => {
  it('cleans a valid application', () => {
    const parsed = parseApplication({
      ...VALID_APPLICATION,
      restaurantName: '  Osteria   Lucia ',
    });
    expect(parsed).toEqual({
      ok: true,
      input: {
        ...VALID_APPLICATION,
        restaurantName: 'Osteria Lucia',
        phone: '+15125550142',
      },
    });
  });

  it('takes a blank second address line as none', () => {
    const parsed = parseApplication({
      ...VALID_APPLICATION,
      addressLine2: ' ',
    });
    expect(parsed.ok && parsed.input.addressLine2).toBeNull();
    const omitted = parseApplication({
      ...VALID_APPLICATION,
      addressLine2: undefined,
    });
    expect(omitted.ok && omitted.input.addressLine2).toBeNull();
  });

  it('names every wrong field', () => {
    expect(
      parseApplication({
        ...VALID_APPLICATION,
        restaurantName: '',
        phone: '123',
        cuisine: 'Martian',
        state: 'XX',
        postalCode: '7870',
        timeZone: 'Europe/London',
      }),
    ).toEqual({
      ok: false,
      fields: [
        'restaurantName',
        'phone',
        'cuisine',
        'state',
        'postalCode',
        'timeZone',
      ],
    });
  });

  it.each([
    ['markup', '<script>alert(1)</script>'],
    ['a template', '{{7*7}}'],
    ['a control character', 'Lucia\u0000'],
    ['an over-long name', 'x'.repeat(81)],
  ])('refuses a restaurant name with %s', (_, restaurantName) => {
    const parsed = parseApplication({ ...VALID_APPLICATION, restaurantName });
    expect(parsed).toEqual({ ok: false, fields: ['restaurantName'] });
  });

  it('keeps names in other scripts and with accents', () => {
    const parsed = parseApplication({
      ...VALID_APPLICATION,
      restaurantName: 'Café Ñandú & Lucia’s “Famous” Grill – Downtown',
      contactName: 'José Muñoz-García',
    });
    expect(parsed.ok).toBe(true);
  });

  it('refuses something that is not an object', () => {
    expect(parseApplication(null)).toMatchObject({ ok: false });
    expect(parseApplication('apply')).toMatchObject({ ok: false });
  });

  it('ignores fields it does not know', () => {
    const parsed = parseApplication({
      ...VALID_APPLICATION,
      state: 'TX',
      feeCents: 1,
      status: 'approved',
    });
    expect(parsed.ok && Object.keys(parsed.input)).not.toContain('feeCents');
  });
});

describe('declineReason', () => {
  it('keeps plain text, trimmed', () => {
    expect(declineReason('  Outside our delivery area.  ')).toBe(
      'Outside our delivery area.',
    );
  });

  it.each([
    ['too short', 'no'],
    ['too long', 'x'.repeat(501)],
    ['markup', 'See <a href="x">here</a>'],
    ['a control character', 'Closed\u0007 for now.'],
    ['not text', 42],
  ])('refuses %s', (_, value) => {
    expect(declineReason(value)).toBeNull();
  });
});
