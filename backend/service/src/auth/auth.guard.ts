import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiError } from '../errors.js';
import {
  type AppRole,
  type RoleGrant,
  type RoleStore,
  STAFF_ROLES,
} from './roles.js';
import type { Principal, TokenVerifier } from './token-verifier.js';

export const TOKEN_VERIFIER = Symbol('TokenVerifier');
export const ROLE_STORE = Symbol('RoleStore');

const PUBLIC = 'auth:public';
const REQUIRED_ROLES = 'auth:roles';

/** Opens a route to callers without a token. Every other route needs one. */
export const Public = () => SetMetadata(PUBLIC, true);

/** Lets in only callers holding at least one of these roles. */
export const RequireRoles = (...roles: AppRole[]) =>
  SetMetadata(REQUIRED_ROLES, roles);

/** The signed-in caller and the roles they hold right now. */
export interface Caller extends Principal {
  readonly roles: readonly RoleGrant[];
}

type CallerRequest = Request & { caller?: Caller };

export const CurrentCaller = createParamDecorator(
  (_: unknown, context: ExecutionContext): Caller => {
    const caller = context.switchToHttp().getRequest<CallerRequest>().caller;
    if (!caller) throw new ApiError('unauthenticated', HttpStatus.UNAUTHORIZED);
    return caller;
  },
);

// Supabase access tokens are a few hundred bytes; anything far larger is not one.
const BEARER =
  /^Bearer ([A-Za-z0-9_-]{1,2048}\.[A-Za-z0-9_-]{1,8192}\.[A-Za-z0-9_-]{1,1024})$/;

/**
 * Runs on every route (registered globally). Deny by default: a route is
 * open only when marked @Public(). Roles come from the database on each
 * request, never from the token, so a revoked role stops working at once.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(TOKEN_VERIFIER) private readonly verifier: TokenVerifier,
    @Inject(ROLE_STORE) private readonly roleStore: RoleStore,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<CallerRequest>();
    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    const principal = token ? await this.verifier.verify(token) : null;
    if (!principal)
      throw new ApiError('unauthenticated', HttpStatus.UNAUTHORIZED);

    const granted = await this.roleStore.rolesOf(principal.userId);
    // Staff roles count only in a session that passed a second factor, so no
    // route or handler can act on them before that.
    const roles =
      principal.aal === 'aal2'
        ? granted
        : granted.filter((grant) => !STAFF_ROLES.has(grant.role));
    request.caller = { ...principal, roles };

    const required = this.reflector.getAllAndOverride<AppRole[] | undefined>(
      REQUIRED_ROLES,
      targets,
    );
    if (!required?.length) return true;

    const holds = (grants: readonly RoleGrant[]) =>
      required.some((role) => grants.some((grant) => grant.role === role));
    if (holds(roles)) return true;
    // Held, but only as a staff role still waiting for the second factor.
    if (holds(granted)) {
      throw new ApiError('mfa_required', HttpStatus.FORBIDDEN);
    }
    throw new ApiError('forbidden', HttpStatus.FORBIDDEN);
  }
}
