import assert from 'node:assert/strict';
import test from 'node:test';
import type { Variant } from '../src/api';
import { availableFor, canChoose, chooseOption, optionAxes, optionText, resolveVariant, selectionFor, variantPreview } from '../src/product-options';

const sku = (id: string, attributes: Record<string, string>, stock = 5): Variant =>
  ({ id, skuCode: 'sku-' + id, attributes, stock, sellingPrice: 499000 });
const items = [
  sku('a', { color: 'EWCW001 ĐEN', size: 'XL' }), sku('b', { color: 'EWCW001 ĐEN', size: 'M' }),
  sku('c', { color: 'EWCW001 NAVY', size: 'L' }), sku('d', { color: 'EWCW001 NAVY', size: 'M' }, 0),
];
const axes = optionAxes(items);
test('Size sorting and short colour names preserve exact backend values', () => {
  assert.deepEqual(axes[1].values, ['M', 'L', 'XL']);
  assert.equal(optionText(axes[0], axes[0].values[0], items), 'ĐEN');
  assert.equal(resolveVariant(items, axes, selectionFor(axes, items[1]))?.id, 'b');
});
test('Changing colour clears incompatible size. Sold out and missing combinations remain disabled', () => {
  const navy = chooseOption(items, axes, selectionFor(axes, items[0]), 'color', 'EWCW001 NAVY');
  assert.equal(resolveVariant(items, axes, navy), undefined);
  assert.equal(canChoose(items, axes, navy, 'size', 'M'), false);
  assert.equal(canChoose(items, axes, navy, 'size', 'XL'), false);
  assert.equal(resolveVariant(items, axes, chooseOption(items, axes, navy, 'size', 'L'))?.id, 'c');
  assert.deepEqual(availableFor(items, navy).map(v => v.id), ['c']);
});
test('Vietnamese attributes, one-dimensional shades and irregular SKU data remain selectable', () => {
  assert.deepEqual(optionAxes([sku('1', { Size: 'M', Màu: 'Đỏ' })]).map(a => a.key), ['Màu','Size']);
  const lipstick = [sku('l', { shade: '03 Musky' })];
  assert.equal(resolveVariant(lipstick, optionAxes(lipstick), { shade: '03 Musky' })?.id, 'l');
  for (const list of [[sku('1', {}), sku('2', {})], [items[0], sku('other', items[0].attributes!)], [items[1],lipstick[0]]]) {
    const groups = optionAxes(list);
    for (const v of list) assert.equal(resolveVariant(list, groups, selectionFor(groups, v))?.id, v.id);
  }
});
test('Thẻ trang chủ chỉ đếm màu và cỡ còn hàng, không đếm lặp theo SKU', () => {
  assert.deepEqual(variantPreview([
    sku('1', { 'Màu': 'A09 Xanh Dương', Size: '35-36' }),
    sku('2', { 'Màu': 'A09 Xanh Dương', Size: '37' }),
    sku('3', { 'Màu': 'Be (trên gối)', Size: '37' }),
    sku('4', { 'Màu': 'Đen', Size: '40' }, 0),
  ]), { label: '2 màu  ·  2 cỡ', swatches: ['#3077D5', '#E6D4BB'] });
  assert.equal(variantPreview(items).label, '2 màu  ·  3 cỡ');
});

test('Không gán màu giả khi thuộc tính không rõ, không còn hàng hoặc chỉ có tông son', () => {
  assert.deepEqual(variantPreview([sku('1', { color: 'Phiên bản đặc biệt' })]), { label: '1 màu', swatches: [] });
  assert.equal(variantPreview([sku('2', { shade: '01' }), sku('3', { shade: '02' })]).label, '2 lựa chọn');
  assert.equal(variantPreview([sku('4', {}, 0)]).label, 'Hết hàng');
});
