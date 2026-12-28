import type { Category, Product } from './api';

export interface CategoryShortcut {
  slug: string;
  name: string;
  aiCategory: Category;
  aiCategories?: Category[];
  targetGender?: 'MALE' | 'FEMALE' | 'UNISEX';
  subCategories: Array<{ slug: string; name: string; productCount?: number }>;
}

export const defaultShortcuts: CategoryShortcut[] = [
  { slug: 'thoi-trang-nam', name: 'Thời trang nam', aiCategory: 'FASHION', targetGender: 'MALE', subCategories: [] },
  { slug: 'thoi-trang-nu', name: 'Thời trang nữ', aiCategory: 'FASHION', targetGender: 'FEMALE', subCategories: [] },
  { slug: 'sac-dep', name: 'Sắc đẹp', aiCategory: 'SKINCARE', aiCategories: ['SKINCARE', 'LIPSTICK'], subCategories: [] },
];

export function catalogFilters(keyword: string, shortcut?: CategoryShortcut, subSlug?: string) {
  const categories = shortcut?.aiCategories?.length ? shortcut.aiCategories : shortcut ? [shortcut.aiCategory] : [];
  const category = categories.length === 1 ? categories[0] : undefined;
  return {
    q: keyword.trim() || undefined,
    categorySlug: shortcut?.slug,
    category,
    gender: category === 'FASHION' ? shortcut?.targetGender : undefined,
    subCategory: shortcut?.subCategories.find((sub) => sub.slug === subSlug)?.name,
  };
}

export function matchesImageCategory(product: Product, shortcut?: CategoryShortcut) {
  if (!shortcut) return true;
  const allowed = shortcut.aiCategories?.length ? shortcut.aiCategories : [shortcut.aiCategory];
  if (!allowed.includes(product.category)) return false;
  if (allowed.length !== 1 || allowed[0] !== 'FASHION' || !shortcut.targetGender) return true;
  const gender = product.targetGender ?? 'UNISEX';
  return gender === shortcut.targetGender || gender === 'UNISEX';
}
