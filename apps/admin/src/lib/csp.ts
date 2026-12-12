/**
 * The Content-Security-Policy for one response. Scripts run only from this
 * site and only when they carry this request's nonce ('strict-dynamic' lets
 * those load their own chunks), so injected markup cannot run script.
 * Every call to Supabase and the service happens on the server, so the page
 * itself connects only to this site. Forms post only here; the one that
 * pays the activation fee may then be redirected on to Stripe Checkout.
 */
export function contentSecurityPolicy(nonce: string, development: boolean): string {
  return [
    "default-src 'self'",
    // React needs eval only in development, for its stack traces.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    // style="" attributes cannot run script; React and Next set a few.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    // Development reloads over a websocket to this site.
    `connect-src 'self'${development ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com",
    "frame-ancestors 'none'",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/** A fresh nonce: a random UUID (122 random bits), base64. */
export function newNonce(): string {
  return btoa(crypto.randomUUID());
}
