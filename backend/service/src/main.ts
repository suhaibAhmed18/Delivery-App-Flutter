import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import pg from 'pg';
import { PgAccountStore } from './account.js';
import { AppModule } from './app.module.js';
import { PgRoleStore } from './auth/roles.js';
import { supabaseTokenVerifier } from './auth/token-verifier.js';
import { configureApp } from './bootstrap.js';
import { loadConfig } from './config.js';
import { PgHomeReader } from './modules/browse/pg-home-reader.js';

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
    }),
  );
  configureApp(app, config);
  await app.listen(config.port);
}
await bootstrap();
