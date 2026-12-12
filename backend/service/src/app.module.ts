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
  MenuController,
  PHOTO_BASE_URL,
} from './modules/menu/menu.controller.js';
import { MENU_STORE, type MenuStore } from './modules/menu/menu-store.js';

export interface AppDependencies {
  readonly tokenVerifier: TokenVerifier;
  readonly roleStore: RoleStore;
  readonly homeReader: HomeReader;
  readonly accountStore: AccountStore;
  readonly applicationStore: ApplicationStore;
  /** Stripe for the activation fee; null runs without payments. */
  readonly onboardingPayments: OnboardingPayments | null;
  /**
   * The restaurant panel's menu, hours and settings, and the public URL of
   * the store-photos bucket. Without them the panel's routes are not served.
   */
  readonly menu?: { readonly store: MenuStore; readonly photoBaseUrl: string };
  /** Requests per client address per window. Defaults to 120 a minute. */
  readonly rateLimit?: { readonly limit: number; readonly windowMs: number };
}

@Module({})
export class AppModule {
  static register(deps: AppDependencies): DynamicModule {
    const rateLimit = deps.rateLimit ?? { limit: 120, windowMs: 60_000 };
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
        ...(deps.menu ? [MenuController] : []),
      ],
      providers: [
        { provide: TOKEN_VERIFIER, useValue: deps.tokenVerifier },
        { provide: ROLE_STORE, useValue: deps.roleStore },
        { provide: HOME_READER, useValue: deps.homeReader },
        { provide: ACCOUNT_STORE, useValue: deps.accountStore },
        { provide: APPLICATION_STORE, useValue: deps.applicationStore },
        { provide: ONBOARDING_PAYMENTS, useValue: deps.onboardingPayments },
        Onboarding,
        ...(deps.menu
          ? [
              { provide: MENU_STORE, useValue: deps.menu.store },
              { provide: PHOTO_BASE_URL, useValue: deps.menu.photoBaseUrl },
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
