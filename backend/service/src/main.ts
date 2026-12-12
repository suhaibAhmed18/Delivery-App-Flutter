import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import pg from 'pg';
import { PgAccountStore } from './account.js';
import { AppModule } from './app.module.js';
import { PgRoleStore } from './auth/roles.js';
import { supabaseTokenVerifier } from './auth/token-verifier.js';
import { configureApp } from './bootstrap.js';
import { loadConfig } from './config.js';
import { Database } from './db/database.js';
import { PgHomeReader } from './modules/browse/pg-home-reader.js';
import { PgApplicationStore } from './modules/onboarding/application-store.js';
import { StripeGateway } from './payments/gateway.js';
import { StripeCardHolds } from './payments/card-holds.js';
import { PgMenuReader } from './modules/browse/pg-menu-reader.js';
import { PgAddressStore } from './modules/addresses/pg-address-store.js';
import { CensusGeocoder } from './modules/addresses/census-geocoder.js';
import { GooglePlaces } from './modules/addresses/google-places.js';
import { PgCheckoutStore } from './modules/ordering/pg-checkout-store.js';

async function bootstrap() {
  const config = loadConfig();
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    application_name: 'delivery-service',
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    // Client-side, so a hung connection cannot hold a request. The server-side
    // statement_timeout is set on the login role: connection poolers refuse
    // it as a connection parameter.
    query_timeout: 5_000,
  });
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.register({
      tokenVerifier: supabaseTokenVerifier(config.supabaseUrl),
      roleStore: new PgRoleStore(pool),
      homeReader: new PgHomeReader(pool),
      accountStore: new PgAccountStore(pool),
      applicationStore: new PgApplicationStore(new Database(pool)),
      onboardingPayments: config.payments && {
        gateway: new StripeGateway(
          config.payments.stripeSecretKey,
          config.payments.stripeWebhookSecret,
        ),
        activationFeeCents: config.payments.activationFeeCents,
        websiteUrl: config.payments.websiteUrl,
      },
      ordering: {
        menuReader: new PgMenuReader(pool),
        addressStore: new PgAddressStore(pool),
        places: config.googleMapsServerKey
          ? new GooglePlaces(config.googleMapsServerKey)
          : new CensusGeocoder(),
        checkoutStore: new PgCheckoutStore(new Database(pool)),
        cardHolds:
          config.payments &&
          new StripeCardHolds(config.payments.stripeSecretKey),
      },
    }),
  );
  configureApp(app, config);
  await app.listen(config.port);
}
await bootstrap();
