import type { CartItem } from './api';

type SelectableItem = Pick<CartItem, 'variantId' | 'selected' | 'isAvailable'>;
export type SelectionState = boolean | 'mixed';

export function cartSelection(items: SelectableItem[]) {
  const selected = items.some((item) => item.selected);
  const available = items.some((item) => item.isAvailable);
  const complete = available && items.every((item) => item.selected === item.isAvailable);
  const checked: SelectionState = complete ? true : selected ? 'mixed' : false;
  return { checked, disabled: !selected && !available };
}

export function toggleCartSelection(items: SelectableItem[]) {
  const select = cartSelection(items).checked !== true;
  return items.flatMap((item) => {
    const selected = select && item.isAvailable;
    return item.selected === selected ? [] : [{ id: item.variantId, selected }];
  });
}
