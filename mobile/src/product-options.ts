import type { Variant } from './api';

export type Picks = Record<string, string>;
export type Axis = { key: string; title: string; values: string[] };
const labels: Record<string, string> = {
  color: 'Màu sắc', 'Màu': 'Màu sắc', shade: 'Tông màu', size: 'Kích cỡ', Size: 'Kích cỡ',
  weight: 'Khối lượng', volume: 'Dung tích', skinType: 'Loại da', option: 'Phân loại',
};
const sizes = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL', '5XL'];
const optionKey = '$variant';

const swatches: Record<string, string> = {
  'đen': '#202126', 'trắng': '#FFFFFF', 'be': '#E6D4BB', 'nâu': '#805239', 'xanh navy': '#1B3456',
  'xanh đá đậm': '#526575', 'xám nhạt': '#D6D8D9', 'dark navy': '#172336', 'navy': '#1B3456',
  'xám': '#8B9097', 'kem': '#FFF3D3', 'đỏ': '#C73640', 'hồng': '#F6B1C3', 'xanh đen': '#182E46',
  'nâu đậm': '#583A30', 'xám đậm': '#59606E', 'xanh dương': '#3077D5', 'xanh rêu': '#66704B',
};

// Some shop labels start with a SKU prefix or end with a fit note. Never change the actual picks.
export function optionSwatch(label: string) {
  const name = label.trim().replace(/\s*\([^()]*\)$/, '').trim();
  return swatches[name.toLowerCase()] ?? swatches[name.replace(/^[A-Z0-9]{3,}\s+/, '').toLowerCase()];
}

export function variantPreview(variants: Variant[]) {
  const available = variants.filter(v => v.stock > 0);
  const colors = new Set<string>();
  const sizes = new Set<string>();
  for (const { attributes: a } of available) {
    const color = (a?.['Màu'] ?? a?.color)?.trim();
    const size = (a?.Size ?? a?.size)?.trim();
    if (color) colors.add(color);
    if (size) sizes.add(size);
  }
  const labels = [];
  if (colors.size) labels.push(colors.size + ' màu');
  if (sizes.size) labels.push(sizes.size + ' cỡ');
  const swatches = [...new Set([...colors].map(optionSwatch).filter(Boolean))].slice(0, 3);
  const label = labels.join('  ·  ') || (available.length > 1 ? available.length + ' lựa chọn' : available.length ? 'Còn hàng' : 'Hết hàng');
  return { label, swatches };
}

export function titleFor(v: Variant) {
  return Object.values(v.attributes ?? {}).filter(Boolean).join(' · ') || v.skuCode;
}

export function optionAxes(variants: Variant[]): Axis[] {
  if (!variants.length) return [];
  const keys = Object.keys(variants[0].attributes ?? {});
  const seen = new Set<string>();
  // Incomplete attributes or duplicate combinations must still expose every SKU individually.
  const ambiguous = !keys.length || variants.some(v => {
    const a = v.attributes ?? {};
    const key = JSON.stringify(keys.map(k => a[k]));
    if (Object.keys(a).length !== keys.length || keys.some(k => !a[k]?.trim()) || seen.has(key)) return true;
    seen.add(key);
    return false;
  });
  if (ambiguous) return [{ key: optionKey, title: 'Phân loại', values: variants.map(v => v.id) }];
  return keys.sort((a, b) => Number(a.toLowerCase() === 'size') - Number(b.toLowerCase() === 'size')).map(key => {
    const values = [...new Set(variants.map(v => v.attributes![key]))];
    if (key.toLowerCase() === 'size' && values.every(v => sizes.includes(v.toUpperCase()))) {
      values.sort((a, b) => sizes.indexOf(a.toUpperCase()) - sizes.indexOf(b.toUpperCase()));
    }
    return { key, title: labels[key] ?? key, values };
  });
}

export function valueFor(v: Variant, key: string) {
  return key === optionKey ? v.id : v.attributes?.[key];
}

export function optionText(axis: Axis, value: string, variants: Variant[]) {
  if (axis.key === optionKey) {
    const option = variants.find(v => v.id === value)!;
    const title = titleFor(option);
    return title === option.skuCode ? title : title + ' · ' + option.skuCode;
  }
  if (axis.title === 'Màu sắc') {
    const prefix = value.match(/^[a-zA-Z]+[0-9]+\s+/)?.[0];
    if (prefix && axis.values.every(v => v.startsWith(prefix))) return value.slice(prefix.length);
  }
  return value;
}

export function selectionFor(axes: Axis[], variant?: Variant): Picks {
  return variant ? Object.fromEntries(axes.map(({ key }) => [key, valueFor(variant, key)!])) : {};
}

export function resolveVariant(variants: Variant[], axes: Axis[], picks: Picks) {
  return variants.find(v => axes.every(({ key }) => !!picks[key] && valueFor(v, key) === picks[key]));
}

export function availableFor(variants: Variant[], picks: Picks) {
  return variants.filter(v => v.stock > 0 && Object.entries(picks).every(([k, value]) => valueFor(v, k) === value));
}

export function chooseOption(variants: Variant[], axes: Axis[], picks: Picks, key: string, value: string) {
  const next = { ...picks, [key]: value };
  if (availableFor(variants, next).length) return next;
  // Changing a colour can invalidate a size. Never silently substitute a different size.
  for (const axis of axes.slice(axes.findIndex(a => a.key === key) + 1)) delete next[axis.key];
  return availableFor(variants, next).length ? next : picks;
}

export function canChoose(variants: Variant[], axes: Axis[], picks: Picks, key: string, value: string) {
  const prefix: Picks = { [key]: value };
  for (const axis of axes) {
    if (axis.key === key) break;
    if (picks[axis.key]) prefix[axis.key] = picks[axis.key];
  }
  return availableFor(variants, prefix).length > 0;
}
