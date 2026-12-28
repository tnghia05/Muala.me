import { coverPhoto, productPrice, vnd, type ChatReply, type Product, type Variant } from './api';
import { normalizeName } from './browse';
import { titleFor } from './product-options';

export function hasReviewEvidence(products: Pick<Product, 'reviewSummary'>[]) {
  return products.length >= 2 && products.every(p => (p.reviewSummary?.reviewCount ?? 0) > 0);
}

export function commonRadarAxes(axes: string[], products: (Pick<Product, 'reviewSummary'> & { radarScores: Record<string, number> })[]) {
  if (!hasReviewEvidence(products)) return [];
  const usable = axes.filter(axis => products.every(p => {
    const counts = p.reviewSummary?.aspectScores?.[axis] ?? p.reviewSummary?.wilsonAspectScores?.[axis];
    const value = p.radarScores?.[axis];
    return Number.isFinite(value) && (counts ? counts.positive + counts.neutral + counts.negative > 0 : value > 0);
  }));
  return usable.length >= 3 ? usable : [];
}

export function sizeLabel(v: Variant) {
  return (v.attributes?.size || v.attributes?.Size || v.attributes?.['kích cỡ'] || v.attributes?.['Kích cỡ'] || '').trim();
}

export function matchesSize(v: Variant, suggestion: string) {
  const label = sizeLabel(v).toUpperCase().replace(/^SIZE\s*[:.-]?\s*/, '');
  return v.stock > 0 && label.match(/^(?:\dXL|X{0,3}[SL]|M)\b/)?.[0] === suggestion.toUpperCase();
}

// Suggestions are hints. Only a confirmed, in-stock SKU may be written to the cart.
export function selectedItems(products: Product[], selected: Record<string, string>) {
  return products.flatMap(product => {
    const variant = product.variants.find(v => v.id === selected[product.id] && v.stock > 0);
    return variant ? [{ product, variant, amount: productPrice(product, variant).amount }] : [];
  });
}

export function stockQuestion(message: string) {
  // "mẫu" refers to a product, "màu" to a color. Keep them distinct before folding accents.
  const q = normalizeName(message.toLowerCase().replace(/mẫu/g, 'san pham'));
  return /\b(mau nao|mau gi|mau sac|nhung mau|size nao|size gi|con size|con co nao|phan loai nao|kich co nao)\b/.test(q)
    && /\b(con|kho|phan loai|mau sac|nhung mau|co mau|co nhung|san hang)\b/.test(q)
    && !/\b(nen chon|phu hop|tu van|phoi|hop voi|re hon|tuong tu|thay the)\b/.test(q);
}

export function stockAnswer(p: Product): ChatReply {
  const groups = new Map<string, { name: string; sizes: Set<string> }>();
  const live = p.variants.filter(v => v.stock > 0);
  for (const v of live) {
    const a = v.attributes ?? {};
    const color = a.color || a.Color || a['Màu'] || a['Màu sắc'] || a.shade;
    const name = color || titleFor(v);
    const key = name.trim().toLowerCase();
    const group = groups.get(key) ?? { name, sizes: new Set<string>() };
    if (color && sizeLabel(v)) group.sizes.add(sizeLabel(v));
    groups.set(key, group);
  }
  const lines = [...groups.values()].map(g => '• **' + g.name + '**' + (g.sizes.size ? ' · ' + [...g.sizes].join(', ') : ''));
  return {
    reply: live.length ? 'Các phân loại đang còn hàng của mẫu này\n\n' + lines.join('\n') + '\n\n[[CARD:1]]'
      : 'Mẫu này hiện đã hết hàng. Bạn có muốn xem mẫu tương tự không?',
    recommendedProducts: live.length ? [{ id: p.id, name: p.name, shopName: p.shopName, imageUrl: coverPhoto(p), minPrice: productPrice(p).amount }] : [],
    followUpPrompts: ['Khách mua khen và chê điểm nào?', 'So sánh với mẫu cùng tầm giá'],
  };
}

function priceValue(num: string, unit = '') {
  if (/^(tr|triệu|củ)/.test(unit)) return Math.round(Number(num.replace(',', '.')) * 1e6);
  if (/^(k|nghìn|ngàn)/.test(unit)) return Math.round(Number(num.replace(',', '.')) * 1000);
  const value = Number(num.replace(/[.,]/g, ''));
  return unit || value >= 1000 ? value : undefined;
}

export function budgetLimit(question: string) {
  const text = question.toLowerCase();
  const amounts = /(dưới|nhỏ hơn|không quá|tối đa|ngân sách|kinh phí|<=|<)\s*(?:là\s*)?(\d+(?:[.,]\d+)*)\s*(triệu|nghìn|ngàn|đồng|vnđ|vnd|tr|củ|k|đ)?(?:\s*(rưỡi|\d))?(?![\p{L}\d])/gu;
  for (const [, word, n, u, extra] of text.matchAll(amounts)) {
    const price = priceValue(n, u);
    if (!price || !Number.isFinite(price)) continue;
    const fractional = extra && /^(tr|triệu|củ)$/.test(u) ? (extra === 'rưỡi' ? 5 : Number(extra)) * 100_000 : 0;
    return price + fractional - (['dưới', 'nhỏ hơn', '<'].includes(word) ? 1 : 0);
  }
  const cap = text.match(/(\d+(?:[.,]\d+)*)\s*(triệu|nghìn|ngàn|đồng|vnđ|vnd|tr|củ|k|đ)?\s*trở xuống/);
  return cap ? priceValue(cap[1], cap[2]) : undefined;
}

// Never re-index a model's CARD markers against a shorter array. Regenerate the
// short answer from checked catalog facts when any candidate was removed.
export function constrainReply(reply: ChatReply, limit: number, catalog: Product[]): ChatReply {
  const cards = reply.recommendedProducts ?? [];
  const valid = cards.flatMap(card => {
    const p = catalog.find(p => p.id === card.id);
    if (!p || !p.variants.some(v => v.stock > 0)) return [];
    const price = productPrice(p).amount;
    if (price <= 0 || price > limit) return [];
    return [{ ...card, minPrice: price, name: p.name, shopName: p.shopName }];
  });
  const hasOverprice = [...reply.reply.toLowerCase().matchAll(/(\d+(?:[.,]\d+)*)\s*(triệu|nghìn|ngàn|đồng|vnđ|vnd|tr|củ|k|đ)(?![\p{L}\d])/gu)]
    .some(match => {
      // Quoting the buyer's ceiling is not an offer at that price.
      const prefix = reply.reply.slice(0, match.index).toLowerCase();
      return !/(dưới|nhỏ hơn|<)\s*\**\s*$/.test(prefix) && (priceValue(match[1], match[2]) ?? 0) > limit;
    });
  if (!hasOverprice && valid.length === cards.length && valid.every((c,i) => c.minPrice === cards[i].minPrice)) return reply;
  return {
    recommendedProducts: valid,
    reply: valid.length
      ? 'Mình tìm được ' + valid.length + ' mẫu còn hàng trong ngân sách của bạn.\n\n' +
        valid.map((card, i) => '**' + card.name + '**\nGiá từ ' + vnd(card.minPrice) + ' tại ' + card.shopName + '\n[[CARD:' + (i + 1) + ']]').join('\n\n')
      : 'Mình chưa tìm được mẫu còn hàng trong ngân sách này. Bạn muốn đổi tiêu chí nào?',
    followUpPrompts: [],
  };
}
