import { randomUUID } from 'node:crypto';
import type {
  GroupInput,
  ItemChange,
  ItemInput,
  StoreChange,
} from '../src/modules/menu/menu-input.js';
import { LIMITS } from '../src/modules/menu/menu-input.js';
import {
  type Actor,
  type Catalog,
  type CatalogCategory,
  type CatalogItem,
  type MenuStore,
  type MerchantStore,
  type ModifierGroup,
  type Refusal,
  sameMembers,
} from '../src/modules/menu/menu-store.js';
import type { OpeningHours } from '../src/modules/menu/store-hours.js';

/** A draft restaurant, as onboarding leaves it. */
export function draftStore(id: string, name: string): MerchantStore {
  return {
    id,
    name,
    status: 'draft',
    timezone: 'America/Chicago',
    address: {
      line1: '100 Congress Ave',
      line2: null,
      city: 'Austin',
      region: 'TX',
      postalCode: '78701',
    },
    imageUrl: null,
    prepMinutes: 20,
    acceptingOrders: true,
    hours: [],
    located: false,
    zone: null,
  };
}

/**
 * The menu store in memory, with the same rules as the SQL one. The
 * database tests prove the SQL version keeps them.
 */
export class FakeMenuStore implements MenuStore {
  readonly stores = new Map<string, MerchantStore>();
  categories: (CatalogCategory & { storeId: string })[] = [];
  items: (CatalogItem & { storeId: string })[] = [];
  groups: (ModifierGroup & { storeId: string })[] = [];
  readonly audit: { actor: Actor; action: string }[] = [];

  private log(actor: Actor, action: string) {
    this.audit.push({ actor, action });
  }

  private strip<T extends { storeId: string }>(row: T): Omit<T, 'storeId'> {
    const { storeId: _s, ...rest } = row;
    return rest;
  }

  async store(storeId: string) {
    return this.stores.get(storeId) ?? null;
  }

  async updateStore(storeId: string, change: StoreChange, actor: Actor) {
    const store = this.stores.get(storeId);
    if (!store) return 'not_found' as const;
    const next = { ...store, ...change };
    this.stores.set(storeId, next);
    this.log(actor, 'store.update');
    return next;
  }

  async setHours(
    storeId: string,
    hours: readonly OpeningHours[],
    actor: Actor,
  ) {
    const store = this.stores.get(storeId);
    if (!store) return 'not_found' as const;
    const next = { ...store, hours: [...hours] };
    this.stores.set(storeId, next);
    this.log(actor, 'store.hours');
    return next;
  }

  async catalog(storeId: string): Promise<Catalog | null> {
    if (!this.stores.has(storeId)) return null;
    const categories = this.categories
      .filter((c) => c.storeId === storeId)
      .sort((a, b) => a.position - b.position);
    const rank = (id: string | null) =>
      id === null ? Infinity : categories.findIndex((c) => c.id === id);
    return {
      categories: categories.map((c) => this.strip(c)),
      items: this.items
        .filter((i) => i.storeId === storeId)
        .sort(
          (a, b) =>
            rank(a.categoryId) - rank(b.categoryId) || a.position - b.position,
        )
        .map((i) => this.strip(i)),
      modifierGroups: this.groups
        .filter((g) => g.storeId === storeId)
        .map((g) => this.strip(g)),
    };
  }

  async createCategory(storeId: string, name: string, actor: Actor) {
    if (!this.stores.has(storeId)) return 'not_found' as const;
    const mine = this.categories.filter((c) => c.storeId === storeId);
    if (mine.length >= LIMITS.categories) return 'limit' as const;
    const category = { id: randomUUID(), storeId, name, position: mine.length };
    this.categories.push(category);
    this.log(actor, 'menu.category.create');
    return this.strip(category);
  }

  async renameCategory(
    storeId: string,
    categoryId: string,
    name: string,
    actor: Actor,
  ) {
    const index = this.categories.findIndex(
      (c) => c.storeId === storeId && c.id === categoryId,
    );
    if (index < 0) return 'not_found' as const;
    const category = { ...this.categories[index]!, name };
    this.categories[index] = category;
    this.log(actor, 'menu.category.rename');
    return this.strip(category);
  }

  async deleteCategory(storeId: string, categoryId: string, actor: Actor) {
    const before = this.categories.length;
    this.categories = this.categories.filter(
      (c) => !(c.storeId === storeId && c.id === categoryId),
    );
    if (this.categories.length === before) return false;
    this.items = this.items.map((i) =>
      i.categoryId === categoryId ? { ...i, categoryId: null } : i,
    );
    this.log(actor, 'menu.category.delete');
    return true;
  }

  async reorderCategories(
    storeId: string,
    ids: readonly string[],
    actor: Actor,
  ) {
    if (!this.stores.has(storeId)) return 'not_found' as const;
    const mine = this.categories.filter((c) => c.storeId === storeId);
    if (
      !sameMembers(
        mine.map((c) => c.id),
        ids,
      )
    )
      return 'mismatch' as const;
    this.categories = this.categories.map((c) =>
      ids.includes(c.id) ? { ...c, position: ids.indexOf(c.id) } : c,
    );
    this.log(actor, 'menu.category.reorder');
    return this.categories
      .filter((c) => c.storeId === storeId)
      .sort((a, b) => a.position - b.position)
      .map((c) => this.strip(c));
  }

