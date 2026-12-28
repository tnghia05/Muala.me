import { vnd, type Address, type CartGroup, type Category, type Channel, type DealVoucher, type ShippingQuote } from './api';

export interface VoucherDecision {
  discount: number;
  reason?: string;
}

export interface VoucherGroup {
  shopId: string;
  subtotal: number;
  categories: Category[];
}

interface PlatformDecision extends VoucherDecision {
  perShop?: Record<string, number>;
}

export function normalizeVoucherCode(code: string) {
  return code.trim().toUpperCase();
}

export function findVoucher(vouchers: DealVoucher[] | undefined, code: string) {
  return vouchers?.find((offer) => normalizeVoucherCode(offer.code) === normalizeVoucherCode(code));
}

export function voucherExpired(voucher: DealVoucher, now = Date.now(), platform = false) {
  const end = (voucher.endsAt ?? voucher.expiresAt)?.trim();
  const expiry = end && /^\d{4}-\d{2}-\d{2}$/.test(end) && !platform ? end + 'T23:59:59+07:00' : end;
  return Boolean(expiry && Date.parse(expiry) < now);
}

export function evaluateVoucher(voucher: DealVoucher | undefined, subtotal: number, now = Date.now(), platform = false): VoucherDecision {
  if (!voucher || voucher.isActive === false) return { discount: 0, reason: 'Mã này không có trong các ưu đãi hiện dùng được.' };
  if (voucher.startsAt && Date.parse(voucher.startsAt) > now) return { discount: 0, reason: 'Voucher chưa bắt đầu.' };
  if (voucherExpired(voucher, now, platform)) return { discount: 0, reason: 'Voucher đã hết hạn.' };
  if (voucher.remainingUses != null && voucher.remainingUses <= 0) return { discount: 0, reason: 'Voucher đã hết lượt.' };
  if (subtotal < voucher.minOrderValue) {
    return { discount: 0, reason: 'Mua thêm ' + vnd(voucher.minOrderValue - subtotal) + ' để dùng mã.' };
  }
  const round = platform ? Math.floor : Math.round;
  const raw = voucher.discountType === 'FIXED' ? (platform ? voucher.discountValue : Math.round(voucher.discountValue)) : round(subtotal * voucher.discountValue / 100);
  const maxDiscount = voucher.maxDiscount ?? 0;
  const cap = voucher.discountType === 'PERCENT' && maxDiscount > 0 ? (platform ? maxDiscount : Math.round(maxDiscount)) : subtotal;
  const discount = Math.max(0, Math.min(subtotal, raw, cap));
  return discount > 0 ? { discount } : { discount: 0, reason: 'Đơn này chưa đủ điều kiện áp mã.' };
}

export function evaluatePlatformVoucher(voucher: DealVoucher | undefined, groups: VoucherGroup[], now = Date.now()): PlatformDecision {
  if (!voucher) return evaluateVoucher(undefined, 0, now);
  const categories = voucher.applicableCategories ?? [];
  const eligible = groups.filter((group) => group.subtotal > 0 &&
    (!categories.length || group.categories.some((category) => categories.includes(category))));
  const subtotal = eligible.reduce((sum, group) => sum + group.subtotal, 0);
  if (subtotal <= 0) return { discount: 0, reason: 'Voucher không áp dụng cho ngành hàng trong đơn này.' };
  const decision = evaluateVoucher(voucher, subtotal, now, true);
  if (!decision.discount) return decision;
  let requestedDiscount = decision.discount;
  if (voucher.remainingBudget != null) {
    if (voucher.remainingBudget <= 0) return { discount: 0, reason: 'Voucher đã hết ngân sách ưu đãi.' };
    const funding = voucher.fundingType === 'PLATFORM_100' ? 100 : Math.max(0, Math.min(100, voucher.platformSharePct ?? 50));
    if (funding > 0 && Math.round(requestedDiscount * funding / 100) > voucher.remainingBudget) {
      requestedDiscount = Math.floor(voucher.remainingBudget * 100 / funding);
    }
  }
  let allocated = 0;
  const perShop = Object.fromEntries(eligible.map(({ shopId, subtotal: shopSubtotal }, index) => {
    const share = index === eligible.length - 1 ? requestedDiscount - allocated : Math.floor(requestedDiscount * shopSubtotal / subtotal);
    const amount = Math.min(share, shopSubtotal);
    allocated += amount;
    return [shopId, amount];
  }));
  return allocated > 0 ? { discount: allocated, perShop } : { discount: 0, reason: 'Đơn này chưa đủ điều kiện áp mã.' };
}

