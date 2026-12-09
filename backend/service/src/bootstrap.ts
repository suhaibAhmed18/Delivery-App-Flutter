import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

/** HTTP hardening shared by the running service and its tests. */
export function configureApp(
  app: NestExpressApplication,
  options: { readonly trustProxyHops: number },
): void {
  // The real client address, for rate limits, from this many proxies only.
  app.set('trust proxy', options.trustProxyHops);
  app.disable('x-powered-by');
  app.use(helmet());
  // The apps send small JSON bodies. Anything bigger is refused early.
  app.useBodyParser('json', { limit: '16kb' });
  app.useBodyParser('urlencoded', { limit: '16kb', extended: false });
  app.enableShutdownHooks();
}
