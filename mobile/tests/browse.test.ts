import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product } from '../src/api';
import { matchesComparisonType, browseResults, comparisonProblem, filterCount, matchName, shopChoices, type BrowseFilter, type BrowseOrder } from '../src/browse';
import { defaultShortcuts } from '../src/catalog-navigation';

const sample = (id: string, shopId: string, price: number, stock: number, rating: number): Product => ({
  id, shopId, shopName: shopId + ' Store', category: 'LIPSTICK', subCategory: 'Trang điểm',
  name: 'Son ' + id, reviewSummary: { reviewCount: 2, avgRating: 5, trustWeightedRating: rating },
  variants: [{ id: id + '-1', skuCode: id, sellingPrice: price, stock }],
});
const a = sample('a', 'rom', 179000, 0, 4.1);
const b = sample('b', 'rom', 185000, 8, 3.4);
const c = sample('c', 'may', 239000, 12, 4.8);
const d: Product = { ...sample('d', 'shirt', 670000, 4, 3.2), category: 'FASHION', targetGender: 'FEMALE', subCategory: 'Áo' };
const entries = [a, b, c, d].map((product, index) => ({ product, similarityPercent: 97 - index }));
function ids(filters: BrowseFilter = {}, sort: BrowseOrder = 'available') {
  return browseResults(entries, filters, sort, defaultShortcuts, ['b', 'c']).map((e) => e.product.id);
}

test('Bộ lọc shop, khoảng giá, còn hàng và đã lưu kết hợp được', () => {
  assert.deepEqual(ids({ shop: 'rom', saved: true, min: 179000, max: 185000, stock: true }), ['b']);
  assert.deepEqual(ids({ shop: 'rom', min: 185000, max: 185000 }), ['b']);
  assert.deepEqual(ids({ shop: 'rom', max: 99999 }), []);
  assert.equal(filterCount({ stock: false, min: 0, max: undefined, shop: 'rom' }), 2);
});

test('Danh mục, danh mục con và số sao dùng đúng điểm sau điều chỉnh', () => {
  assert.deepEqual(ids({ department: 'sac-dep', sub: 'Trang diem', stars: 4 }), ['c', 'a']);
  assert.deepEqual(ids({ department: 'thoi-trang-nam' }), []);
  assert.deepEqual(ids({ department: 'thoi-trang-nu', sub: 'Áo' }), ['d']);
});

test('Tìm tên không dấu và chọn shop từ danh sách kết quả', () => {
  assert.equal(matchName('Đầm Dự Tiệc', 'dam tiec'), true);
  assert.equal(matchName('Rom&nd Official Store', 'romnd'), true);
  assert.equal(matchName('Tẩy trang', 'toner'), false);
  assert.deepEqual(shopChoices(entries)[0], { id: 'rom', name: 'rom Store', count: 2 });
});

test('Sắp xếp không thay đổi thứ tự gốc và giữ độ tương đồng của tìm bằng ảnh', () => {
  assert.deepEqual(ids(), ['b', 'c', 'd', 'a']);
  assert.deepEqual(ids({}, 'rating'), ['c', 'a', 'b', 'd']);
  assert.deepEqual(ids({}, 'desc'), ['d', 'c', 'b', 'a']);
  assert.deepEqual(ids({}, 'asc'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids({}, 'newest'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(browseResults(entries, { stock: true }, 'relevant', [], []).map((e) => e.similarityPercent), [96, 95, 94]);
});

test('Bộ lọc ưu đãi dùng giá thực tế, bỏ qua mã hết suất và SKU hết hàng', () => {
  const activeCampaignDeal = { campaignBadge: 'Giảm', campaignPrice: 85000, remainingQuota: 1, endsAt: new Date(Date.now() + 60000).toISOString() };
  const list = [a, b, c].map((p) => ({ product: { ...p,
    activeCampaignDeal: { ...activeCampaignDeal, remainingQuota: p.id === 'c' ? 0 : 1 } } }));
  assert.deepEqual(browseResults(list, { max: 100000, deals: true }, 'asc', [], []).map((p) => p.product.id), ['b']);
});

test('Bàn cân cho bỏ mẫu dù đã đầy, chặn khác ngành, mẫu thứ tư và mẫu chưa tải', () => {
  assert.equal(comparisonProblem([a, b], c), '');
  assert.equal(comparisonProblem([a, b, c], b), '');
  assert.match(comparisonProblem([a, b, c], { ...a, id: 'x' }), /3 mẫu/);
  assert.match(comparisonProblem([d], a), /cùng ngành/);
  assert.match(comparisonProblem([undefined], b), /Chưa tải/);
});

test('MIXI comparison matches an actual product type, not a passing reference in a description', () => {
  const jacket = { ...a, name: 'Áo khoác nam chống nước', categoryPath: ['Thời trang', 'Áo Khoác Gió'] };
  assert.equal(matchesComparisonType(jacket, 'Áo khoác gió'), true);
  assert.equal(matchesComparisonType({ ...a, name: 'Mẫu áo khoác gió nam' }, 'Áo Khoác Gió'), true);
  assert.equal(matchesComparisonType({ ...a, name: 'Áo thun', description: 'Mặc với áo khoác gió' }, 'Áo Khoác Gió'), false);
  assert.equal(matchesComparisonType({ ...a, name: 'Balo', shopName: 'Áo Khoác Gió' }, 'Áo Khoác Gió'), false);
});
