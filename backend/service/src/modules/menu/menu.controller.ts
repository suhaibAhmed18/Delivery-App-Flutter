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
  Put,
} from '@nestjs/common';
import {
  type Caller,
  CurrentCaller,
  RequireRoles,
} from '../../auth/auth.guard.js';
import { ApiError } from '../../errors.js';
import {
  idList,
  isUuid,
  LIMITS,
  type Parsed,
  parseCategory,
  parseGroup,
  parseItemChange,
  parseNewItem,
  parseStoreChange,
} from './menu-input.js';
import {
  type Actor,
  type CatalogCategory,
  type CatalogItem,
  MENU_STORE,
  type MenuStore,
  type ModifierGroup,
  type Refusal,
} from './menu-store.js';
import { parseOpeningHours } from './store-hours.js';

export const PHOTO_BASE_URL = Symbol('PhotoBaseUrl');

const uuid = new ParseUUIDPipe();

/**
 * The caller's role at this store: owner beats staff. Roles come from the
 * database on every request, so a revoked role stops working at once.
 * Anyone without a role here is refused, whatever they hold elsewhere.
 */
function actorAt(caller: Caller, storeId: string, allowStaff: boolean): Actor {
  const holds = (role: Actor['role']) =>
    caller.roles.some((g) => g.role === role && g.storeId === storeId);
  if (holds('merchant_owner')) {
    return { userId: caller.userId, role: 'merchant_owner' };
  }
  if (allowStaff && holds('merchant_staff')) {
    return { userId: caller.userId, role: 'merchant_staff' };
  }
  throw new ApiError('forbidden', HttpStatus.FORBIDDEN);
}

const owner = (caller: Caller, storeId: string) =>
  actorAt(caller, storeId, false);
const staff = (caller: Caller, storeId: string) =>
  actorAt(caller, storeId, true);

function valid<T>(parsed: Parsed<T>): T {
  if (!parsed.ok) {
    throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, parsed.fields);
  }
  return parsed.value;
}

/** Turns a store's refusal into the contract's answer. */
function answer<T>(result: T | Refusal): T {
  switch (result) {
    case 'not_found':
      throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    case 'limit':
    case 'mismatch':
      throw new ApiError('not_allowed', HttpStatus.CONFLICT);
    case 'bad_category':
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['categoryId']);
    case 'bad_groups':
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, [
        'modifierGroupIds',
      ]);
    case 'bad_options':
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['options']);
    default:
      return result as T;
  }
}

function found(done: boolean): void {
  if (!done) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
}

/** The keys of a body, or null if it is not a JSON object. */
function keysOf(body: unknown): string[] | null {
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? Object.keys(body)
    : null;
}

/**
 * The restaurant panel: a store's own owners edit its menu, hours, prep
 * time and photos; its staff see the menu, mark items sold out and pause
 * new orders. Everything is scoped to the store in the path.
 */
@Controller('v1/stores/:storeId')
@RequireRoles('merchant_owner', 'merchant_staff')
export class MenuController {
  constructor(
    @Inject(MENU_STORE) private readonly menu: MenuStore,
    @Inject(PHOTO_BASE_URL) private readonly photoBase: string,
  ) {}

  @Get()
  async store(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
  ) {
    staff(caller, storeId);
    const store = await this.menu.store(storeId);
    if (!store) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    return store;
  }

  @Patch()
  async updateStore(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Body() body: unknown,
  ) {
    const actor = staff(caller, storeId);
    const change = valid(parseStoreChange(body, storeId, this.photoBase));
    // Staff pause and resume; only owners change the rest.
    if (
      actor.role === 'merchant_staff' &&
      (change.prepMinutes !== undefined || change.imageUrl !== undefined)
    ) {
      throw new ApiError('forbidden', HttpStatus.FORBIDDEN);
    }
    return answer(await this.menu.updateStore(storeId, change, actor));
  }

