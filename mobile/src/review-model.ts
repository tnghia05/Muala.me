import type { Category, Review, ReviewAspect, ReviewPoint, ReviewSummary } from './api';
import { normalizeName } from './browse';

export const starLevels = [5, 4, 3, 2, 1];
export const sortLabels = {
  newest: 'Mới nhất', helpful: 'Hữu ích nhất', rating_desc: 'Sao cao → thấp', rating_asc: 'Sao thấp → cao',
};
export const trustLabels = { all: 'Tất cả', verified: 'Đáng tin cậy', suspicious: 'Nghi ảo' };
export type Tone = 'POSITIVE' | 'NEGATIVE';
export interface Filters {
  trust?: keyof typeof trustLabels;
  sort?: keyof typeof sortLabels;
  star?: number;
  aspect?: string;
  tone?: Tone;
  point?: string;
  sku?: string;
  query?: string;
  highlight?: string;
}
export const aspectLabels: Record<string, string> = {
  fabric: 'Chất vải', size_fit: 'Chuẩn size', fashion_design: 'Thiết kế', fashion_style: 'Kiểu dáng',
  price: 'Giá bán', shipping: 'Giao hàng', packing: 'Đóng gói', service_combined: 'Tư vấn shop', general_product: 'Tổng thể',
  lipstick_colour: 'Màu son', lipstick_texture: 'Chất son', staying_power: 'Độ bám màu', smell: 'Mùi hương',
  skincare_texture: 'Kết cấu', skincare_effectiveness: 'Hiệu quả da',
  skin_suitability: 'Độ hợp da', skin_reaction: 'Phản ứng da',
};
const axes: Record<Category, string[]> = {
  FASHION: ['fabric', 'size_fit', 'fashion_design', 'fashion_style', 'price', 'shipping', 'packing'],
  LIPSTICK: ['lipstick_colour', 'lipstick_texture', 'staying_power', 'smell', 'price', 'shipping', 'packing'],
  SKINCARE: ['skincare_effectiveness', 'skincare_texture', 'skin_suitability', 'skin_reaction', 'smell', 'price', 'packing'],
};

export function radarFor(category: Category, summary: ReviewSummary) {
  const radarAxes = axes[category] ?? [];
  const radarScores: Record<string, number> = {};
  const rows = radarAxes.flatMap(key => {
    const scored = summary.wilsonAspectScores?.[key];
    const counts = scored ?? summary.aspectScores?.[key];
    if (!counts) return [];
    const { positive, neutral, negative } = counts;
    const total = positive + neutral + negative;
    if (!total) return [];
    const score = scored?.wilsonScore ?? positive / total * 100;
    radarScores[key] = score;
    return [{ key, positive, neutral, negative, score }];
  });
  return { radarAxes, radarScores, rows };
}

export function replyText(review: Review) {
  return typeof review.sellerReply === 'string' ? review.sellerReply : review.sellerReply?.publishedText ?? '';
}
export function skuLabel(code: string) {
  return code.trim().replace(/\s*,\s*/g, ' · ');
}
export const starsFor = (review: Review) => Math.min(5, Math.max(1, Math.round(review.rating)));
const trustFor = (review: Review) => !review.isVerifiedPurchase ? undefined :
  review.aiSummary?.isSuspicious ? 'suspicious' : 'verified';

export function uniqueTags(review: Review) {
  const tags = new Map<string, ReviewAspect>();
  for (const tag of review.aiSummary?.aspects ?? []) {
    if (tag?.aspect && !tags.has(tag.aspect)) tags.set(tag.aspect, tag);
  }
  return [...tags.values()];
}

// Build from all reviews, so filtering or changing page never changes the histogram.
export function reviewStats(reviews: Review[]) {
  const stars = [0, 0, 0, 0, 0, 0];
  const counts = { all: reviews.length, verified: 0, suspicious: 0 };
  const topics = new Map<string, { key: string; total: number; positive: number; negative: number }>();
  const skus = new Map<string, number>();
  let total = 0;
  for (const review of reviews) {
    const trust = trustFor(review);
    if (trust) counts[trust]++;
    stars[starsFor(review)]++;
    total += review.rating;
    const sku = review.skuCode?.trim();
    if (sku) skus.set(sku, (skus.get(sku) ?? 0) + 1);
    for (const { aspect, sentiment } of uniqueTags(review)) {
      const topic = topics.get(aspect) ?? { key: aspect, total: 0, positive: 0, negative: 0 };
      topic.total++;
      if (sentiment === 'POSITIVE') topic.positive++;
      if (sentiment === 'NEGATIVE') topic.negative++;
      topics.set(aspect, topic);
    }
  }
  return {
    stars, counts, mean: reviews.length ? total / reviews.length : undefined,
    satisfied: reviews.length ? Math.round((stars[5] + stars[4]) * 100 / reviews.length) : undefined,
    topics: [...topics.values()].sort((a, b) => b.total - a.total || b.positive - a.positive),
    skus: [...skus.entries()].sort((a, b) => b[1] - a[1]),
  };
}

