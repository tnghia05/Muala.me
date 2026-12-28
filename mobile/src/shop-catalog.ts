import { productPrice, type Product } from './api';
import { matchesCatalogKeyword } from './discovery';

export interface ShopSlide {
  imageUrl: string;
  headline?: string | null;
  targetProductId?: string | null;
  targetSubCategory?: string | null;
}

export interface ShopBlock {
  id: string;
  enabled: boolean;
  type: string;
  title?: string | null;
  slides?: ShopSlide[];
  selectionMode?: 'TOP_TRUSTED' | 'MANUAL' | 'NEWEST' | 'BEST_PRICE';
  productIds?: string[];
  limit?: number;
  storyBody?: string | null;
  storyImageUrl?: string | null;
}

export type ShopSort = 'popular' | 'rating' | 'low' | 'high';
export const badgeLabels = { MALL: 'MIXI Mall', PREFERRED: 'Yêu thích', NONE: '' };
export const shopRating = (p: Product) => p.reviewSummary?.trustWeightedRating ?? p.reviewSummary?.avgRating ?? 0;

const categoryNames = { FASHION: 'Thời trang', SKINCARE: 'Chăm sóc da', LIPSTICK: 'Son môi' };

export function categoryOf(product: Product) {
  return product.categoryPath?.at(-1)?.trim() || product.subCategory?.trim() || categoryNames[product.category];
}

export function shopCategories(products: Product[]) {
  const buckets = new Map<string, Product[]>();
  for (const item of products) {
    const title = categoryOf(item);
    const bucket = buckets.get(title);
    if (bucket) bucket.push(item);
    else buckets.set(title, [item]);
  }
  return [...buckets].map(([title, items]) => ({ title, items })).sort((a, b) => b.items.length - a.items.length);
}

export function shopResults(products: Product[], sort: ShopSort, query = '', category = '', inStock = false) {
  const filtered = products.filter((p) =>
    (!category || categoryOf(p) === category) &&
    (!inStock || p.variants.some((variant) => variant.stock > 0)) &&
    (!query.trim() || matchesCatalogKeyword(p, query)));
  return filtered.sort((a, b) => {
    if (sort === 'low' || sort === 'high') {
      const diff = productPrice(a).amount - productPrice(b).amount;
      return sort === 'high' ? -diff : diff;
    }
    const reviews = (b.reviewSummary?.reviewCount ?? 0) - (a.reviewSummary?.reviewCount ?? 0);
    const rating = shopRating(b) - shopRating(a);
    return sort === 'rating' ? rating || reviews : reviews || rating;
  });
}

export function collectionItems(products: Product[], block: ShopBlock) {
  const limit = Math.max(2, Math.min(12, block.limit ?? 4));
  if (block.selectionMode === 'MANUAL' || block.type === 'FLASH_DEAL') {
    const lookup = new Map(products.map((item) => [item.id, item]));
    const picked = [...new Set(block.productIds)].flatMap((id) => lookup.get(id) ?? []).slice(0, limit);
    if (picked.length) return picked;
  }
  if (block.selectionMode === 'NEWEST') return products.slice(-limit).reverse();
  return shopResults(products, block.selectionMode === 'BEST_PRICE' ? 'low' : 'rating').slice(0, limit);
}
