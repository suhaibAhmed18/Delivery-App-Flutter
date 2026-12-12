/** Roles as the service reports them (GET /v1/me). */
export type AppRole = "customer" | "courier" | "merchant_owner" | "merchant_staff" | "support" | "admin";

export interface RoleGrant {
  role: AppRole;
  /** The store a merchant role applies to; null for platform-wide roles. */
  storeId: string | null;
}

export function hasRole(roles: readonly RoleGrant[], ...wanted: AppRole[]): boolean {
  return roles.some((grant) => wanted.includes(grant.role));
}

/**
 * Where someone lands after signing in: their panel. This site is for
 * restaurants and the operations team, so everyone else lands on the
 * restaurant page, which starts an application or shows the one they have.
 */
export function homeFor(roles: readonly RoleGrant[]): string {
  if (hasRole(roles, "admin", "support")) return "/admin";
  return "/restaurant";
}
