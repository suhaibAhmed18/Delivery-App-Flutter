import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from './auth/auth.guard.js';

@Controller('health')
export class HealthController {
  /** For load balancers: open, and not counted against rate limits. */
  @Get()
  @Public()
  @SkipThrottle()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
