import type pg from 'pg';

/** Roles a user can hold. Must match role_assignments in the database. */
export const APP_ROLES = [
  'customer',
  'courier',
  'merchant_owner',
  'merchant_staff',
  'support',
  'admin',
] as const;
export type AppRole = (typeof APP_ROLES)[number];

/** Roles that reach other people's data: they need a second factor (aal2). */
export const STAFF_ROLES: ReadonlySet<AppRole> = new Set(['support', 'admin']);

export interface RoleGrant {
  readonly role: AppRole;
  /** The store a merchant role applies to; null for platform-wide roles. */
  readonly storeId: string | null;
}

export interface RoleStore {
  rolesOf(userId: string): Promise<RoleGrant[]>;
}

/** Reads roles from the database on every request, so revoking one is immediate. */
export class PgRoleStore implements RoleStore {
  constructor(private readonly pool: pg.Pool) {}

  async rolesOf(userId: string): Promise<RoleGrant[]> {
    const { rows } = await this.pool.query<{
      role: string;
      store_id: string | null;
    }>(
      `select role, store_id
         from public.role_assignments
        where user_id = $1
        order by role, store_id`,
      [userId],
    );
    return rows
      .filter((r): r is { role: AppRole; store_id: string | null } =>
        (APP_ROLES as readonly string[]).includes(r.role),
      )
      .map((r) => ({ role: r.role, storeId: r.store_id }));
  }
}
