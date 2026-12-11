import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import {
  ACTOR_ROLES,
  FULFILMENTS,
  ORDER_KINDS,
  ORDER_STATES,
  type TransitionError,
} from './modules/ordering/order-state-machine.js';
import { APP_ROLES } from './auth/roles.js';
import { REQUEST_ERROR_CODES } from './errors.js';
import { VERTICALS } from './modules/browse/home.js';
import {
  DELIVERY_JOB_STATES,
  DELIVERY_PROVIDERS,
  type JobTransitionError,
} from './modules/fulfilment/delivery-job-state-machine.js';

const contract = parse(
  readFileSync(
    join(import.meta.dirname, '../../contracts/openapi.yaml'),
    'utf8',
  ),
) as { components: { schemas: Record<string, { enum?: string[] }> } };

const enumOf = (name: string): string[] => {
  const values = contract.components.schemas[name]?.enum;
  if (!values) throw new Error(`No enum ${name} in the contract`);
  return values;
};

describe('API contract', () => {
  it('lists the same values as the service', () => {
    expect(enumOf('OrderKind')).toEqual([...ORDER_KINDS]);
    expect(enumOf('Fulfilment')).toEqual([...FULFILMENTS]);
    expect(enumOf('OrderState')).toEqual([...ORDER_STATES]);
    expect(enumOf('ActorRole')).toEqual([...ACTOR_ROLES]);
    expect(enumOf('DeliveryJobState')).toEqual([...DELIVERY_JOB_STATES]);
    expect(enumOf('DeliveryProvider')).toEqual([...DELIVERY_PROVIDERS]);
    expect(enumOf('AppRole')).toEqual([...APP_ROLES]);
    expect(enumOf('Vertical')).toEqual([...VERTICALS]);
  });

  it('declares every transition error code the service can return', () => {
    const codes: ReadonlyArray<TransitionError | JobTransitionError> = [
      'invalid_flow',
      'terminal_state',
      'not_allowed',
      'actor_not_permitted',
      'stale_version',
    ];
    expect(enumOf('ErrorCode')).toEqual(expect.arrayContaining([...codes]));
  });

  it('declares every request error code the service can return', () => {
    expect(enumOf('ErrorCode')).toEqual(
      expect.arrayContaining([...REQUEST_ERROR_CODES]),
    );
  });
});
