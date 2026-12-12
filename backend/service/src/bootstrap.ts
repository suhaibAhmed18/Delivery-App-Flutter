import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';

/** Stripe signs the exact bytes it sends, so this path is read raw. */
export const STRIPE_WEBHOOK_PATH = '/v1/webhooks/stripe';
/** Stripe events run to a few kilobytes; this leaves room and no more. */
const WEBHOOK_BODY_LIMIT = 256 * 1024;

/** HTTP hardening shared by the running service and its tests. */
export function configureApp(
  app: NestExpressApplication,
  options: { readonly trustProxyHops: number },
): void {
  // The real client address, for rate limits, from this many proxies only.
  app.set('trust proxy', options.trustProxyHops);
  app.disable('x-powered-by');
  app.use(helmet());
  // Before the JSON parser, which then skips the already-read body.
  app.use(STRIPE_WEBHOOK_PATH, rawBody(WEBHOOK_BODY_LIMIT));
  // The apps send small JSON bodies. Anything bigger is refused early.
  app.useBodyParser('json', { limit: '16kb' });
  app.useBodyParser('urlencoded', { limit: '16kb', extended: false });
  app.enableShutdownHooks();
}

/** Reads a POST body into a Buffer on req.body, up to `limit` bytes. */
export function rawBody(limit: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        settled = true;
        res.status(413).json({ code: 'bad_request' });
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      req.body = Buffer.concat(chunks);
      next();
    });
    req.on('error', (error) => {
      if (settled) return;
      settled = true;
      next(error);
    });
  };
}
