import type { ImagePickerAsset } from 'expo-image-picker';
import { api } from './api';
import { catalogFilters, matchesImageCategory, type CategoryShortcut } from './catalog-navigation';
import type { SimilarProduct } from './discovery';
import { appendImage } from './media';

export async function searchCatalogByImage(
  image: ImagePickerAsset,
  shortcut?: CategoryShortcut,
  signal?: AbortSignal,
): Promise<SimilarProduct[]> {
  const form = new FormData();
  appendImage(form, 'image', image);
  const selected = catalogFilters('', shortcut);
  if (selected.category) form.append('category', selected.category);
  form.append('limit', '20');

  const { items } = await api<{ items: SimilarProduct[] }>('/catalog/visual-search', {
    data: form,
    signal,
    timeoutMs: 40_000,
  });
  const seen = new Set<string>();
  return items.filter(({ product }) => {
    if (!matchesImageCategory(product, shortcut) || seen.has(product.id)) return false;
    seen.add(product.id);
    return true;
  });
}
