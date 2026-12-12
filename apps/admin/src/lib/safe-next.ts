/**
 * A path on this site to return to after signing in, or null. Only plain
 * same-site paths pass, so a crafted link cannot send someone elsewhere.
 */
export function safeNext(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 512) return null;
  // One leading slash, no scheme, no protocol-relative or backslash tricks.
  if (!/^\/(?![/\\])[A-Za-z0-9\-._~/?=&%]*$/.test(value)) return null;
  return value;
}