function matchesTopic(review: Review, aspect?: string, tone?: Tone) {
  return !aspect || review.aiSummary?.aspects?.some(tag => tag?.aspect === aspect && (!tone || tone === tag.sentiment));
}

// The aspect and sentiment define the evidence. Keywords only decorate it.
export function filtersForPoint(reviews: Review[], point: ReviewPoint, tone: Tone): Filters | undefined {
  const aspect = point.aspect;
  const word = point.filterKeyword?.trim();
  if (aspect) {
    if (!reviews.some(r => matchesTopic(r, aspect, tone))) return undefined;
    return { point: point.title, aspect, tone, highlight: word };
  }
  if (!word || !filterReviews(reviews, { query: word }).length) return undefined;
  return { point: point.title, query: word };
}

export function filterReviews(reviews: Review[], f: Filters) {
  const query = normalizeName(f.query ?? '');
  const filtered = reviews.filter(r => {
    if (f.trust && f.trust !== 'all' && trustFor(r) !== f.trust) return false;
    if (f.star && starsFor(r) !== f.star) return false;
    if (f.sku && r.skuCode?.trim() !== f.sku) return false;
    if (!matchesTopic(r, f.aspect, f.tone)) return false;
    return !query || normalizeName([r.content, r.skuCode, r.buyerDisplayName, replyText(r)].join(' ')).includes(query);
  });
  const helpful = (a: Review, b: Review) => (b.helpfulCount ?? 0) - (a.helpfulCount ?? 0);
  if (f.sort === 'helpful') return filtered.sort(helpful);
  if (f.sort === 'rating_desc') return filtered.sort((a, b) => b.rating - a.rating || helpful(a, b));
  if (f.sort === 'rating_asc') return filtered.sort((a, b) => a.rating - b.rating || helpful(a, b));
  return filtered; // API order is newest first.
}

export function reviewPage(matched: Review[], page: number) {
  const size = 10;
  const pages = Math.max(1, Math.ceil(matched.length / size));
  const current = Math.max(1, Math.min(page, pages));
  const start = (current - 1) * size;
  const shown = matched.slice(start, start + size);
  return { current, pages, shown, from: matched.length ? start + 1 : 0, to: start + shown.length };
}

const fieldPrefix = /^(chất liệu|đường may|màu sắc|đúng với mô tả|kích thước|kiểu dáng|kết cấu|chất son|mùi hương|công dụng|độ bền màu|đóng gói|giao hàng)\s*:/iu;

// Emphasize only recognizable field prefixes, without rewriting the buyer's wording.
export function commentParts(text: string, search = '') {
  const query = normalizeName(search);
  const parts: { text: string; label?: boolean; highlight?: boolean }[] = [];
  for (const line of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const prefix = fieldPrefix.exec(line)?.[0];
    if (prefix) parts.push({ text: prefix, label: true, highlight: !!query && normalizeName(prefix).includes(query) });
    const body = line.slice(prefix?.length ?? 0);
    if (!query) {
      if (body) parts.push({ text: body });
      continue;
    }
    // Track original offsets for accented characters, punctuation and multi-word queries.
    const offsets: number[] = [];
    let normalized = '';
    for (let i = 0; i < body.length; i++) {
      if (/[\u0300-\u036f]/.test(body[i])) continue;
      const c = normalizeName(body[i]) || ' ';
      if (c === ' ' && normalized.endsWith(' ')) continue;
      normalized += c;
      offsets.push(i);
    }
    let cursor = 0;
    for (let at = normalized.indexOf(query); at >= 0; at = normalized.indexOf(query, at + query.length)) {
      const start = offsets[at];
      const end = offsets[at + query.length] ?? body.length;
      if (cursor < start) parts.push({ text: body.slice(cursor, start) });
      parts.push({ text: body.slice(start, end), highlight: true });
      cursor = end;
    }
    if (cursor < body.length) parts.push({ text: body.slice(cursor) });
  }
  return parts;
}
