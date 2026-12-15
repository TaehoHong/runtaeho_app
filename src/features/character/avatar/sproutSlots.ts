import type { Item } from '~/features/avatar';
import { ITEM_TYPE_TO_CHARACTER_PART } from '~/features/avatar/models/avatarConstants';
import sheet from '../generated/sprout.generated.json';

export function resolveSproutSlots(items: readonly Item[]) {
  const slots = {
    Hair: sheet.items.Hair.indexOf('Normal_Hair9'),
    Cloth: sheet.items.Cloth.indexOf('New_Cloth_10'),
    Shoe: sheet.items.Shoe.indexOf('New_Shoe_02'),
    Pant: sheet.items.Pant.indexOf('New_Pant_02'),
  };
  for (const item of items) {
    const part = ITEM_TYPE_TO_CHARACTER_PART[item.itemType.id];
    if (part !== 'Hair' && part !== 'Cloth' && part !== 'Pant' && part !== 'Shoe') return null;
    const id = sheet.items[part].indexOf(item.name.replace(/\.png$/i, ''));
    if (id === -1) return null;
    slots[part] = id;
  }
  return slots;
}