export function shippingDestination(address: Address) {
  return { province: address.province.trim(), addressLine: address.addressLine.trim(), lat: address.lat ?? null, lng: address.lng ?? null };
}

export function canOrderFromShop(group: CartGroup) {
  return group.items.some((item) => item.selected) && group.items.every((item) => !item.selected || item.isAvailable);
}

export function shippingOption(quote: ShippingQuote | undefined, channel: Channel) {
  const option = quote?.channels[channel];
  if (!option?.eligible || option.fee == null || !Number.isFinite(option.fee) || option.fee < 0) return;
  return { channel, ...option, fee: option.fee };
}

export function resolveShipping(quote?: ShippingQuote, selected: Channel = 'STANDARD') {
  return shippingOption(quote, selected) ?? shippingOption(quote, 'STANDARD');
}

export function summarizeCheckout(
  groups: CartGroup[],
  quotes: ShippingQuote[],
  channels: Record<string, Channel>,
  shopCodes: Record<string, string>,
  platformVoucher?: DealVoucher,
  now = Date.now(),
) {
  const quotesByShop = new Map(quotes.map((quote) => [quote.shopId, quote]));
  const shops = groups.map((group) => {
    const selectedItems = group.items.filter((item) => item.selected);
    const available = canOrderFromShop(group);
    const shopCode = available ? shopCodes[group.shopId] : undefined;
    const voucher = shopCode
      ? evaluateVoucher(findVoucher(group.availableVouchers, shopCode), group.selectedSubtotal, now)
      : undefined;
    return {
      ...group,
      available,
      selectedItems,
      voucher,
      shipping: available ? resolveShipping(quotesByShop.get(group.shopId), channels[group.shopId]) : undefined,
      eligibility: {
        shopId: group.shopId,
        subtotal: Math.max(0, group.selectedSubtotal - (voucher?.discount ?? 0)),
        categories: selectedItems.flatMap((item) => item.category ? [item.category] : []),
      },
    };
  });
  const eligible = shops.filter((shop) => shop.available);
  const subtotal = eligible.reduce((sum, shop) => sum + shop.selectedSubtotal, 0);
  const shippingFee = eligible.reduce((sum, shop) => sum + (shop.shipping?.fee ?? 0), 0);
  const shopDiscount = eligible.reduce((sum, shop) => sum + (shop.voucher?.discount ?? 0), 0);
  const platform = platformVoucher
    ? evaluatePlatformVoucher(platformVoucher, eligible.map((shop) => shop.eligibility), now)
    : undefined;
  const ready = eligible.length > 0 && eligible.every((shop) => Boolean(shop.shipping));
  return {
    shops, subtotal, shippingFee, shopDiscount, platform, ready,
    total: subtotal + shippingFee - shopDiscount - (platform?.discount ?? 0),
  };
}

export function checkoutTerms(summary: ReturnType<typeof summarizeCheckout>) {
  return JSON.stringify(summary.shops.map((shop) => ({
    shopId: shop.shopId,
    available: shop.available,
    items: shop.selectedItems.map(({ variantId, quantity, unitSellingPrice }) => ({ variantId, quantity, unitSellingPrice })),
    shipping: shop.shipping ? { channel: shop.shipping.channel, fee: shop.shipping.fee } : null,
    shopDiscount: shop.voucher?.discount ?? 0,
    platformDiscount: summary.platform?.perShop?.[shop.shopId] ?? 0,
  })));
}

export function previousCheckoutKey(raw: string | null, signature: string) {
  if (!raw) return undefined;
  try {
    const pending = JSON.parse(raw) as { signature?: unknown; key?: unknown } | null;
    if (pending?.signature === signature && typeof pending.key === 'string' && /^mobile-[\da-f-]{36}$/i.test(pending.key)) {
      return pending.key;
    }
  } catch {
    return undefined;
  }
}
