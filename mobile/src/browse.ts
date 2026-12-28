import { productPrice, type Product } from './api';
import { matchesImageCategory, type CategoryShortcut } from './catalog-navigation';
import type { SimilarProduct } from './discovery';

export type BrowseOrder = 'relevant' | 'available' | 'newest' | 'rating' | 'asc' | 'desc';
export const orders: Record<BrowseOrder, string> = {
  relevant: 'Liên quan', available: 'Ưu tiên còn hàng', newest: 'Mới nhất',
  rating: 'Đánh giá cao', asc: 'Giá thấp đến cao', desc: 'Giá cao đến thấp',
};
export interface BrowseFilter {
  department?: string;
  sub?: string;
  shop?: string;
  stock?: boolean;
  deals?: boolean;
  saved?: boolean;
  min?: number;
  max?: number;
  stars?: number;
}
export const filterCount = (filter: BrowseFilter) => Object.values(filter)
  .filter((v) => Boolean(v) || v === 0).length;
export const hasStock = (p: Product) => p.variants.some((v) => v.stock > 0);
export const score = (p: Product) => p.reviewSummary?.reviewCount
  ? p.reviewSummary.trustWeightedRating ?? p.reviewSummary.avgRating : 0;

export function normalizeName(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function matchName(name: string, keyword: string) {
  const target = normalizeName(name);
  const query = normalizeName(keyword);
  return !!query && (query.split(' ').every((token) => target.includes(token)) ||
    target.replaceAll(' ', '').includes(query.replaceAll(' ', '')));
}

export function departmentMatch(product: Product, selected?: CategoryShortcut) {
  return matchesImageCategory(product, selected);
}

export function browseResults(source: SimilarProduct[], filter: BrowseFilter, order: BrowseOrder,
  departments: CategoryShortcut[], favorites: string[]) {
  const department = departments.find((d) => d.slug === filter.department);
  const saved = new Set(favorites);
  const result = source.filter(({ product: p }) => {
    if ((filter.shop && p.shopId !== filter.shop) || (filter.saved && !saved.has(p.id))
      || (filter.stock && !hasStock(p)) || (filter.stars && score(p) < filter.stars)
      || !departmentMatch(p, department)) return false;
    if (filter.sub && ![p.subCategory, ...(p.categoryPath ?? [])].some((s) =>
      s && normalizeName(s) === normalizeName(filter.sub!))) return false;
    if (filter.deals || filter.min != null || filter.max != null) {
      const cost = productPrice(p);
      if (filter.deals && cost.original == null) return false;
      if (filter.min != null && cost.amount < filter.min) return false;
      if (filter.max != null && cost.amount > filter.max) return false;
    }
    return true;
  });
  if (order === 'asc' || order === 'desc') {
    return result.sort((a, b) => (productPrice(a.product).amount - productPrice(b.product).amount) *
      (order === 'asc' ? 1 : -1));
  }
  if (order === 'available') return result.sort((a, b) => Number(hasStock(b.product)) - Number(hasStock(a.product)));
  if (order === 'rating') return result.sort((a, b) => score(b.product) - score(a.product));
  // Match the web's "newest" option by preserving the API order.
  return result;
}

export function shopChoices(products: SimilarProduct[]) {
  const shops = new Map<string, { id: string; name: string; count: number }>();
  for (const { product: p } of products) {
    const found = shops.get(p.shopId);
    if (found) found.count++;
    else shops.set(p.shopId, { id: p.shopId, name: p.shopName, count: 1 });
  }
  return [...shops.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));
}

// A category passed by MIXI is a product type, not a full-text query over descriptions or seller names.
export function matchesComparisonType(product: Product, categoryLabel: string) {
  const term = normalizeName(categoryLabel);
  if (!term) return false;
  const leaf = product.categoryPath?.at(-1);
  const title = ' ' + normalizeName(product.name) + ' ';
  return normalizeName(leaf || product.subCategory || '') === term || title.includes(' ' + term + ' ');
}

export function comparisonProblem(selected: Array<Product | undefined>, next: Product) {
  if (selected.some((p) => p?.id === next.id)) return '';
  if (selected.length >= 3) return 'Bàn cân đã đủ 3 mẫu. Bỏ một mẫu để chọn sản phẩm khác.';
  if (selected.some((p) => !p)) return 'Chưa tải được mẫu đã chọn. Mở Bàn cân để kiểm tra lại.';
  if (selected.some((p) => p?.category !== next.category)) return 'Chỉ so sánh các sản phẩm cùng ngành. Bỏ mẫu cũ để đổi ngành hàng.';
  return '';
}
