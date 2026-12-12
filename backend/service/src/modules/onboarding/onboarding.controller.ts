import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import {
  type Caller,
  CurrentCaller,
  Public,
  RequireRoles,
} from '../../auth/auth.guard.js';
import { ApiError } from '../../errors.js';
import type { PaymentsGateway } from '../../payments/gateway.js';
import { Checkout } from '../ordering/checkout.js';
import {
  APPLICATION_STATES,
  type ApplicationState,
  declineReason,
} from './application.js';
import type { Application } from './application-store.js';
import {
  Onboarding,
  ONBOARDING_PAYMENTS,
  type OnboardingPayments,
} from './onboarding.js';

/** A restaurant applying, paying and following its application. */
@Controller('v1/merchant/application')
export class ApplicationController {
  constructor(@Inject(Onboarding) private readonly onboarding: Onboarding) {}

  /** The caller's application, if any, and the fee to pay. */
  @Get()
  async mine(@CurrentCaller() caller: Caller): Promise<{
    application: Application | null;
    activationFeeCents: number | null;
  }> {
    return {
      application: await this.onboarding.mine(caller.userId),
      activationFeeCents: this.onboarding.activationFeeCents,
    };
  }

  @Post()
  async apply(
    @CurrentCaller() caller: Caller,
    @Body() body: unknown,
  ): Promise<{ application: Application }> {
    return { application: await this.onboarding.apply(caller.userId, body) };
  }

  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  checkout(@CurrentCaller() caller: Caller) {
    return this.onboarding.checkout(caller.userId);
  }

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  async confirm(
    @CurrentCaller() caller: Caller,
  ): Promise<{ application: Application }> {
    return { application: await this.onboarding.confirm(caller.userId) };
  }
}

/** The operations team reviewing applications. Admins only, after MFA. */
@Controller('v1/admin/applications')
@RequireRoles('admin')
export class AdminApplicationsController {
  constructor(@Inject(Onboarding) private readonly onboarding: Onboarding) {}

  @Get()
  async list(
    @Query('state') state?: string,
  ): Promise<{ applications: Application[] }> {
    if (
      state !== undefined &&
      !(APPLICATION_STATES as readonly string[]).includes(state)
    ) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST);
    }
    return {
      applications: await this.onboarding.list(
        (state as ApplicationState | undefined) ?? null,
      ),
    };
  }

  @Post(':merchantId/approve')
  @HttpCode(HttpStatus.OK)
  async approve(
    @CurrentCaller() caller: Caller,
    @Param('merchantId', new ParseUUIDPipe()) merchantId: string,
  ): Promise<{ application: Application }> {
    return {
      application: await this.onboarding.approve(merchantId, caller.userId),
    };
  }

  @Post(':merchantId/decline')
  @HttpCode(HttpStatus.OK)
  async decline(
    @CurrentCaller() caller: Caller,
    @Param('merchantId', new ParseUUIDPipe()) merchantId: string,
    @Body() body: unknown,
  ): Promise<{ application: Application }> {
    const reason = declineReason((body as { reason?: unknown } | null)?.reason);
    if (!reason) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['reason']);
    }
    return {
      application: await this.onboarding.decline(
        merchantId,
        caller.userId,
        reason,
      ),
    };
  }

  @Post(':merchantId/refund')
  @HttpCode(HttpStatus.OK)
  async refund(
    @Param('merchantId', new ParseUUIDPipe()) merchantId: string,
  ): Promise<{ application: Application }> {
    return { application: await this.onboarding.retryRefund(merchantId) };
  }
}

/** Stripe's events. Checked against the signature, so open to anyone. */
@Controller('v1/webhooks/stripe')
export class StripeWebhookController {
  constructor(
    @Inject(Onboarding) private readonly onboarding: Onboarding,
    @Inject(ONBOARDING_PAYMENTS)
    private readonly payments: OnboardingPayments | null,
    @Optional() @Inject(Checkout) private readonly checkout?: Checkout,
  ) {}

  @Post()
  @Public()
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  async receive(
    @Req() request: Request,
    @Headers('stripe-signature') signature?: string,
  ): Promise<{ received: true }> {
    const gateway: PaymentsGateway | undefined = this.payments?.gateway;
    if (!gateway) {
      // Stripe retries, so nothing is lost while payments are being set up.
      throw new ApiError('payment_unavailable', HttpStatus.SERVICE_UNAVAILABLE);
    }
    const body: unknown = request.body;
    if (
      !Buffer.isBuffer(body) ||
      typeof signature !== 'string' ||
      signature.length > 2048
    ) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST);
    }
    const event = gateway.verifyWebhook(body, signature);
    if (!event) throw new ApiError('bad_request', HttpStatus.BAD_REQUEST);
    // Order payments (PaymentIntents marked as ours) go to checkout; the
    // rest, the activation fee's Checkout events included, to onboarding.
    if (this.checkout && Checkout.owns(event)) {
      await this.checkout.handleEvent(event);
    } else {
      await this.onboarding.handleEvent(event);
    }
    return { received: true };
  }
}
