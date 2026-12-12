import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { Public } from '../../auth/auth.guard.js';
import { ApiError } from '../../errors.js';
import { degrees } from './home.controller.js';
import {
  type Menu,
  MENU_READER,
  type MenuReader,
  type SearchResult,
  searchText,
} from './menu.js';

/** Menus and search. Open to guests, like the home screen. */
@Controller('v1')
export class MenuController {
  constructor(@Inject(MENU_READER) private readonly reader: MenuReader) {}

  @Get('stores/:storeId/menu')
  @Public()
  async menu(
    @Param('storeId', new ParseUUIDPipe()) storeId: string,
  ): Promise<Menu> {
    const menu = await this.reader.menu(storeId, new Date());
    if (!menu) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    return menu;
  }

  @Get('search')
  @Public()
  search(
    @Query('q') q: unknown,
    @Query('lat') lat: unknown,
    @Query('lng') lng: unknown,
  ): Promise<SearchResult> {
    const text = searchText(q);
    if (!text) throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['q']);
    const point = { lat: degrees(lat, 90), lng: degrees(lng, 180) };
    return this.reader.search(text, point, new Date());
  }
}
