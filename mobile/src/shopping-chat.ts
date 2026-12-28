import { fetch as expoFetch } from 'expo/fetch';
import { readChatStream } from './chat-stream';
import { appendImage } from './media';
import type { ImagePickerAsset } from 'expo-image-picker';
import { questionFields } from './chat-context';
import { compareShopProducts, isSimilarComparison } from './chat-comparison';
import { aiBase, api, segment, type Product, type ChatReply } from './api';
import { budgetLimit, constrainReply, stockAnswer, stockQuestion } from './ai-shopping';

interface ShoppingQuestion {
  signal?: AbortSignal;
  recentProductId?: string;
  question: string;
  sessionId: string;
  product?: Product;
  shopId?: string;
  photo?: ImagePickerAsset;
  onProgress?: (label: string) => void;
  onPreview?: (text: string) => void;
}

async function streamQuestion(fields: ReturnType<typeof questionFields>, onProgress?: ShoppingQuestion['onProgress'], onPreview?: ShoppingQuestion['onPreview'], signal?: AbortSignal) {
  const data = { ...fields, role: 'BUYER' };
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  const timer = setTimeout(() => controller.abort(), 80_000);
  try {
    const response = await expoFetch(aiBase + '/harness/chat/stream', {
      method: 'POST',
      headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: controller.signal,
    });
    // Only retry via the older endpoint if the server does not implement streaming.
    if ([404, 405, 501].includes(response.status)) {
      return api<ChatReply>('/harness/chat', { base: aiBase, data, signal, timeoutMs: 35_000 });
    }
    if (!response.ok || !response.body) throw new Error('Không thể kết nối với MIXI. Bạn thử lại nhé.');
    return await readChatStream(response.body, onProgress, onPreview);
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Kết nối mất quá nhiều thời gian. Hãy thử lại.');
    if (error instanceof TypeError) throw new Error('Chưa kết nối được với Muala. Hãy kiểm tra mạng.');
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function sendShoppingQuestion({ signal, recentProductId, question, sessionId, product, shopId, photo, onProgress, onPreview }: ShoppingQuestion): Promise<ChatReply> {
  const limit = budgetLimit(question);
  const forStock = product?.id ?? recentProductId;
  if (!photo && forStock && limit == null && stockQuestion(question)) {
    onProgress?.('Đang kiểm tra từng phân loại còn hàng…');
    const latest = await api<Product>('/catalog/products/' + segment(forStock), { signal });
    if (!shopId || latest.shopId === shopId) return stockAnswer(latest);
  }
  if (!photo && product && limit == null && isSimilarComparison(question, product)) {
    onProgress?.('Đang chọn sản phẩm cùng tầm giá để so sánh…');
    const shop = await api<{ products: Product[] }>('/catalog/shops/' + segment(product.shopSlug || product.shopId), { signal });
    return compareShopProducts(product, shop.products, productIds =>
      api('/catalog/compare', { signal, data: { productIds }, timeoutMs: 40_000 }));
  }
  const payload = questionFields(question, sessionId, product?.shopId ?? shopId, product?.id);

  let result: ChatReply;
  if (photo) {
    const form = new FormData();
    for (const [name, value] of Object.entries(payload)) form.append(name, value);
    appendImage(form, 'image', photo);
    result = await api<ChatReply>('/harness/visual-chat', { base: aiBase, data: form, timeoutMs: 65_000, signal });
  } else {
    result = await streamQuestion(payload, onProgress, limit == null ? onPreview : undefined, signal);
  }
  if (limit == null) return result;
  onProgress?.('Đang đối chiếu giá và tồn kho…');
  const catalog = await Promise.all((result.recommendedProducts ?? []).map(card =>
    api<Product>('/catalog/products/' + segment(card.id), { signal })));
  return constrainReply(result, limit, catalog);
}

export function formatShoppingReply(text: string) {
  return text
    .replace(/\[\[CARD\s*:\s*\d+\]\]/gi, '')
    .replace(/\[([^\]]+)\]\(card:\d+\)/gi, '$1')
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
