import { Ionicons } from '@expo/vector-icons';
import { Skeleton } from '../src/skeleton';
import { MotionPress as Pressable, RollingText } from '../src/motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { validAddress } from '../src/address';
import { api, ApiError, mobileStorageKey, queryString, vnd, type Address, type Cart, type CartGroup, type Channel, type Checkout, type Payment, type Profile, type ShippingQuote } from '../src/api';
import { canOrderFromShop, checkoutTerms, findVoucher, previousCheckoutKey, shippingDestination, shippingOption, summarizeCheckout } from '../src/checkout-flow';
import { AddressSheet, OrderBreakdown, PaymentBrandLogo } from '../src/purchase-ui';
import { RoutePreview } from '../src/route';
import { useBuyerAction } from '../src/session';
import { Button, Card, colors, confirmHaptic, Empty, Loading, Notice, Page, styles } from '../src/ui';
import { usePurchaseVouchers } from '../src/purchase-vouchers';
import { vnPayCheckoutUrl } from '../src/vnpay';

const deliveryChannels: Channel[] = ['STANDARD', 'EXPRESS_2H'];
const emptyQuotes: ShippingQuote[] = [];

function deliveryOptions(shipment?: ShippingQuote) {
  return deliveryChannels.flatMap((channel) => {
    const option = shippingOption(shipment, channel);
    return option ? [option] : [];
  });
}

function selectedGroups(cart?: Cart) {
  return (cart?.shopGroups ?? []).filter((shop) => shop.items.some((item) => item.selected));
}

function shippingRequest(groups: CartGroup[], address?: Address) {
  return {
    destinationAddress: address ? shippingDestination(address) : undefined,
    shopItems: groups.filter(canOrderFromShop).map((shop) => ({ shopId: shop.shopId, totalWeightGrams: shop.selectedWeightGrams })),
  };
}

export default function CheckoutScreen() {
  const params = useLocalSearchParams<{ productId?: string; variantId?: string; quantity?: string }>();
  const buyer = useBuyerAction();
  const group = params.productId && params.variantId ? {
    productId: params.productId,
    variantId: params.variantId,
    quantity: Math.max(1, Math.floor(Number(params.quantity) || 1)),
  } : undefined;
  if (buyer.loading) return <Page><Loading /></Page>;
  if (!buyer.token) return <Page><Empty title={buyer.expired ? 'Phiên đăng nhập đã hết hạn' : 'Đăng nhập để thanh toán'} icon="lock-closed-outline"
    action={<Button title={buyer.expired ? 'Đăng nhập lại' : 'Đăng nhập'}
      onPress={() => buyer.requireToken('/checkout' + (group ? queryString(group) : ''))} />} /></Page>;
  return <BuyerCheckout key={buyer.accountId} group={group} />;
}

