const productionApiBase = 'https://api.muala.me/api/v1';
export const apiBase: string = (process.env.EXPO_PUBLIC_API_BASE_URL || productionApiBase).replace(/\/+$/, '');
export const aiBase = (process.env.EXPO_PUBLIC_AI_BASE_URL || apiBase + '/ai').replace(/\/+$/, '');

const storageScope = apiBase === productionApiBase
  ? ''
  : '.api-' + apiBase.replace(/[^a-zA-Z0-9.-]/g, (character) => '_' + character.charCodeAt(0).toString(16) + '_');

export function mobileStorageKey(key: string) {
  return key + storageScope;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const unauthorizedListeners = new Set<(token: string) => void>();

export function listenForUnauthorized(listener: (token: string) => void) {
  unauthorizedListeners.add(listener);
  return () => { unauthorizedListeners.delete(listener); };
}

export type Category = 'FASHION' | 'LIPSTICK' | 'SKINCARE';

export interface Variant {
  id: string;
  skuCode: string;
  sellingPrice: number;
  stock: number;
  attributes?: Record<string, string>;
  imageUrl?: string | null;
}

interface ActiveCampaignDeal {
  campaignBadge: string;
  campaignPrice: number;
  remainingQuota: number;
  endsAt: string;
}

export interface ProductSpecification {
  name: string;
  value: string;
}

export interface Product {
  id: string;
  name: string;
  brand?: string;
  shopId: string;
  shopSlug?: string;
  shopName: string;
  category: Category;
  targetGender?: 'MALE' | 'FEMALE' | 'UNISEX';
  subCategory?: string;
  categoryPath?: string[];
  description?: string;
  specifications?: ProductSpecification[];
  weightGrams?: number;
  images?: Array<string | { url?: string; imageUrl?: string }>;
  imageUrl?: string | null;
  policyAndPromotions?: string;
  variants: Variant[];
  reviewSummary?: ReviewSummary;
  activeCampaignDeal?: ActiveCampaignDeal | null;
}

export interface DealVoucher {
  id?: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number | null;
  expiresAt?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  applicableCategories?: Category[];
  remainingUses?: number;
  remainingBudget?: number | null;
  fundingType?: string;
  platformSharePct?: number;
  isClaimed?: boolean;
  isActive?: boolean;
}

export interface Address {
  recipientName: string;
  phone: string;
  province: string;
  addressLine: string;
  streetAddress?: string;
  district?: string;
  ward?: string;
  lat?: number | null;
  lng?: number | null;
  label?: 'HOME' | 'OFFICE' | 'OTHER';
  isDefault?: boolean;
}

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  role: 'BUYER' | 'SELLER' | 'ADMIN';
  phone?: string | null;
  avatarUrl?: string | null;
  gender?: 'MALE' | 'FEMALE' | 'OTHER' | null;
  dateOfBirth?: string | null;
  addresses?: Address[];
}

export interface Session {
  accessToken: string;
  user: Profile;
}