  @Put('hours')
  async setHours(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Body() body: unknown,
  ) {
    const actor = owner(caller, storeId);
    const keys = keysOf(body);
    const hours =
      keys?.length === 1 && keys[0] === 'hours'
        ? parseOpeningHours((body as { hours: unknown }).hours)
        : null;
    if (!hours) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, ['hours']);
    }
    return answer(await this.menu.setHours(storeId, hours, actor));
  }

  @Get('catalog')
  async catalog(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
  ) {
    staff(caller, storeId);
    const catalog = await this.menu.catalog(storeId);
    if (!catalog) throw new ApiError('not_found', HttpStatus.NOT_FOUND);
    return catalog;
  }

  // Categories ---------------------------------------------------------------

  @Post('categories')
  async createCategory(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Body() body: unknown,
  ): Promise<CatalogCategory> {
    const actor = owner(caller, storeId);
    const { name } = valid(parseCategory(body));
    return answer(await this.menu.createCategory(storeId, name, actor));
  }

  @Put('categories/order')
  async reorderCategories(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Body() body: unknown,
  ): Promise<{ categories: CatalogCategory[] }> {
    const actor = owner(caller, storeId);
    const keys = keysOf(body);
    const ids =
      keys?.length === 1 && keys[0] === 'categoryIds'
        ? idList(
            (body as { categoryIds: unknown }).categoryIds,
            LIMITS.categories,
          )
        : null;
    if (!ids) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, [
        'categoryIds',
      ]);
    }
    return {
      categories: answer(
        await this.menu.reorderCategories(storeId, ids, actor),
      ),
    };
  }

  @Patch('categories/:categoryId')
  async renameCategory(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Param('categoryId', uuid) categoryId: string,
    @Body() body: unknown,
  ): Promise<CatalogCategory> {
    const actor = owner(caller, storeId);
    const { name } = valid(parseCategory(body));
    return answer(
      await this.menu.renameCategory(storeId, categoryId, name, actor),
    );
  }

  @Delete('categories/:categoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCategory(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Param('categoryId', uuid) categoryId: string,
  ): Promise<void> {
    const actor = owner(caller, storeId);
    found(await this.menu.deleteCategory(storeId, categoryId, actor));
  }

  // Items --------------------------------------------------------------------

  @Post('items')
  async createItem(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Body() body: unknown,
  ): Promise<CatalogItem> {
    const actor = owner(caller, storeId);
    const input = valid(parseNewItem(body, storeId, this.photoBase));
    return answer(await this.menu.createItem(storeId, input, actor));
  }

  @Put('items/order')
  async reorderItems(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Body() body: unknown,
  ): Promise<{ items: CatalogItem[] }> {
    const actor = owner(caller, storeId);
    const keys = keysOf(body);
    const b = (body ?? {}) as { categoryId?: unknown; itemIds?: unknown };
    const wrong: string[] = [];
    if (
      !keys ||
      keys.some((k) => k !== 'categoryId' && k !== 'itemIds') ||
      !(b.categoryId === null || isUuid(b.categoryId))
    ) {
      wrong.push('categoryId');
    }
    const ids = idList(b.itemIds, LIMITS.items);
    if (!ids) wrong.push('itemIds');
    if (wrong.length) {
      throw new ApiError('bad_request', HttpStatus.BAD_REQUEST, wrong);
    }
    return {
      items: answer(
        await this.menu.reorderItems(
          storeId,
          b.categoryId as string | null,
          ids!,
          actor,
        ),
      ),
    };
  }

  @Patch('items/:itemId')
  async updateItem(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Param('itemId', uuid) itemId: string,
    @Body() body: unknown,
  ): Promise<CatalogItem> {
    const actor = staff(caller, storeId);
    const change = valid(parseItemChange(body, storeId, this.photoBase));
    // Staff mark items sold out or back; only owners edit them.
    if (
      actor.role === 'merchant_staff' &&
      Object.keys(change).some((k) => k !== 'isAvailable')
    ) {
      throw new ApiError('forbidden', HttpStatus.FORBIDDEN);
    }
    return answer(await this.menu.updateItem(storeId, itemId, change, actor));
  }

  @Delete('items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteItem(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Param('itemId', uuid) itemId: string,
  ): Promise<void> {
    const actor = owner(caller, storeId);
    found(await this.menu.deleteItem(storeId, itemId, actor));
  }

  // Option groups ------------------------------------------------------------

  @Post('modifier-groups')
  async createGroup(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Body() body: unknown,
  ): Promise<ModifierGroup> {
    const actor = owner(caller, storeId);
    const input = valid(parseGroup(body));
    return answer(await this.menu.createGroup(storeId, input, actor));
  }

  @Put('modifier-groups/:groupId')
  async replaceGroup(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Param('groupId', uuid) groupId: string,
    @Body() body: unknown,
  ): Promise<ModifierGroup> {
    const actor = owner(caller, storeId);
    const input = valid(parseGroup(body));
    return answer(await this.menu.replaceGroup(storeId, groupId, input, actor));
  }

  @Delete('modifier-groups/:groupId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteGroup(
    @CurrentCaller() caller: Caller,
    @Param('storeId', uuid) storeId: string,
    @Param('groupId', uuid) groupId: string,
  ): Promise<void> {
    const actor = owner(caller, storeId);
    found(await this.menu.deleteGroup(storeId, groupId, actor));
  }
}