function BuyerCheckout({ group }: { group?: { productId: string; variantId: string; quantity: number } }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const buyer = useBuyerAction();
  const client = useQueryClient();
  const [selectedAddress, setSelectedAddress] = useState<Address>();
  const [addressOpen, setAddressOpen] = useState(false);
  const [channels, setChannels] = useState<Record<string, Channel>>({});
  const [routeShop, setRouteShop] = useState<string>();
  const [method, setMethod] = useState<Payment>('COD');
  const [result, setResult] = useState<Checkout>();
  const submitting = useRef(false);

  const profile = useQuery({
    queryKey: ['profile', buyer.accountId], enabled: Boolean(buyer.token),
    queryFn: ({ signal }) => api<Profile>('/auth/me', { token: buyer.token, signal }),
  });
  const savedAddresses = profile.data?.addresses ?? [];
  const defaultAddress = savedAddresses.find((address) => address.isDefault && validAddress(address));
  const address = selectedAddress ?? defaultAddress;
  const cart = useQuery({
    queryKey: group ? ['checkout-cart', buyer.accountId, group] : ['cart', buyer.accountId],
    enabled: Boolean(buyer.token),
    queryFn: ({ signal }) => api<Cart>(group ? '/cart/buy-now' + queryString(group) : '/cart', { token: buyer.token, signal }),
    refetchOnMount: 'always',
  });
  const methods = useQuery({
    queryKey: ['checkout-methods', buyer.accountId], enabled: Boolean(buyer.token),
    queryFn: ({ signal }) => api<{ sepaySandbox: boolean }>('/orders/checkout-payment-methods', { token: buyer.token, signal }),
  });
  const groups = selectedGroups(cart.data);
  const quoteRequest = shippingRequest(groups, address);
  const quote = useQuery({
    queryKey: ['quote', buyer.accountId, quoteRequest],
    enabled: Boolean(address && quoteRequest.shopItems.length && !result),
    queryFn: ({ signal }) => api<{ quotes: ShippingQuote[] }>('/shipping/quote', { data: quoteRequest, signal }),
  });
  const quotes = quote.data?.quotes ?? emptyQuotes;
  const vouchers = usePurchaseVouchers(buyer.accountId, cart.data, groups, quotes, channels, !!group);
  const { codes, platformCode, platform, totals, savings, validVouchers } = vouchers;
  const enabledMethod = method !== 'SEPAY_SANDBOX' || Boolean(methods.data?.sepaySandbox);
  const ready = Boolean(address && totals.ready && !quote.isError);
  const order = useMutation({
    mutationFn: async () => {
      if (!address || !buyer.token || !buyer.accountId || !ready || !enabledMethod) {
        throw new Error('Kiểm tra địa chỉ và phí giao hàng trước khi đặt hàng.');
      }

      const latest = summarizeCheckout(groups, quotes, channels, codes, platform);
      if (latest.shops.some((shop) => shop.voucher?.reason) || (platformCode && !latest.platform?.discount)) {
        throw new Error('Voucher đã thay đổi. Kiểm tra lại mã trước khi đặt hàng.');
      }
      const refreshedCart = await cart.refetch({ throwOnError: true, cancelRefetch: false });
      const newGroups = selectedGroups(refreshedCart.data);
      const request = shippingRequest(newGroups, address);
      const newQuotes = request.shopItems.length ? (await client.fetchQuery({
        queryKey: ['quote', buyer.accountId, request],
        staleTime: 0,
        queryFn: ({ signal }) => api<{ quotes: ShippingQuote[] }>('/shipping/quote', { data: request, signal }),
      })).quotes : [];
      const newPlatform = platformCode ? findVoucher(refreshedCart.data?.availablePlatformVouchers, platformCode) : undefined;
      const refreshed = summarizeCheckout(newGroups, newQuotes, channels, codes, newPlatform);
      if (checkoutTerms(totals) !== checkoutTerms(refreshed) || !refreshed.ready) {
        throw new Error('Giỏ hàng, ưu đãi hoặc phí giao hàng đã thay đổi. Kiểm tra tổng tiền mới trước khi đặt hàng.');
      }

      const sorted = [...latest.shops].sort((left, right) => left.shopId.localeCompare(right.shopId));
      const expectedCartItems = sorted.flatMap((shop) => shop.selectedItems.map(({ variantId, quantity }) => ({ variantId, quantity })))
        .sort((left, right) => left.variantId.localeCompare(right.variantId));
      const payload = {
        paymentMethod: method,
        shippingAddress: {
          fullName: address.recipientName.trim(),
          phone: address.phone.replace(/[ .-]/g, ''),
          ...shippingDestination(address),
        },
        shopChannels: Object.fromEntries(sorted.flatMap((shop) => shop.shipping ? [[shop.shopId, shop.shipping.channel]] : [])),
        shopVouchers: Object.fromEntries(sorted.filter((shop) => shop.voucher?.discount).map((shop) => [shop.shopId, codes[shop.shopId]])),
        platformVoucherCode: platformCode,
        buyNow: group,
        expectedCartItems: group ? undefined : expectedCartItems,
      };

      const storageKey = mobileStorageKey('muala.pending-checkout.' + buyer.accountId);
      const signature = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify(payload));
      const previous = await SecureStore.getItemAsync(storageKey);
      const idempotencyKey = previousCheckoutKey(previous, signature) ?? 'mobile-' + Crypto.randomUUID();
      await SecureStore.setItemAsync(storageKey, JSON.stringify({ signature, key: idempotencyKey }));
      const created = await api<Checkout>('/orders/checkout', { token: buyer.token, data: { ...payload, idempotencyKey }, timeoutMs: 30_000 });
      await SecureStore.deleteItemAsync(storageKey).catch(() => undefined);
      return created;
    },
    onSuccess: (created) => {
      if (created.orders.length) {
        vouchers.clear();
        confirmHaptic();
      }
      void client.invalidateQueries({ queryKey: ['cart', buyer.accountId] });
      void client.invalidateQueries({ queryKey: ['checkout-cart', buyer.accountId] });
      void client.invalidateQueries({ queryKey: ['orders', buyer.accountId] });
      if (created.checkoutSession.paymentMethod === 'SEPAY_SANDBOX' && created.orders.length && !created.failedShops.length) {
        router.replace({ pathname: '/payment/[id]', params: { id: created.checkoutSession.id } });
        return;
      }
      setResult(created);
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 409 || error.status === 400)) void cart.refetch();
    },
    onSettled: () => { submitting.current = false; },
  });

  const openVnPay = useMutation({
    mutationFn: async (checkout: Checkout) => {
      const url = vnPayCheckoutUrl(checkout.paymentUrl);
      await WebBrowser.openBrowserAsync(url, { createTask: false, dismissButtonStyle: 'close', toolbarColor: colors.navy });
    },
    onSuccess: (_, checkout) => {
      const firstOrder = checkout.orders[0];
      if (firstOrder) router.replace({ pathname: '/orders', params: { focusOrder: firstOrder.id } });
    },
  });

  function placeOrder() {
    if (submitting.current || !ready || !validVouchers || !enabledMethod) return;
    submitting.current = true;
    order.mutate();
  }

  function chooseAddress(next: Address) {
    order.reset();
    setSelectedAddress(next);
    setChannels({});
    setRouteShop(undefined);
    setAddressOpen(false);
  }

  if (cart.isPending) return <Page><Skeleton /></Page>;

  if (result) {
    const method = result.checkoutSession.paymentMethod;
    const online = method !== 'COD';
    const pending = online && result.checkoutSession.paymentStatus !== 'PAID';
    const created = result.orders.length > 0;
    const firstOrder = result.orders[0];
    return <Page>
      <View style={checkout.receipt}>
        <Ionicons name={created ? 'checkmark-circle' : 'alert-circle'} size={44} color={colors.paper} />
        <Text accessibilityRole="header" style={checkout.receiptTitle}>{created ? 'Đã tạo ' + result.orders.length + ' đơn hàng' : 'Đơn hàng chưa được tạo'}</Text>
        {created && <Text style={checkout.receiptText}>{pending ? 'Tổng cần thanh toán' : 'Tổng đơn hàng'} · {vnd(result.checkoutSession.totalPayableAmount)}</Text>}
      </View>
      {result.orders.map((item) => <Card key={item.id}>
        <View style={styles.between}>
          <View style={styles.flex}><Text style={styles.sectionTitle}>{item.shopName}</Text><Text style={styles.muted}>{item.orderCode}</Text></View>
          <Text style={styles.price}>{vnd(item.grandTotal)}</Text>
        </View>
        <Text style={styles.muted}>{item.paymentMethod === 'COD' ? 'Thanh toán khi nhận hàng' : 'Thanh toán trực tuyến'}</Text>
        <OrderBreakdown order={item} />
      </Card>)}
      {result.failedShops.map((shop) => <Notice key={shop.shopId} error={shop.shopName + ' · ' + shop.reason} />)}
      {created && pending && method === 'SEPAY_SANDBOX' && <Button title="Tiếp tục thanh toán SePay"
        onPress={() => router.replace({ pathname: '/payment/[id]', params: { id: result.checkoutSession.id } })} />}
      {created && pending && method === 'VNPAY_SANDBOX' && <>
        <Notice error={openVnPay.error} />
        <Button title="Mở cổng thanh toán VNPay" icon="card-outline" busy={openVnPay.isPending}
          onPress={() => openVnPay.mutate(result)} />
      </>}
      <Button title={created ? 'Theo dõi đơn hàng' : 'Quay về giỏ hàng'} tone={created && pending ? 'quiet' : 'main'}
        disabled={openVnPay.isPending} onPress={() => {
        if (firstOrder) router.replace({ pathname: '/orders', params: { focusOrder: firstOrder.id } });
        else router.replace('/cart');
      }} />
    </Page>;
  }

  const paymentOptions: { id: Payment; label: string; icon: 'cash-outline' | 'qr-code-outline' | 'card-outline' }[] = [
    { id: 'COD', label: 'Thanh toán khi nhận hàng', icon: 'cash-outline' },
  ];
  if (methods.data?.sepaySandbox) paymentOptions.push({ id: 'SEPAY_SANDBOX', label: 'SePay · Chuyển khoản QR', icon: 'qr-code-outline' });
  if (process.env.EXPO_PUBLIC_VNPAY_SANDBOX === 'true') paymentOptions.push({ id: 'VNPAY_SANDBOX', label: 'VNPay Sandbox', icon: 'card-outline' });

  const amount = ready ? totals.total : totals.subtotal - savings;
  const canPlace = ready && validVouchers && enabledMethod && !order.isPending && !cart.isError;
  const addressNeeded = !address && totals.shops.some((shop) => shop.available);
  const buttonTitle = addressNeeded ? 'Chọn địa chỉ' : 'Đặt hàng';

  return <Page scroll={false}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={checkout.body}
      stickyHeaderIndices={address && groups.length ? [0] : undefined}>
      {!!groups.length && <View style={checkout.addressWrap}>
        <Pressable disabled={order.isPending} accessibilityRole="button"
          accessibilityLabel={address ? 'Thay đổi địa chỉ nhận hàng' : 'Chọn địa chỉ nhận hàng'}
          onPress={() => setAddressOpen(true)} style={({ pressed }) => [checkout.address, pressed && styles.pressed]}>
          <Ionicons name="location" size={19} color={colors.blue} />
          <View style={[styles.flex, checkout.addressCopy]}>
            {address ? <>
              <View style={styles.wrap}>
                <Text style={checkout.title}>{address.recipientName}</Text>
                <Text style={checkout.subtle}>{address.phone}</Text>
              </View>
              <Text style={checkout.addressText} numberOfLines={2}>{address.addressLine}, {address.province}</Text>
            </> : <>
              <Text style={checkout.title}>Chọn địa chỉ nhận hàng</Text>
              <Text style={checkout.subtle}>Xem phí và thời gian giao hàng</Text>
            </>}
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </Pressable>
        <View style={checkout.postmark} pointerEvents="none">
          {Array.from({ length: 32 }, (_, i) => <View key={i} style={[checkout.stripe, i % 2 === 1 && checkout.altStripe]} />)}
        </View>
      </View>}
      <Notice error={cart.error} retry={cart.isError ? () => void cart.refetch() : undefined} />
      {!cart.isError && !groups.length && <>
        <Notice error={order.error} />
        <Empty title="Chưa chọn sản phẩm để thanh toán"
          action={order.isError ? <Button title="Kiểm tra trong Đơn mua" tone="quiet" onPress={() => router.replace('/orders')} />
            : <Button title="Về giỏ hàng" tone="quiet" onPress={() => router.replace('/cart')} />} />
      </>}
      {!!groups.length && <>
        <Notice error={profile.error} retry={profile.isError ? () => void profile.refetch() : undefined} />
        {totals.shops.map((shop) => {
          const shopQuote = quotes.find((entry) => entry.shopId === shop.shopId);
          const options = deliveryOptions(shopQuote);
          const platformDiscount = totals.platform?.perShop?.[shop.shopId] ?? 0;
          const quantity = shop.selectedItems.reduce((count, item) => count + item.quantity, 0);
          return <View key={shop.shopId} style={checkout.card}>
            <View style={checkout.heading}>
              <Ionicons name="storefront-outline" color={colors.blueDeep} size={17} />
              <Text style={[checkout.title, styles.flex]} numberOfLines={1}>{shop.shopName}</Text>
            </View>
            {shop.selectedItems.map((item) => <View key={item.variantId} style={checkout.lineItem}>
              <View style={checkout.photoBox}>
                {item.imageUrl ? <Image source={item.imageUrl} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                  : <Ionicons name="bag-handle-outline" color={colors.muted} size={20} />}
              </View>
              <View style={[styles.flex, checkout.lineDetails]}>
                <Text style={checkout.productTitle} numberOfLines={2}>{item.productName}</Text>
                {!!Object.keys(item.attributes ?? {}).length && <Text style={checkout.subtle}>{Object.values(item.attributes ?? {}).join(', ')}</Text>}
                {!!item.campaignBadge && <Text style={checkout.deal}>{item.campaignBadge}</Text>}
                <View style={checkout.priceRow}>
                  <Text style={checkout.productPrice}>{vnd(item.unitSellingPrice)}</Text>
                  {item.originalUnitPrice != null && item.originalUnitPrice > item.unitSellingPrice &&
                    <Text style={checkout.original}>{vnd(item.originalUnitPrice)}</Text>}
                  <Text style={checkout.quantity}>×{item.quantity}</Text>
                </View>
                {!item.isAvailable && <Text style={styles.error}>{item.unavailableReason || 'Sản phẩm hiện chưa thể đặt.'}</Text>}
              </View>
            </View>)}
            {!shop.available ? <Notice error="Đơn từ shop này sẽ được bỏ qua vì có sản phẩm chưa thể đặt." /> : <>
              <View style={checkout.divider} />
              {vouchers.row(order.isPending, shop.shopId)}
              <View style={checkout.divider} />
              <View style={checkout.delivery}>
                <Text style={checkout.title}>Phương thức vận chuyển</Text>
                {!address ? <Pressable accessibilityRole="button" onPress={() => setAddressOpen(true)} style={checkout.destination}>
                  <Ionicons name="car-outline" size={19} color={checkoutTeal} />
                  <Text style={[checkout.deliveryText, styles.flex]}>Chọn địa chỉ để xem phí vận chuyển</Text>
                  <Ionicons name="chevron-forward" size={15} color={checkoutTeal} />
                </Pressable> : quote.isPending
                  ? <Text accessibilityLiveRegion="polite" style={checkout.subtle}>Đang tính phí giao hàng…</Text>
                  : options.length ? options.map((option) => {
                    const selected = shop.shipping?.channel === option.channel;
                    return <Pressable key={option.channel} accessibilityRole="radio"
                      accessibilityState={{ checked: selected, disabled: order.isPending }} disabled={order.isPending}
                      onPress={() => { order.reset(); setChannels((previous) => ({ ...previous, [shop.shopId]: option.channel })); }}
                      style={({ pressed }) => [checkout.option, selected && checkout.chosen, pressed && styles.pressed]}>
                      {selected && <View style={checkout.corner}><Ionicons name="checkmark" color={colors.paper} size={10} /></View>}
                      <Ionicons name={option.channel === 'STANDARD' ? 'car-outline' : 'flash-outline'} size={20}
                        color={selected ? checkoutTeal : colors.muted} />
                      <View style={styles.flex}>
                        <Text style={[checkout.channel, selected && checkout.deliveryText]}>
                          {option.label || (option.channel === 'STANDARD' ? 'SPX Tiêu chuẩn' : 'Hỏa tốc 2 giờ')}
                        </Text>
                        {!!option.estimatedDays && <Text style={checkout.subtle}>{option.estimatedDays}</Text>}
                      </View>
                      <Text style={selected ? checkout.deliveryText : checkout.channel}>{option.fee ? vnd(option.fee) : 'Miễn phí'}</Text>
                    </Pressable>;
                  }) : <Text style={checkout.subtle}>Chưa có phí vận chuyển cho địa chỉ này.</Text>}
                {!!shopQuote?.routePolyline && <>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: routeShop === shop.shopId }}
                    style={checkout.route} onPress={() => setRouteShop(routeShop === shop.shopId ? undefined : shop.shopId)}>
                    <Ionicons name="map-outline" size={15} color={colors.blueDeep} />
                    <Text style={checkout.routeText}>{routeShop === shop.shopId ? 'Thu gọn bản đồ' : 'Xem lộ trình giao hàng'}</Text>
                    <Ionicons name={routeShop === shop.shopId ? 'chevron-up' : 'chevron-down'} size={13} color={colors.blueDeep} />
                  </Pressable>
                  {routeShop === shop.shopId && <RoutePreview encoded={shopQuote.routePolyline}
                    distanceKm={shopQuote.routeDistanceKm ?? shopQuote.distanceKm}
                    estimated={shopQuote.routeGeometrySource ? shopQuote.routeGeometrySource === 'ESTIMATE' : undefined} />}
                </>}
              </View>
              {totals.shops.length > 1 && <View style={checkout.shopTotal}>
                <Text style={checkout.subtle}>{shop.shipping ? 'Tổng đơn' : 'Tạm tính'} ({quantity} sản phẩm)</Text>
                <Text style={checkout.title}>{vnd(shop.eligibility.subtotal - platformDiscount + (shop.shipping?.fee ?? 0))}</Text>
              </View>}
            </>}
          </View>;
        })}

        <View style={checkout.card}>{vouchers.row(order.isPending)}</View>

        <View style={checkout.card}>
          <Text style={[checkout.title, checkout.heading]}>Phương thức thanh toán</Text>
          {paymentOptions.map((option) => {
            const selected = method === option.id;
            return <Pressable key={option.id} accessibilityRole="radio" accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, disabled: order.isPending }} disabled={order.isPending}
              onPress={() => { order.reset(); setMethod(option.id); }}
              style={({ pressed }) => [checkout.payment, pressed && styles.pressed]}>
              {option.id === 'VNPAY_SANDBOX' ? <PaymentBrandLogo /> : <Ionicons name={option.icon} size={21} color={colors.blueDeep} />}
              <Text style={[styles.flex, checkout.paymentTitle]}>{option.label}</Text>
              <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={selected ? colors.blue : '#BAC4D5'} />
            </Pressable>;
          })}
          <Notice error={methods.error} retry={methods.isError ? () => void methods.refetch() : undefined} />
        </View>

        <View style={[checkout.card, checkout.bill]}>
          <Text style={checkout.title}>Chi tiết thanh toán</Text>
          <View style={styles.between}><Text style={checkout.billLabel}>Tổng tiền hàng</Text><Text style={checkout.billLabel}>{vnd(totals.subtotal)}</Text></View>
          <View style={styles.between}><Text style={checkout.billLabel}>Tổng phí vận chuyển</Text><Text style={checkout.billLabel}>{ready ? vnd(totals.shippingFee) : 'Chưa tính'}</Text></View>
          {!!totals.shopDiscount && <View style={styles.between}><Text style={checkout.billLabel}>Voucher của Shop</Text><Text style={checkout.saving}>−{vnd(totals.shopDiscount)}</Text></View>}
          {!!totals.platform?.discount && <View style={styles.between}><Text style={checkout.billLabel}>MIXI Voucher</Text><Text style={checkout.saving}>−{vnd(totals.platform.discount)}</Text></View>}
          <View style={checkout.divider} />
          <View style={styles.between}><Text style={checkout.title}>{ready ? 'Tổng thanh toán' : 'Tạm tính'}</Text><RollingText style={checkout.title}>{vnd(amount)}</RollingText></View>
          <Notice error={quote.error} retry={quote.isError ? () => void quote.refetch() : undefined} />
        </View>
      </>}
    </ScrollView>

    {!!groups.length && <View style={[checkout.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <Notice error={order.error} />
      {!validVouchers && <Text style={styles.error}>Chọn lại hoặc bỏ voucher không còn phù hợp.</Text>}
      {!enabledMethod && <Text style={styles.error}>Chọn lại phương thức thanh toán.</Text>}
      <View style={checkout.barRow}>
        <View style={checkout.totalCopy}>
          <View style={checkout.totalRow}>
            <Text style={checkout.totalLabel}>{ready ? 'Tổng cộng' : 'Tạm tính'}</Text>
            <RollingText style={checkout.total} accessibilityLiveRegion="polite">{vnd(amount)}</RollingText>
          </View>
          {savings > 0 ? <Text style={checkout.saving}>Tiết kiệm {vnd(savings)}</Text>
            : !ready && <Text style={checkout.subtle}>Chưa gồm phí vận chuyển</Text>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={buttonTitle}
          accessibilityState={{ busy: order.isPending, disabled: !addressNeeded && !canPlace }}
          disabled={!addressNeeded && !canPlace} onPress={addressNeeded ? () => setAddressOpen(true) : placeOrder}
          style={({ pressed }) => [checkout.buy, !addressNeeded && !canPlace && styles.dim, pressed && styles.pressed]}>
          {order.isPending ? <ActivityIndicator color={colors.paper} /> : <Text style={checkout.buyLabel}>{buttonTitle}</Text>}
        </Pressable>
      </View>
    </View>}

    {addressOpen && <AddressSheet addresses={savedAddresses} current={address} name={buyer.session?.user.fullName}
      onChoose={chooseAddress} onClose={() => setAddressOpen(false)} />}
    {vouchers.sheet}
  </Page>;
}

const checkoutTeal = '#087E73';
const checkout = StyleSheet.create({
  body: { paddingHorizontal: 8, paddingBottom: 22, gap: 9 },
  addressWrap: { marginHorizontal: -8, backgroundColor: colors.paper, overflow: 'hidden' },
  address: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 9, paddingVertical: 12 },
  addressCopy: { gap: 3 },
  addressText: { color: '#4B5563', fontSize: 12.5, lineHeight: 18 },
  postmark: { height: 3, flexDirection: 'row', gap: 6, overflow: 'hidden' },
  stripe: { width: 23, backgroundColor: '#5D90F5', transform: [{ skewX: '-42deg' }] },
  altStripe: { backgroundColor: '#FBA65A' },
  card: { backgroundColor: colors.paper, borderRadius: 11, overflow: 'hidden' },
  title: { color: colors.ink, fontWeight: '600', fontSize: 14, lineHeight: 20 },
  subtle: { color: '#69717E', fontSize: 12, lineHeight: 17 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingTop: 13, paddingBottom: 9 },
  lineItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 12, paddingTop: 3, paddingBottom: 14 },
  lineDetails: { gap: 3, minHeight: 78 },
  productTitle: { fontSize: 13, color: colors.ink, lineHeight: 18 },
  photoBox: { width: 78, height: 78, borderRadius: 7, overflow: 'hidden',
    backgroundColor: colors.mist, justifyContent: 'center', alignItems: 'center' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 5, marginTop: 'auto' },
  productPrice: { color: colors.blueDeep, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  original: { color: colors.muted, fontSize: 11, textDecorationLine: 'line-through' },
  quantity: { marginLeft: 'auto', color: '#525965', fontSize: 13 },
  deal: { color: colors.blueDeep, padding: 2, fontSize: 11, borderColor: colors.blue, borderWidth: StyleSheet.hairlineWidth, borderRadius: 3, alignSelf: 'flex-start' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  delivery: { gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  destination: { minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#F0FBF9' },
  option: { borderColor: colors.line, borderWidth: 1, borderRadius: 7, minHeight: 54, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row',
    alignItems: 'center', gap: 8, overflow: 'hidden' },
  chosen: { borderColor: '#6FC8BB', backgroundColor: '#F4FCFA' },
  corner: { position: 'absolute', top: 0, left: 0, paddingBottom: 4, paddingRight: 4, borderBottomRightRadius: 13, backgroundColor: checkoutTeal },
  channel: { color: colors.ink, fontSize: 13, fontWeight: '500' },
  deliveryText: { color: checkoutTeal, fontSize: 13, fontWeight: '600' },
  route: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeText: { fontSize: 12, color: colors.blueDeep },
  shopTotal: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, flexDirection: 'row', justifyContent: 'space-between', padding: 12, alignItems: 'center' },
  payment: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 10, minHeight: 49, gap: 10 },
  paymentTitle: { fontSize: 13.5, color: colors.ink },
  bill: { padding: 13, gap: 9 },
  billLabel: { color: '#555F70', fontSize: 13, fontVariant: ['tabular-nums'] },
  bar: { backgroundColor: colors.paper, paddingHorizontal: 10, paddingTop: 7, gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  totalCopy: { flex: 1, alignItems: 'flex-end', gap: 2 },
  totalRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 },
  totalLabel: { color: colors.ink, fontSize: 13 },
  total: { color: colors.blueDeep, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  saving: { color: colors.blueDeep, fontSize: 12.5, fontVariant: ['tabular-nums'] },
  buy: { minHeight: 46, width: '35%', backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center', borderRadius: 7, paddingHorizontal: 5, paddingVertical: 8 },
  buyLabel: { fontSize: 14, fontWeight: '600', textAlign: 'center', color: colors.paper },
  receipt: { alignItems: 'center', padding: 22, borderRadius: 20, backgroundColor: colors.navy, gap: 7 },
  receiptTitle: { color: colors.paper, fontSize: 23, lineHeight: 29, fontWeight: '700', textAlign: 'center' },
  receiptText: { color: colors.mist, fontSize: 14, textAlign: 'center' },
});