export interface ItemKey {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface CartItem extends ItemKey {
  category?: Category;
  productName: string;
  imageUrl?: string | null;
  attributes?: Record<string, string>;
  selected: boolean;
  isAvailable: boolean;
  unavailableReason?: string | null;
  unitSellingPrice: number;
  originalUnitPrice?: number | null;
  campaignBadge?: string | null;
  currentStock: number;
  lineTotal: number;
}

export interface CartGroup {
  shopId: string;
  shopName: string;
  selectedSubtotal: number;
  selectedWeightGrams: number;
  availableVouchers?: DealVoucher[];
  items: CartItem[];
}

export interface Cart {
  shopGroups: CartGroup[];
  availablePlatformVouchers?: DealVoucher[];
  selectedGoodsSubtotal: number;
  selectedItemCount: number;
}

export type Channel = 'STANDARD' | 'EXPRESS_2H';
export type Payment = 'COD' | 'SEPAY_SANDBOX' | 'VNPAY_SANDBOX';
export type OrderStatus = 'PENDING_CONFIRM' | 'CONFIRMED' | 'SHIPPING' | 'COMPLETED' | 'CANCELLED';

export interface ShippingQuote {
  shopId: string;
  distanceKm: number;
  routeDistanceKm?: number;
  routeGeometrySource?: 'GOONG' | 'GRAPHHOPPER' | 'ESTIMATE';
  routePolyline?: string;
  channels: Record<Channel, { eligible: boolean; label: string; fee: number | null; estimatedDays?: string; ineligibleReason?: string }>;
}

export interface OrderItem extends ItemKey {
  productName: string;
  orderItemId: string;
  imageUrl?: string | null;
  attributes?: Record<string, string>;
  unitSellingPrice: number;
  isReviewed?: boolean;
}

export interface Order {
  id: string;
  orderCode: string;
  checkoutSessionId: string;
  shopName: string;
  grandTotal: number;
  goodsSubtotal?: number;
  shippingFee?: number;
  voucherDiscount?: number;
  platformVoucherDiscount?: number;
  shippingAddress?: { fullName: string; phone: string; addressLine: string; province: string };
  paymentMethod: Payment;
  paymentStatus: 'UNPAID' | 'PAID' | 'FAILED';
  orderStatus: OrderStatus;
  shippingChannel: Channel;
  routePolyline?: string;
  distanceKm?: number;
  createdAt: string;
  confirmedAt?: string | null;
  shippedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  items: OrderItem[];
}

export interface Checkout {
  checkoutSession: {
    id: string;
    totalPayableAmount: number;
    paymentStatus: Order['paymentStatus'];
    paymentMethod: Payment;
  };
  orders: Order[];
  failedShops: { shopId: string; shopName: string; reason: string }[];
  paymentUrl: string | null;
  sepayCheckout?: { url: string; fields: Record<string, string> };
}

export interface ReviewPoint {
  title: string;
  detail?: string;
  mentionCount?: number;
  aspect?: string;
  filterKeyword?: string;
}

export interface ReviewDigest {
  sourceReviewCount?: number;
  isLowSample?: boolean;
  overview?: string;
  pros?: ReviewPoint[];
  cons?: ReviewPoint[];
  selectionAdvice?: { label?: string; headline?: string; tips?: string[] } | null;
  verdict?: { buyIf?: string[]; considerIf?: string[] } | null;
}

export interface ReviewAspect {
  aspect: string;
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
}

export interface Review {
  skuCode?: string;
  createdAt?: string;
  viewerHasVoted?: boolean;
  id: string;
  orderId?: string;
  orderItemId?: string;
  productId?: string;
  revision?: number;
  aiSummary?: { status?: string; aspects?: ReviewAspect[]; isSuspicious?: boolean };
  rating: number;
  content: string;
  buyerDisplayName?: string;
  isVerifiedPurchase?: boolean;
  helpfulCount?: number;
  editCount?: number;
  sellerReply?: { publishedText?: string | null; repliedAt?: string } | string | null;
}

export interface ReviewSummary {
  updatedAt?: string;
  aiDigest?: ReviewDigest | null;
  avgRating: number;
  rawAvgRating?: number;
  trustWeightedRating?: number;
  trustScorePercent?: number;
  reviewCount: number;
  verifiedReviewCount?: number;
  suspiciousReviewCount?: number;
  aspectScores?: Record<string, { positive: number; neutral: number; negative: number }>;
  wilsonAspectScores?: Record<string, { wilsonScore: number; positive: number; neutral: number; negative: number }>;
  skuShield?: { status: string; title?: string; message?: string };
  skuShieldHint?: string | null;
}

export interface ChatCard {
  id: string;
  name: string;
  shopName: string;
  imageUrl?: string;
  minPrice: number;
}

export interface TryOnResult {
  imageUrl?: string;
  imageBase64?: string;
  imageDataUrl?: string;
  mimeType?: string;
  description?: string;
  message?: string;
  stylistNote?: string;
  sizeRecommendation?: string;
  disclaimer?: string;
  mode?: 'OUTFIT' | 'COMPARE_AB' | 'PERSONAL';
  products?: ChatCard[];
  images?: Array<{ imageUrl?: string; imageBase64?: string; imageDataUrl?: string; mimeType?: string }>;
}

export interface ChatReply {
  comparison?: 'no-peer' | 'matched';
  reply: string;
  recommendedProducts: ChatCard[];
  followUpPrompts: string[];
  citations?: string[];
  compareHighlights?: string[];
  virtualTryOn?: TryOnResult | null;
}

const currencyFormat = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
export const vnd = (amount: number) => currencyFormat.format(amount);
export const segment = encodeURIComponent;

function photoUrl(entry: NonNullable<Product['images']>[number]) {
  return typeof entry === 'string' ? entry : entry.url || entry.imageUrl;
}

export function coverPhoto(product: Product): string | undefined {
  if (product.imageUrl) return product.imageUrl;
  for (const entry of product.images ?? []) {
    const url = photoUrl(entry);
    if (url) return url;
  }
  return product.variants.find((variant) => variant.imageUrl)?.imageUrl || undefined;
}

export function photoUrls(product: Product): string[] {
  const images = (product.images ?? []).map(photoUrl);
  return [...new Set([product.imageUrl, ...images, ...product.variants.map((item) => item.imageUrl)].filter((url): url is string => Boolean(url)))];
}

export function productPrice(product: Product, variant?: Variant, quantity = 1) {
  const option = variant ?? product.variants.reduce<Variant | undefined>((current, option) => {
    if (!current) return option;
    const available = option.stock > 0;
    if (available !== (current.stock > 0)) return available ? option : current;
    return option.sellingPrice < current.sellingPrice ? option : current;
  }, undefined);
  const amount = option?.sellingPrice ?? 0;
  const deal = product.activeCampaignDeal;
  if (option && deal && Date.parse(deal.endsAt) >= Date.now() && quantity <= option.stock
    && quantity <= deal.remainingQuota && amount > 0 && deal.campaignPrice < amount) {
    return { amount: deal.campaignPrice, original: amount, badge: deal.campaignBadge || 'Ưu đãi' };
  }
  return { amount, original: null, badge: null };
}

export function queryString(fields: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const query = params.toString();
  return query ? '?' + query : '';
}

interface RequestOptions {
  token?: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  data?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  base?: string;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener('abort', abort, { once: true });
  if (options.signal?.aborted) abort();
  const timer = setTimeout(abort, options.timeoutMs ?? 18_000);

