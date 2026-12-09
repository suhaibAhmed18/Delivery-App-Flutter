import { Controller, Get } from '@nestjs/common';
import { type Caller, CurrentCaller } from './auth/auth.guard.js';
import type { RoleGrant } from './auth/roles.js';

@Controller('v1/me')
export class MeController {
  /** The caller's id and current roles: what the apps use to pick a home. */
  @Get()
  me(@CurrentCaller() caller: Caller): {
    userId: string;
    roles: readonly RoleGrant[];
  } {
    return { userId: caller.userId, roles: caller.roles };
  }
}
