import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ACCOUNT_STORE, type AccountStore } from './account.js';
import { AuthGuard, ROLE_STORE, TOKEN_VERIFIER } from './auth/auth.guard.js';
import type { RoleStore } from './auth/roles.js';
import type { TokenVerifier } from './auth/token-verifier.js';
import { ErrorFilter } from './errors.js';
import { HealthController } from './health.controller.js';
import { MeController } from './me.controller.js';
import { HomeController } from './modules/browse/home.controller.js';
import { HOME_READER, type HomeReader } from './modules/browse/home.js';
import {
  APPLICATION_STORE,
  type ApplicationStore,
} from './modules/onboarding/application-store.js';
import {
  Onboarding,
  ONBOARDING_PAYMENTS,
  type OnboardingPayments,
} from './modules/onboarding/onboarding.js';
import {
  AdminApplicationsController,
  ApplicationController,
  StripeWebhookController,
} from './modules/onboarding/onboarding.controller.js';
import {
  ADDRESS_STORE,
  AddressBook,
  type AddressStore,
} from './modules/addresses/address-book.js';
import {
  AddressesController,
  PlacesController,
} from './modules/addresses/addresses.controller.js';
import {
  PLACES_PROVIDER,
  type PlacesProvider,
} from './modules/addresses/places.js';
import { MenuController } from './modules/browse/menu.controller.js';
import { MENU_READER, type MenuReader } from './modules/browse/menu.js';
import { Checkout } from './modules/ordering/checkout.js';
import {
  CHECKOUT_STORE,
  type CheckoutStore,
} from './modules/ordering/checkout-store.js';
import {
  OrdersController,
  QuotesController,
} from './modules/ordering/orders.controller.js';
import { CARD_HOLDS, type CardHolds } from './payments/card-holds.js';

/** Menus, addresses and customer checkout. */
export interface OrderingDependencies {
  readonly menuReader: MenuReader;
  readonly addressStore: AddressStore;
  readonly places: PlacesProvider;
  readonly checkoutStore: CheckoutStore;
  /** Stripe card holds; null runs without card payments. */
  readonly cardHolds: CardHolds | null;
}

export interface AppDependencies {
  readonly tokenVerifier: TokenVerifier;
  readonly roleStore: RoleStore;
  readonly homeReader: HomeReader;
  readonly accountStore: AccountStore;
  readonly applicationStore: ApplicationStore;
  /** Stripe for the activation fee; null runs without payments. */
  readonly onboardingPayments: OnboardingPayments | null;
  /** Menus, addresses and checkout; left out by tests that don't need them. */
  readonly ordering?: OrderingDependencies;
  /** Requests per client address per window. Defaults to 120 a minute. */
  readonly rateLimit?: { readonly limit: number; readonly windowMs: number };
}

@Module({})
export class AppModule {
  static register(deps: AppDependencies): DynamicModule {
    const rateLimit = deps.rateLimit ?? { limit: 120, windowMs: 60_000 };
    const ordering = deps.ordering;
    return {
      module: AppModule,
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [
            {
              name: 'default',
              limit: rateLimit.limit,
              ttl: rateLimit.windowMs,
            },
          ],
        }),
      ],
      controllers: [
        HealthController,
        MeController,
        HomeController,
        ApplicationController,
        AdminApplicationsController,
        StripeWebhookController,
        ...(ordering
          ? [
              MenuController,
              AddressesController,
              PlacesController,
              QuotesController,
              OrdersController,
            ]
          : []),
      ],
      providers: [
        { provide: TOKEN_VERIFIER, useValue: deps.tokenVerifier },
        { provide: ROLE_STORE, useValue: deps.roleStore },
        { provide: HOME_READER, useValue: deps.homeReader },
        { provide: ACCOUNT_STORE, useValue: deps.accountStore },
        { provide: APPLICATION_STORE, useValue: deps.applicationStore },
        { provide: ONBOARDING_PAYMENTS, useValue: deps.onboardingPayments },
        Onboarding,
        ...(ordering
          ? [
              { provide: MENU_READER, useValue: ordering.menuReader },
              { provide: ADDRESS_STORE, useValue: ordering.addressStore },
              { provide: PLACES_PROVIDER, useValue: ordering.places },
              { provide: CHECKOUT_STORE, useValue: ordering.checkoutStore },
              { provide: CARD_HOLDS, useValue: ordering.cardHolds },
              AddressBook,
              Checkout,
            ]
          : []),
        { provide: APP_FILTER, useClass: ErrorFilter },
        // Order matters: rate limits apply before any token is checked.
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    };
  }
}