  try {
    const multipart = options.data instanceof FormData;
    const base = options.base ?? apiBase;
    const response = await fetch(base + path, {
      method: options.method ?? (options.data === undefined ? 'GET' : 'POST'),
      headers: {
        Accept: 'application/json',
        ...(multipart || options.data === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}),
      },
      signal: controller.signal,
      body: multipart ? options.data as FormData : options.data === undefined ? undefined : JSON.stringify(options.data),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401 && options.token && base === apiBase && !options.signal?.aborted) {
        if (path === '/auth/change-password') {
          // This endpoint also returns 401 for an incorrect current password.
          void api<Profile>('/auth/me', { token: options.token }).catch(() => undefined);
        } else {
          for (const listener of unauthorizedListeners) listener(options.token);
        }
      }
      const details = payload?.message ?? payload?.detail;
      throw new ApiError(typeof details === 'string' ? details : 'Không thể hoàn tất yêu cầu. (' + response.status + ')', response.status);
    }
    return payload as T;
  } catch (error) {
    if (controller.signal.aborted && !options.signal?.aborted) {
      throw new Error('Kết nối mất quá nhiều thời gian. Hãy thử lại.');
    }
    if (error instanceof TypeError) throw new Error('Chưa kết nối được với Muala. Hãy kiểm tra mạng.');
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}

export function webAsset(path?: string | null) {
  if (!path) return undefined;
  if (path.startsWith('https://') || path.startsWith('http://')) return path;
  if (path.startsWith('/')) return 'https://muala.me' + path;
  return undefined;
}
