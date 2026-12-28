import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product } from '../src/api';
import { collectionItems, shopCategories, shopResults } from '../src/shop-catalog';

function sample(id: string, name: string, price: number, stock: number, rating: number, reviews: number): Product {
  return {
    id, name, shopName: 'MIXI shop', shopId: 'shop', category: 'LIPSTICK',
    categoryPath: ['Sắc đẹp', 'Trang điểm môi'],
    variants: [{ id: id + '-sku', skuCode: 'RED-' + id, sellingPrice: price, stock }],
    reviewSummary: { avgRating: 5, trustWeightedRating: rating, reviewCount: reviews },
  };
}

const lip = sample('a', 'Son đỏ đất', 290000, 4, 4.7, 5);
const tint = sample('b', 'Son tint đỏ', 190000, 0, 3, 20);
const blush = { ...sample('c', 'Phấn má', 180000, 7, 4.5, 12), categoryPath: undefined, subCategory: 'Trang điểm mặt' };
const products = [lip, tint, blush];
const ids = (data: Product[]) => data.map((p) => p.id);

test('Danh mục hiển thị đúng số sản phẩm, dùng danh mục con khi thiếu đường dẫn', () => {
  assert.deepEqual(shopCategories(products).map((c) => [c.title, c.items.length]), [
    ['Trang điểm môi', 2], ['Trang điểm mặt', 1],
  ]);
  assert.deepEqual(shopCategories([]), []);
});

test('Tìm không dấu, theo SKU và kết hợp danh mục với lọc còn hàng', () => {
  assert.deepEqual(ids(shopResults(products, 'popular', 'son do', 'Trang điểm môi', true)), ['a']);
  assert.deepEqual(ids(shopResults(products, 'popular', 'RED-b')), ['b']);
  assert.deepEqual(shopResults(products, 'popular', 'tint', 'Trang điểm mặt'), []);
});

test('Sắp theo số lượt, điểm tin cậy và giá mà không đảo dữ liệu gốc', () => {
  assert.deepEqual(ids(shopResults(products, 'popular')), ['b', 'c', 'a']);
  assert.deepEqual(ids(shopResults(products, 'rating')), ['a', 'c', 'b']);
  assert.deepEqual(ids(shopResults(products, 'low')), ['c', 'b', 'a']);
  assert.deepEqual(ids(shopResults(products, 'high')), ['a', 'b', 'c']);
  assert.deepEqual(ids(products), ['a', 'b', 'c']);
});

test('Giá trên lưới ưu tiên SKU còn hàng và ưu đãi đang có hiệu lực', () => {
  const cheaper = { ...lip, variants: [...lip.variants, { ...lip.variants[0], sellingPrice: 2000, stock: 0 }] };
  assert.deepEqual(ids(shopResults([cheaper, blush], 'low')), ['c', 'a']);
  const deal = { ...cheaper, activeCampaignDeal: {
    campaignBadge: 'Ưu đãi', campaignPrice: 120000, endsAt: new Date(Date.now() + 60000).toISOString(), remainingQuota: 1,
  } };
  assert.deepEqual(ids(shopResults([deal, blush], 'low')), ['a', 'c']);
});

test('Bộ sưu tập giữ thứ tự do shop chọn, không lặp hay chèn sản phẩm ngoài shop', () => {
  const block = { id: 'collection', type: 'PRODUCT_COLLECTION', enabled: true, limit: 2 };
  assert.deepEqual(ids(collectionItems(products, { ...block, selectionMode: 'MANUAL', productIds: ['c', 'c', 'other', 'a', 'b'] })), ['c', 'a']);
  assert.deepEqual(ids(collectionItems(products, { ...block, selectionMode: 'TOP_TRUSTED' })), ['a', 'c']);
  assert.deepEqual(ids(collectionItems(products, { ...block, selectionMode: 'BEST_PRICE' })), ['c', 'b']);
  assert.deepEqual(ids(collectionItems(products, { ...block, selectionMode: 'NEWEST' })), ['c', 'b']);
});