  private owns(storeId: string, input: Partial<ItemInput>): Refusal | null {
    if (
      input.categoryId &&
      !this.categories.some(
        (c) => c.storeId === storeId && c.id === input.categoryId,
      )
    ) {
      return 'bad_category';
    }
    if (
      input.modifierGroupIds?.some(
        (id) => !this.groups.some((g) => g.storeId === storeId && g.id === id),
      )
    ) {
      return 'bad_groups';
    }
    return null;
  }

  async createItem(storeId: string, input: ItemInput, actor: Actor) {
    if (!this.stores.has(storeId)) return 'not_found' as const;
    if (
      this.items.filter((i) => i.storeId === storeId).length >= LIMITS.items
    ) {
      return 'limit' as const;
    }
    const refusal = this.owns(storeId, input);
    if (refusal) return refusal;
    const item = {
      ...input,
      modifierGroupIds: [...input.modifierGroupIds],
      id: randomUUID(),
      storeId,
      position: this.items.filter(
        (i) => i.storeId === storeId && i.categoryId === input.categoryId,
      ).length,
    };
    this.items.push(item);
    this.log(actor, 'menu.item.create');
    return this.strip(item);
  }

  async updateItem(
    storeId: string,
    itemId: string,
    change: ItemChange,
    actor: Actor,
  ) {
    const index = this.items.findIndex(
      (i) => i.storeId === storeId && i.id === itemId,
    );
    if (index < 0) return 'not_found' as const;
    const refusal = this.owns(storeId, change);
    if (refusal) return refusal;
    const item = { ...this.items[index]!, ...change } as CatalogItem & {
      storeId: string;
    };
    this.items[index] = item;
    this.log(actor, 'menu.item.update');
    return this.strip(item);
  }

  async deleteItem(storeId: string, itemId: string, actor: Actor) {
    const before = this.items.length;
    this.items = this.items.filter(
      (i) => !(i.storeId === storeId && i.id === itemId),
    );
    if (this.items.length === before) return false;
    this.log(actor, 'menu.item.delete');
    return true;
  }

  async reorderItems(
    storeId: string,
    categoryId: string | null,
    ids: readonly string[],
    actor: Actor,
  ) {
    if (!this.stores.has(storeId)) return 'not_found' as const;
    if (
      categoryId &&
      !this.categories.some((c) => c.storeId === storeId && c.id === categoryId)
    ) {
      return 'not_found' as const;
    }
    const mine = this.items.filter(
      (i) => i.storeId === storeId && i.categoryId === categoryId,
    );
    if (
      !sameMembers(
        mine.map((i) => i.id),
        ids,
      )
    )
      return 'mismatch' as const;
    this.items = this.items.map((i) =>
      ids.includes(i.id) ? { ...i, position: ids.indexOf(i.id) } : i,
    );
    this.log(actor, 'menu.item.reorder');
    return this.items
      .filter((i) => ids.includes(i.id))
      .sort((a, b) => a.position - b.position)
      .map((i) => this.strip(i));
  }

  private group(
    storeId: string,
    id: string,
    input: GroupInput,
  ): ModifierGroup & { storeId: string } {
    return {
      id,
      storeId,
      name: input.name,
      minChoices: input.minChoices,
      maxChoices: input.maxChoices,
      options: input.options.map((o) => ({
        id: o.id ?? randomUUID(),
        name: o.name,
        priceCents: o.priceCents,
        isAvailable: o.isAvailable,
      })),
    };
  }

  async createGroup(storeId: string, input: GroupInput, actor: Actor) {
    if (!this.stores.has(storeId)) return 'not_found' as const;
    if (input.options.some((o) => o.id)) return 'bad_options' as const;
    if (
      this.groups.filter((g) => g.storeId === storeId).length >=
      LIMITS.modifierGroups
    ) {
      return 'limit' as const;
    }
    const group = this.group(storeId, randomUUID(), input);
    this.groups.push(group);
    this.log(actor, 'menu.group.create');
    return this.strip(group);
  }

  async replaceGroup(
    storeId: string,
    groupId: string,
    input: GroupInput,
    actor: Actor,
  ) {
    const index = this.groups.findIndex(
      (g) => g.storeId === storeId && g.id === groupId,
    );
    if (index < 0) return 'not_found' as const;
    const existing = new Set(this.groups[index]!.options.map((o) => o.id));
    if (input.options.some((o) => o.id && !existing.has(o.id)))
      return 'bad_options' as const;
    const group = this.group(storeId, groupId, input);
    this.groups[index] = group;
    this.log(actor, 'menu.group.update');
    return this.strip(group);
  }

  async deleteGroup(storeId: string, groupId: string, actor: Actor) {
    const before = this.groups.length;
    this.groups = this.groups.filter(
      (g) => !(g.storeId === storeId && g.id === groupId),
    );
    if (this.groups.length === before) return false;
    this.items = this.items.map((i) => ({
      ...i,
      modifierGroupIds: i.modifierGroupIds.filter((id) => id !== groupId),
    }));
    this.log(actor, 'menu.group.delete');
    return true;
  }
}
