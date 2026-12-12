/**
 * The visitor's address as the nearest proxy saw it. x-real-ip is set by the
 * hosting platform; otherwise the last x-forwarded-for entry, the one our own
 * proxy added (earlier entries come from the client and can be forged).
 */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for");
  const last = forwarded?.split(",").at(-1)?.trim();
  return last || "unknown";
}
