import { coverPhoto, productPrice, vnd, type ChatReply, type Product } from './api';
import { hasReviewEvidence } from './ai-shopping';
import { hasStock, normalizeName, score } from './browse';

const typeOf = (p: Product) => (p.categoryPath?.at(-1) || p.subCategory || '').trim();

export function comparisonQuestion(product: Product) {
  const kind = typeOf(product).toLocaleLowerCase('vi');
  return kind ? 'So sánh với mẫu ' + kind + ' cùng tầm giá trong shop' : 'So với các mẫu cùng tầm giá thì sao?';
}

// Only intercept the generic "similar item" question. Named pairs and photos go to the assistant.
export function isSimilarComparison(question: string, current: Product) {
  const q = normalizeName(question);
  return q === normalizeName(comparisonQuestion(current)) ||
    /^(?:so voi|so sanh voi) (?:cac )?(?:mau|san pham) (?:khac )?(?:cung tam gia|cung loai|tuong tu)(?: trong shop)?(?: thi sao)?$/.test(q);
}

export function nearestPeer(current: Product, products: Product[]) {
  const kind = normalizeName(typeOf(current));
  if (!kind) return undefined;
  const target = productPrice(current).amount;
  let candidate: Product | undefined;
  let distance = Infinity;
  for (const p of products) {
    if (p.id === current.id || p.shopId !== current.shopId || p.category !== current.category ||
      normalizeName(typeOf(p)) !== kind || !hasStock(p)) continue;
    const price = productPrice(p).amount;
    if (price > 0 && Math.abs(price - target) < distance) {
      candidate = p;
      distance = Math.abs(price - target);
    }
  }
  return candidate;
}

interface Comparison {
  products: Product[];
  aiVerdict?: string;
}

export async function compareShopProducts(
  current: Product, catalog: Product[], compare: (ids: string[]) => Promise<Comparison>,
): Promise<ChatReply> {
  const peer = nearestPeer(current, catalog);
  if (!peer) {
    const kind = typeOf(current).toLocaleLowerCase('vi');
    return {
      comparison: 'no-peer',
      reply: kind
        ? 'Shop chưa có mẫu **' + kind + '** khác còn hàng để so sánh. Bạn có thể xem thêm các mẫu cùng loại trên toàn sàn.'
        : 'Mình chưa xác định được loại sản phẩm. Bạn có thể tự chọn mẫu muốn so sánh.',
      recommendedProducts: [], followUpPrompts: ['Khách mua khen và chê điểm nào?', 'Mẫu này có những phân loại nào?'],
    };
  }

  const ids = [current.id, peer.id];
  const result = await compare(ids);
  const products = ids.map(id => {
    const product = result.products.find(p => p.id === id && p.shopId === current.shopId);
    if (!product) throw new Error('Chưa lấy được đúng hai mẫu. Hãy thử lại.');
    return product;
  });
  const recommendedProducts = products.map(p => ({
    id: p.id, name: p.name, shopName: p.shopName, minPrice: productPrice(p).amount, imageUrl: coverPhoto(p),
  }));
  const row = (title: string, value: (p: Product) => string) =>
    '| ' + [title, ...products.map(value)].join(' | ') + ' |';
  return {
    comparison: 'matched',
    recommendedProducts,
    reply: [
      'Đây là mẫu cùng loại còn hàng có giá gần nhất với mẫu bạn đang xem trong shop.',
      '[[CARD:1]][[CARD:2]]',
      '| Tiêu chí | [Mẫu đang xem](card:1) | [Mẫu cùng loại](card:2) |',
      '| --- | --- | --- |',
      row('Giá từ', p => vnd(productPrice(p).amount)),
      row('Điểm đánh giá', p => p.reviewSummary?.reviewCount && score(p) ? score(p).toFixed(2) + '/5' : 'Chưa có'),
      row('Lượt đánh giá', p => String(p.reviewSummary?.reviewCount ?? 0)),
      row('Phân loại còn hàng', p => String(p.variants.filter(v => v.stock > 0).length)),
      '', hasReviewEvidence(products) ? result.aiVerdict?.trim() ?? '' : 'Chưa đủ đánh giá để so sánh chất lượng hai mẫu.',
    ].join('\n').trim(),
    followUpPrompts: ['Khách mua khen và chê điểm nào?', 'Mẫu đang xem có ưu đãi gì?'],
  };
}
