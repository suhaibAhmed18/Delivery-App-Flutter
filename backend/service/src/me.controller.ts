import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import { ACCOUNT_STORE, type AccountStore } from './account.js';
import { type Caller, CurrentCaller } from './auth/auth.guard.js';
import type { RoleGrant } from './auth/roles.js';
import { ApiError } from './errors.js';

/** How recent a sign-in must be to delete the account. */
export const REAUTH_WINDOW_SECONDS = 10 * 60;

@Controller('v1/me')
export class MeController {
  constructor(@Inject(ACCOUNT_STORE) private readonly accounts: AccountStore) {}

  /** The caller's id and current roles: what the apps use to pick a home. */
  @Get()
  me(@CurrentCaller() caller: Caller): {
    userId: string;
    roles: readonly RoleGrant[];
  } {
    return { userId: caller.userId, roles: caller.roles };
  }

  /**
   * Deletes the caller's customer account. The apps ask for the password
   * again first, so the session's sign-in is minutes old; an older one is
   * refused, which stops anyone holding an unlocked phone.
   */
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMe(@CurrentCaller() caller: Caller): Promise<void> {
    const now = Date.now() / 1000;
    const signedInAt = caller.signedInAt;
    if (
      signedInAt === null ||
      now - signedInAt > REAUTH_WINDOW_SECONDS ||
      // A sign-in from the future is a clock or token problem, not proof.
      signedInAt - now > 60
    ) {
      throw new ApiError('reauthentication_required', HttpStatus.FORBIDDEN);
    }
    const outcome = await this.accounts.deleteCustomer(caller.userId);
    switch (outcome) {
      case 'deleted':
      case 'not_found':
        // Already gone counts as done, so a retried request succeeds.
        return;
      case 'open_orders':
      case 'staff_account':
        throw new ApiError(outcome, HttpStatus.CONFLICT);
    }
  }
}
