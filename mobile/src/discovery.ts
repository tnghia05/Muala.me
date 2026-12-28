import { api, queryString, type Product } from './api';
import { catalogFilters } from './catalog-navigation';

export interface SimilarProduct {
  product: Product;
  similarityPercent?: number;
}

function normalizeVietnamese(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

export function matchesCatalogKeyword(product: Product, keyword: string) {
  const words = normalizeVietnamese(keyword).split(/\s+/).filter(Boolean);
  const text = normalizeVietnamese([
    product.name,
    product.shopName,
    product.description,
    product.subCategory,
    ...(product.categoryPath ?? []),
    ...product.variants.flatMap((variant) => [variant.skuCode, ...Object.values(variant.attributes ?? {})]),
  ].join(' '));
  return words.every((word) => text.includes(word));
}

export async function searchCatalog(filters: ReturnType<typeof catalogFilters>, signal?: AbortSignal) {
  const { q, ...scope } = filters;
  const exact = await api<Product[]>('/catalog/products' + queryString(filters), { signal });
  if (exact.length || !q) return exact;
  const available = await api<Product[]>('/catalog/products' + queryString(scope), { signal });
  return available.filter((product) => matchesCatalogKeyword(product, q));
}
