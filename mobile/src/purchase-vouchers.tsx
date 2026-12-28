import { Ionicons } from '@expo/vector-icons';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { MotionPress as Pressable, Pulse } from './motion';
import { StyleSheet, Text, View } from 'react-native';
import { vnd, type Cart, type CartGroup, type Channel, type ShippingQuote } from './api';
import { evaluatePlatformVoucher, evaluateVoucher, findVoucher, summarizeCheckout } from './checkout-flow';
import { VoucherSheet } from './purchase-ui';
import { colors, confirmHaptic, styles } from './ui';
import { useShopVoucherWallet } from './voucher-wallet';

type Draft = { codes: Record<string, string>; platformCode?: string };
const emptyDraft: Draft = { codes: {} };

// The cart and its checkout share an in-memory draft. Buy-now has its own lifecycle.
export function usePurchaseVouchers(accountId: string | undefined, cart: Cart | undefined, groups: CartGroup[],
  quotes: ShippingQuote[] = [], channels: Record<string, Channel> = {}, buyNow = false) {
  const client = useQueryClient();
  const key = ['cart-vouchers', accountId];
  const shared = useQuery<Draft>({ queryKey: key, queryFn: skipToken, initialData: emptyDraft });
  const [direct, setDirect] = useState(emptyDraft);
  const [target, setTarget] = useState<{ shopId?: string }>();
  const { codes, platformCode } = buyNow ? direct : shared.data ?? emptyDraft;
  const offers = cart?.availablePlatformVouchers ?? [];
  const platform = platformCode ? findVoucher(offers, platformCode) : undefined;
  const totals = summarizeCheckout(groups, quotes, channels, codes, platform);
  const allocations = totals.shops.filter((shop) => shop.available).map((shop) => shop.eligibility);
  const shop = totals.shops.find((entry) => entry.shopId === target?.shopId);
  const saved = useShopVoucherWallet(shop ? accountId : undefined);
  const platformError = platformCode && !platform ? 'Mã đã chọn không còn khả dụng.' : totals.platform?.reason;
  const validVouchers = !platformError && !totals.shops.some((entry) => entry.voucher?.reason);
  const suggested = !platformCode && allocations.length ? offers.map((offer) => ({
    code: offer.code, discount: evaluatePlatformVoucher(offer, allocations).discount,
  })).filter((entry) => entry.discount > 0).sort((a, b) => b.discount - a.discount)[0] : undefined;
  const savings = totals.shopDiscount + (totals.platform?.discount ?? 0);

  useEffect(() => {
    if (buyNow || !cart || !accountId) return;
    const remaining = new Set(cart.shopGroups.map((group) => group.shopId));
    client.setQueryData<Draft>(['cart-vouchers', accountId], (draft) => {
      if (!draft || !remaining.size) return emptyDraft;
      if (Object.keys(draft.codes).every((id) => remaining.has(id))) return draft;
      return { ...draft, codes: Object.fromEntries(Object.entries(draft.codes).filter(([id]) => remaining.has(id))) };
    });
  }, [cart, accountId, client, buyNow]);

  function update(next: Draft) {
    if (buyNow) setDirect(next);
    else client.setQueryData(key, next);
  }

  function apply(code?: string) {
    if (shop) update({ platformCode, codes: { ...codes, [shop.shopId]: code ?? '' } });
    else if (target && !target.shopId) update({ codes, platformCode: code });
    if (code) confirmHaptic();
    setTarget(undefined);
  }

  const sheet = shop ? <VoucherSheet key={shop.shopId} shopName={shop.shopName} hasSelection={shop.available} offers={shop.availableVouchers ?? []}
    active={codes[shop.shopId]} saved={saved.data?.[shop.shopId]}
    evaluate={(offer) => evaluateVoucher(offer, shop.available ? shop.selectedSubtotal : 0)}
    onApply={apply} onClose={() => setTarget(undefined)} />
    : target && !target.shopId ? <VoucherSheet hasSelection={allocations.length > 0} offers={offers} active={platformCode}
      saved={offers.filter((offer) => offer.isClaimed).map((offer) => offer.code)}
      evaluate={(offer) => evaluatePlatformVoucher(offer, allocations)}
      onApply={apply} onClose={() => setTarget(undefined)} /> : null;

  return {
    codes, platformCode, platform, totals, savings, validVouchers, sheet, suggested,
    clear: () => update(emptyDraft),
    open: (shopId?: string) => setTarget({ shopId }),
    row: (disabled: boolean, shopId?: string) => {
      const entry = shopId ? totals.shops.find((candidate) => candidate.shopId === shopId) : undefined;
      const code = shopId ? codes[shopId] : platformCode;
      const error = shopId ? entry?.voucher?.reason : platformError;
      const discount = shopId ? entry?.voucher?.discount : totals.platform?.discount;
      const title = shopId ? 'Voucher của Shop' : 'MIXI Voucher';
      return <Pressable accessibilityRole="button" disabled={disabled}
        accessibilityLabel={[title, code, error || (discount ? 'Giảm ' + vnd(discount) : 'Chọn hoặc nhập mã')].filter(Boolean).join(', ')}
        onPress={() => setTarget({ shopId })} style={({ pressed }) => [s.voucher, pressed && styles.pressed]}>
        <View style={s.row}>
          <Pulse active={discount ?? 0} stamp><Ionicons name={discount ? 'ticket' : 'ticket-outline'} size={18} color={colors.blueDeep} /></Pulse>
          <Text style={s.title}>{title}</Text>
          <View style={s.end}>
            {discount ? <Text numberOfLines={1} style={s.discount}>−{vnd(discount)}</Text>
              : <Text numberOfLines={1} style={[s.hint, !!error && s.error]}>{error ? 'Chọn lại' : 'Chọn hoặc nhập mã'}</Text>}
            <Ionicons name="chevron-forward" size={14} color={colors.muted} />
          </View>
        </View>
        {!!code && <Text style={[s.code, !!error && s.error]}>{code}{error ? ' · ' + error : ''}</Text>}
      </Pressable>;
    },
  };
}

const s = StyleSheet.create({
  voucher: { paddingHorizontal: 12, minHeight: 46, paddingVertical: 10, justifyContent: 'center', gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { color: colors.ink, fontSize: 13.5, fontWeight: '500', flexShrink: 1 },
  end: { flexDirection: 'row', alignItems: 'center', gap: 3, flex: 1, justifyContent: 'flex-end' },
  hint: { color: colors.muted, fontSize: 12.5, flexShrink: 1 },
  discount: { fontSize: 12, color: colors.blueDeep, fontWeight: '600', paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 4, borderColor: colors.blue, borderWidth: StyleSheet.hairlineWidth, flexShrink: 1 },
  code: { color: colors.blueDeep, fontSize: 11.5, marginLeft: 25 },
  error: { color: colors.red },
});
