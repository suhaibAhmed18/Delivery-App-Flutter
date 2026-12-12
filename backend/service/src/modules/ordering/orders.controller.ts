import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type Caller,
  CurrentCaller,
  RequireRoles,
} from '../../auth/auth.guard.js';
import { Checkout } from './checkout.js';
import type { OrderDetail, OrderPage, Quote } from './checkout-store.js';

/** A customer pricing a cart. */
@Controller('v1/quotes')
@RequireRoles('customer')
export class QuotesController {
  constructor(@Inject(Checkout) private readonly checkout: Checkout) {}

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  quote(
    @CurrentCaller() caller: Caller,
    @Body() body: unknown,
  ): Promise<Quote> {
    return this.checkout.quote(caller.userId, body);
  }
}

/** A customer's orders: create, pay, follow and cancel. */
@Controller('v1/orders')
@RequireRoles('customer')
export class OrdersController {
  constructor(@Inject(Checkout) private readonly checkout: Checkout) {}

  @Get()
  list(
    @CurrentCaller() caller: Caller,
    @Query('cursor') cursor: unknown,
    @Query('limit') limit: unknown,
  ): Promise<OrderPage> {
    return this.checkout.orders(caller.userId, cursor, limit);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(
    @CurrentCaller() caller: Caller,
    @Headers('idempotency-key') key: unknown,
    @Body() body: unknown,
  ): Promise<{ order: OrderDetail; paymentClientSecret: string }> {
    return this.checkout.createOrder(caller.userId, key, body);
  }

  @Get(':orderId')
  order(
    @CurrentCaller() caller: Caller,
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
  ): Promise<OrderDetail> {
    return this.checkout.order(caller.userId, orderId);
  }

  @Post(':orderId/payment-confirmed')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  confirm(
    @CurrentCaller() caller: Caller,
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
  ): Promise<OrderDetail> {
    return this.checkout.confirmPayment(caller.userId, orderId);
  }

  @Post(':orderId/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentCaller() caller: Caller,
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Body() body: unknown,
  ): Promise<OrderDetail> {
    return this.checkout.cancel(caller.userId, orderId, body);
  }
}
