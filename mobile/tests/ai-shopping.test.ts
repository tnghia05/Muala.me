import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product, Variant } from '../src/api';
import { budgetLimit, commonRadarAxes, constrainReply, matchesSize, selectedItems, stockAnswer, stockQuestion } from '../src/ai-shopping';

function variant(id: string, color: string, size: string, sellingPrice: number, stock = 2): Variant {
  return { id, skuCode: id, attributes: { color, size }, sellingPrice, stock };
}
function product(id: string, ...variants: Variant[]): Product {
  return { id, name: 'Áo ' + id, category: 'FASHION', shopId: 'store', shopName: 'Shop', variants };
}
const navy = variant('navy', 'Xanh navy', 'M /<1m73', 329000);
const white = variant('white', 'Trắng', 'M', 339000);
const gone = variant('sold', 'Đỏ', 'M', 100000, 0);
const shirt = product('polo', white, gone, navy, variant('other', 'TRẮNG', 'XL', 370000));

test('budget skips item counts and respects strict and inclusive price limits', () => {
  assert.equal(budgetLimit('Gợi ý tối đa 3 áo sơ mi nam còn hàng giá dưới 300.000đ, ghi giá từng mẫu.'), 299999);
  assert.equal(budgetLimit('tối đa 3 đôi giày'), undefined);
  assert.equal(budgetLimit('tối đa 3 đôi giày, không quá 400K'), 400000);
  assert.equal(budgetLimit('dưới 300k'), 299999);
  assert.equal(budgetLimit('300.000đ trở xuống'), 300000);
  assert.equal(budgetLimit('ngân sách 1 triệu rưỡi'), 1500000);
  assert.equal(budgetLimit('tối đa 1tr2'), 1200000);
});

test('budget uses available variants and reconstructs the text and card markers together', () => {
  const catalog = [shirt, product('basic', variant('b', 'Đen', 'M', 149000)),
    product('navy', variant('n', 'Xanh', 'L', 259000)), product('none', gone)];
  const raw = { reply: 'Áo polo 329.000đ [[CARD:2]] [[CARD:3]]', followUpPrompts: [],
    recommendedProducts: catalog.map(p => ({ id: p.id, name: p.name, shopName: p.shopName, minPrice: 99000 })) };
  const result = constrainReply(raw, 299999, catalog);
  assert.deepEqual(result.recommendedProducts.map(p => p.minPrice), [149000, 259000]);
  assert.doesNotMatch(result.reply, /329|polo|CARD:3/);
  assert.match(result.reply, /basic[\s\S]*CARD:1[\s\S]*navy[\s\S]*CARD:2/);
  const empty = constrainReply(raw, 98000, catalog);
  assert.equal(empty.recommendedProducts.length, 0);
  assert.doesNotMatch(empty.reply, /CARD:/);
});

test('only explicit matching variant IDs can reach the cart', () => {
  assert.ok(matchesSize(navy, 'M'));
  assert.ok(!matchesSize(gone, 'M'));
  assert.ok(!matchesSize(white, 'L'));
  assert.deepEqual(selectedItems([shirt], {}), []);
  assert.deepEqual(selectedItems([shirt], { polo: 'sold' }), []);
  assert.deepEqual(selectedItems([shirt], { polo: 'stale' }), []);
  const [item] = selectedItems([shirt], { polo: 'navy' });
  assert.equal(item.variant, navy);
  assert.equal(item.amount, 329000);
});

test('stock reply includes live colors with their own sizes, not sold-out SKUs', () => {
  assert.ok(stockQuestion('Vậy mẫu này có những màu nào còn hàng?'));
  assert.ok(stockQuestion('Mẫu này còn những size nào?'));
  assert.ok(!stockQuestion('Nên chọn màu nào hợp với mình?'));
  assert.ok(!stockQuestion('Còn mẫu nào rẻ hơn không?'));
  const { reply, recommendedProducts } = stockAnswer(shirt);
  assert.match(reply, /Trắng.*M, XL/);
  assert.match(reply, /Xanh navy.*M \/<1m73/);
  assert.doesNotMatch(reply, /Đỏ/);
  assert.equal(recommendedProducts[0].minPrice, 329000);
  assert.equal(stockAnswer(product('none', gone)).recommendedProducts.length, 0);
});

test('radar requires two reviewed products and at least three common measured axes', () => {
  const axes = ['fabric', 'size', 'design', 'other'];
  const a = { reviewSummary: { reviewCount: 4, avgRating: 4 }, radarScores: { fabric: 60, size: 30, design: 40, other: 0 } };
  assert.deepEqual(commonRadarAxes(axes, [a, { ...a, reviewSummary: undefined }]), []);
  assert.deepEqual(commonRadarAxes(axes, [a, { ...a, reviewSummary: { reviewCount: 0, avgRating: 0 } }]), []);
  assert.deepEqual(commonRadarAxes(axes, [a, { ...a, radarScores: { fabric: 50, design: 90 } }]), []);
  assert.deepEqual(commonRadarAxes(axes, [a, a]), axes.slice(0, 3));
});
