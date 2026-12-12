import { Controller, Get, HttpStatus, Inject, Query } from '@nestjs/common';
import { Public } from '../../auth/auth.guard.js';
import { ApiError } from '../../errors.js';
import { type Home, HOME_READER, type HomeReader } from './home.js';

// Plain decimal degrees: no exponents, spaces, or repeated parameters.
const DEGREES = /^-?\d{1,3}(\.\d{1,15})?$/;

export function degrees(value: unknown, limit: number): number {
  if (typeof value !== 'string' || !DEGREES.test(value)) {
    throw new ApiError('bad_request', HttpStatus.BAD_REQUEST);
  }
  const parsed = Number(value);
  if (Math.abs(parsed) > limit) {
    throw new ApiError('bad_request', HttpStatus.BAD_REQUEST);
  }
  return parsed;
}

@Controller('v1/home')
export class HomeController {
  constructor(@Inject(HOME_READER) private readonly reader: HomeReader) {}

  /** Service tiles and the stores that deliver to a point. Open to guests. */
  @Get()
  @Public()
  home(@Query('lat') lat: unknown, @Query('lng') lng: unknown): Promise<Home> {
    const point = { lat: degrees(lat, 90), lng: degrees(lng, 180) };
    return this.reader.home(point, new Date());
  }
}
