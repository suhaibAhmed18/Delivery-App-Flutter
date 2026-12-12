import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { type Caller, CurrentCaller } from '../../auth/auth.guard.js';
import { ApiError } from '../../errors.js';
import type { GeoPoint } from '../browse/home.js';
import { degrees } from '../browse/home.controller.js';
import { type Address, AddressBook } from './address-book.js';
import type { Place, PlaceSuggestion } from './places.js';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The signed-in customer's saved delivery addresses. */
@Controller('v1/me/addresses')
export class AddressesController {
  constructor(@Inject(AddressBook) private readonly book: AddressBook) {}

  @Get()
  async list(
    @CurrentCaller() caller: Caller,
  ): Promise<{ addresses: Address[] }> {
    return { addresses: await this.book.list(caller.userId) };
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(
    @CurrentCaller() caller: Caller,
    @Body() body: unknown,
  ): Promise<Address> {
    return this.book.create(caller.userId, body);
  }

  @Patch(':addressId')
  update(
    @CurrentCaller() caller: Caller,
    @Param('addressId', new ParseUUIDPipe()) addressId: string,
    @Body() body: unknown,
  ): Promise<Address> {
    return this.book.update(caller.userId, addressId, body);
  }

  @Delete(':addressId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentCaller() caller: Caller,
    @Param('addressId', new ParseUUIDPipe()) addressId: string,
  ): Promise<void> {
    await this.book.remove(caller.userId, addressId);
  }
}

/** Address lookup for the address picker. Signed-in, and rate-limited. */
@Controller('v1/places')
export class PlacesController {
  constructor(@Inject(AddressBook) private readonly book: AddressBook) {}

  @Get('autocomplete')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async autocomplete(
    @Query('input') input: unknown,
    @Query('sessionToken') sessionToken: unknown,
    @Query('lat') lat: unknown,
    @Query('lng') lng: unknown,
  ): Promise<{ suggestions: PlaceSuggestion[] }> {
    const text = typeof input === 'string' ? input.trim() : '';
    const fields: string[] = [];
    // eslint-disable-next-line no-control-regex
    const hasControl = /[\u0000-\u001f\u007f]/.test(text);
    if (text.length < 3 || text.length > 200 || hasControl) {
      fields.push('input');
    }
    if (typeof sessionToken !== 'string' || !UUID.test(sessionToken)) {
      fields.push('sessionToken');
    }
    if ((lat === undefined) !== (lng === undefined)) fields.push('lat', 'lng');
    if (fields.length > 0) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, fields);
    }
    const near: GeoPoint | null =
      lat === undefined
        ? null
        : { lat: degrees(lat, 90), lng: degrees(lng, 180) };
    return {
      suggestions: await this.book.autocomplete(
        text,
        sessionToken as string,
        near,
      ),
    };
  }

  @Get(':placeId')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  place(
    @Param('placeId') placeId: string,
    @Query('sessionToken') sessionToken: unknown,
  ): Promise<Place> {
    if (
      placeId.length < 1 ||
      placeId.length > 300 ||
      typeof sessionToken !== 'string' ||
      !UUID.test(sessionToken)
    ) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST);
    }
    return this.book.place(placeId, sessionToken);
  }
}
