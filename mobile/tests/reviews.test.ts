import assert from 'node:assert/strict';
import test from 'node:test';
import type { Review } from '../src/api';
import { commentParts, filtersForPoint, filterReviews, radarFor, reviewPage, reviewStats } from '../src/review-model';

const items: Review[] = [
  { id: 'a', rating: 5, content: 'Đường may đẹp', skuCode: 'Xanh, L', isVerifiedPurchase: true,
    aiSummary: { aspects: [{ aspect: 'fabric', sentiment: 'POSITIVE' }, { aspect: 'fabric', sentiment: 'POSITIVE' }] } },
  { id: 'b', rating: 2, content: 'Vải mỏng', skuCode: 'Đen, M', isVerifiedPurchase: true, helpfulCount: 8,
    aiSummary: { aspects: [{ aspect: 'fabric', sentiment: 'NEGATIVE' }] } },
  { id: 'c', rating: 4, content: 'Vải dày', skuCode: 'Đen, M', isVerifiedPurchase: true,
    aiSummary: { isSuspicious: true, aspects: [{ aspect: 'fabric', sentiment: 'POSITIVE' }] } },
  { id: 'd', rating: 4, content: 'Đẹp', sellerReply: { publishedText: 'Cảm ơn' } },
];
test('counts every rating once, deduplicates topics, and separates purchase and trust', () => {
  const stats = reviewStats(items);
  assert.deepEqual(stats.counts, { all: 4, verified: 2, suspicious: 1 });
  assert.deepEqual(stats.topics, [{ key: 'fabric', total: 3, positive: 2, negative: 1 }]);
  assert.equal(stats.satisfied, 75);
  assert.equal(stats.stars[4], 2);
  assert.deepEqual(stats.skus[0], ['Đen, M', 2]);
  assert.equal(reviewStats([]).mean, undefined);
});
test('AI drill-down uses topic and polarity, with keyword as a highlight', () => {
  const point = { title: 'Vải đẹp', aspect: 'fabric', filterKeyword: 'vải' };
  const filters = filtersForPoint(items, point, 'POSITIVE')!;
  assert.equal(filters.query, undefined);
  assert.equal(filters.highlight, 'vải');
  const extra = [...items, { ...items[2], id: 'new' }];
  const bucket = filtersForPoint(extra, point, 'POSITIVE')!;
  assert.deepEqual(filterReviews(extra, bucket).map(r => r.id), ['a', 'c', 'new']);
  assert.deepEqual(filterReviews(items, filters).map(x => x.id), ['a','c']);
  assert.deepEqual(filterReviews(items, filtersForPoint(items, point, 'NEGATIVE')!), [items[1]]);
  assert.equal(filtersForPoint(items, { title: 'Size', filterKeyword: 'size' }, 'NEGATIVE'), undefined);
  assert.equal(filtersForPoint(items, { title: 'Dày', filterKeyword: 'day' }, 'POSITIVE')?.query, 'day');
});
test('search, SKU, trust, topic and star compose without mutating the API response', () => {
  assert.deepEqual(filterReviews(items, { query: 'duong may' }), [items[0]]);
  assert.deepEqual(filterReviews(items, { query: 'cam on' }), [items[3]]);
  assert.deepEqual(filterReviews(items, { sku: 'Đen, M', query: 'vai', trust: 'verified', star: 2, aspect: 'fabric' }), [items[1]]);
  assert.deepEqual(filterReviews(items, { trust: 'suspicious' }), [items[2]]);
  assert.equal(filterReviews(items, { sort: 'helpful' })[0].id, 'b');
  assert.equal(filterReviews(items, { sort: 'rating_asc' })[0].id, 'b');
  assert.equal(filterReviews(items, { sort: 'rating_desc' })[0].id, 'a');
  assert.equal(items[0].id, 'a');
});
test('69 reviews, 10 per page, no duplicates and safe after a shorter refresh', () => {
  const all = Array.from({ length: 69 }, (_, i) => ({ ...items[0], id: String(i) }));
  const pages = Array.from({ length: 7 }, (_, i) => reviewPage(all, i + 1));
  assert.deepEqual(pages.map(p => p.shown.length), [10,10,10,10,10,10,9]);
  assert.deepEqual(pages.flatMap(p => p.shown), all);
  assert.equal(pages[1].from, 11);
  assert.equal(pages[6].to, 69);
  assert.equal(reviewPage(items, 7).current, 1);
  assert.deepEqual(reviewPage([], 2).shown, []);
});
test('seven axes use category and server Wilson scores, not raw praise counts', () => {
  const data = { avgRating: 4, reviewCount: 2, wilsonAspectScores: { fabric: { positive: 2, neutral: 0, negative: 0, wilsonScore: 45.2 } } };
  const radar = radarFor('FASHION', data);
  assert.equal(radar.radarAxes.length, 7);
  assert.equal(radar.radarScores.fabric, 45.2);
  assert.equal(radar.radarScores.price, undefined);
  assert.equal(radarFor('LIPSTICK', data).rows.length, 0);
  assert.ok(radarFor('SKINCARE', data).radarAxes.includes('skin_suitability'));
});

test('comment formatting preserves original lines, emoji, accents and only recognized labels', () => {
  const body = 'Chất liệu:vải dày\nĐường may:  rất đẹp\n\n🚚 Giao nhanh. VẢI DÀY!\nKhác: x';
  const parts = commentParts(body, 'vai day');
  assert.equal(parts.map(p => p.text).join(''), body);
  assert.deepEqual(parts.filter(p => p.highlight).map(p => p.text), ['vải dày', 'VẢI DÀY']);
  assert.deepEqual(parts.filter(p => p.label).map(p => p.text), ['Chất liệu:', 'Đường may:']);
  assert.equal(commentParts(body, '').map(p => p.text).join(''), body);
  assert.equal(commentParts(body, '.*').some(p => p.highlight), false);
  assert.deepEqual(commentParts('', 'abc'), []);
});
