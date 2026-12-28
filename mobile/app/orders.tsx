import { Ionicons } from '@expo/vector-icons';
import Animated, { useSharedValue, useAnimatedStyle, withDelay, withTiming } from 'react-native-reanimated';
import { MotionPress as Pressable, Reveal, easeOut, useReducedMotion } from '../src/motion';
import { Skeleton } from '../src/skeleton';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError, segment, vnd, type Order, type OrderItem, type Review } from '../src/api';
import { awaitingPayment, formatOrderDate, matchesOrderFilter, orderFilters as filters, orderLabels } from '../src/order-presentation';
import { OrderBreakdown, PaymentBrandLogo } from '../src/purchase-ui';
import { RoutePreview } from '../src/route';
import { canViewSepayReceipt } from '../src/sepay';
import { useBuyerAction } from '../src/session';
import { Button, Card, Chip, colors, Empty, Field, Loading, Notice, SectionLabel, styles, type Icon } from '../src/ui';
import { vnPayCheckoutUrl } from '../src/vnpay';

type ReviewTarget = { order: Order; item: OrderItem; existing?: Review };
const paymentNames: Record<Order['paymentMethod'], string> = {
  COD: 'Thanh toán khi nhận hàng', SEPAY_SANDBOX: 'SePay', VNPAY_SANDBOX: 'VNPay',
};

function ProgressLine({ step }: { step: number }) {
  const reduced = useReducedMotion();
  const fill = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    fill.set(reduced ? 1 : withDelay(step * 70, withTiming(1, { duration: 140, easing: easeOut })));
  }, [fill, reduced, step]);
  const grow = useAnimatedStyle(() => ({ transform: [{ scaleY: fill.get() }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, tracking.connectorVisited, { transformOrigin: 'center top' }, grow]} />;
}

function OrderTimeline({ order }: { order: Order }) {
  const cancelled = order.orderStatus === 'CANCELLED';
  const steps: { title: string; timestamp?: string | null; icon: Icon; done: boolean }[] = [
    { title: 'Đã đặt hàng', timestamp: order.createdAt, icon: 'receipt-outline', done: true },
  ];
  if (cancelled) {
    steps.push({ title: 'Đã hủy', timestamp: order.cancelledAt, icon: 'close-circle-outline', done: true });
  } else if (awaitingPayment(order)) {
    steps.push({ title: 'Chờ thanh toán', icon: 'wallet-outline', done: false });
  } else {
    const confirmed = order.orderStatus !== 'PENDING_CONFIRM';
    const shipped = order.orderStatus === 'SHIPPING' || order.orderStatus === 'COMPLETED';
    steps.push(
      { title: 'Shop xác nhận', timestamp: order.confirmedAt, icon: 'cube-outline', done: confirmed },
      { title: 'Đang giao hàng', timestamp: order.shippedAt, icon: 'car-outline', done: shipped },
      { title: 'Đã nhận hàng', timestamp: order.completedAt, icon: 'checkmark-circle-outline', done: order.orderStatus === 'COMPLETED' },
    );
  }
  const current = steps.filter((step) => step.done).length - 1;
  const currentColor = cancelled ? colors.red : order.orderStatus === 'COMPLETED' ? colors.green : colors.blueDeep;
  const shippingAddress = order.shippingAddress;
  return (
    <View style={tracking.detail}>
      <SectionLabel icon="navigate-circle-outline" title="Tiến trình đơn hàng" />
      {steps.map((step, index) => {
        const date = formatOrderDate(step.timestamp);
        return (
          <View key={step.title} style={tracking.step}>
            <View style={tracking.rail}>
              {index < steps.length - 1 && <View style={tracking.connector}>{index < current && <ProgressLine step={index} />}</View>}
              <Reveal enabled={index === current} delay={index * 80} distance={0} zoom={.92} style={[tracking.dot, step.done && tracking.dotVisited, index === current && { backgroundColor: currentColor }]}>
                <Ionicons name={step.icon} size={14} color={index === current ? colors.paper : step.done ? colors.blueDeep : colors.muted} />
              </Reveal>
            </View>
            <View style={[styles.flex, tracking.stepCopy]}>
              <Text style={step.done ? styles.label : styles.muted}>{step.title}</Text>
              {date && <Text style={styles.muted}>{date}</Text>}
            </View>
          </View>
        );
      })}
      {!!shippingAddress?.addressLine && (
        <View style={[styles.row, tracking.receiver]}>
          <Ionicons name="location-outline" size={18} color={colors.blueDeep} />
          <View style={styles.flex}>
            <Text style={styles.label}>{shippingAddress.fullName} · {shippingAddress.phone}</Text>
            <Text style={styles.muted}>{shippingAddress.addressLine} · {shippingAddress.province}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export default function OrdersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const buyer = useBuyerAction();
  const { focusOrder, status } = useLocalSearchParams<{ focusOrder?: string; status?: string }>();
  const initialFilter = filters.find((filter) => filter === status);
  const returnTo = focusOrder ? '/orders?focusOrder=' + segment(focusOrder)
    : initialFilter ? '/orders?status=' + segment(initialFilter) : '/orders';

  return (
    <View style={tracking.container}>
      <StatusBar style="dark" />
      <View style={[tracking.header, { paddingTop: Math.max(insets.top, 8) + 6 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/account')} hitSlop={8}>
          <Ionicons name="arrow-back" size={23} color={colors.blueDeep} />
        </Pressable>
        <Text style={tracking.headerTitle}>Đơn đã mua</Text>
        <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel="Tìm sản phẩm" onPress={() => router.push('/search')} hitSlop={8}>
            <Ionicons name="search-outline" size={22} color={colors.blueDeep} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Trợ lý AI" onPress={() => router.push('/assistant')} hitSlop={8}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.blueDeep} />
          </Pressable>
        </View>
      </View>

      {buyer.loading ? (
        <Loading />
      ) : buyer.token ? (
        <BuyerOrders key={buyer.accountId} focusOrder={focusOrder} initialFilter={initialFilter} />
      ) : (
        <View style={tracking.emptyWrap}>
          <Empty
            title={buyer.expired ? 'Phiên đăng nhập đã hết hạn' : 'Đăng nhập để xem đơn đã mua'}
            action={<Button title={buyer.expired ? 'Đăng nhập lại' : 'Đăng nhập'} onPress={() => buyer.requireToken(returnTo)} />}
          />
        </View>
      )}
    </View>
  );
}

function BuyerOrders({ focusOrder, initialFilter }: { focusOrder?: string; initialFilter?: string }) {
  const router = useRouter();
  const focused = useIsFocused();
  const buyer = useBuyerAction();
  const client = useQueryClient();
  const key = ['orders', buyer.accountId];
  const [filter, setFilter] = useState(initialFilter ?? filters[0]);
  const [expanded, setExpanded] = useState<string>();
  const [trackingOrder, setTrackingOrder] = useState<string | undefined>(focusOrder);
  const [editing, setEditing] = useState<ReviewTarget>();
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  const orders = useQuery({
    queryKey: key,
    enabled: Boolean(buyer.token),
    queryFn: ({ signal }) => api<Order[]>('/orders/my', { token: buyer.token, signal }),
    refetchOnWindowFocus: 'always',
    refetchInterval: ({ state }) => {
      const order = state.data?.find((item) => item.id === focusOrder);
      return focused && order && awaitingPayment(order) ? 10_000 : false;
    },
  });
  const reviews = useQuery({
    queryKey: ['my-reviews', buyer.accountId],
    enabled: Boolean(buyer.token),
    queryFn: () => api<Review[]>('/reviews/my', { token: buyer.token }),
  });

  const refresh = useCallback(() => {
    if (buyer.token) void client.invalidateQueries({ queryKey: ['orders', buyer.accountId] });
  }, [buyer.token, buyer.accountId, client]);

  useFocusEffect(refresh);
  useFocusEffect(useCallback(() => {
    if (initialFilter && !focusOrder) setFilter(initialFilter);
  }, [initialFilter, focusOrder]));
  useEffect(() => {
    if (!focusOrder) return;
    setFilter(filters[0]);
    setTrackingOrder(focusOrder);
  }, [focusOrder]);

  const change = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'cancel' | 'confirm-received' }) => api<Order>(
      '/orders/' + segment(id) + '/' + action,
      { token: buyer.token, method: 'PATCH' },
    ),
    onSuccess: async (updated, { action }) => {
      await client.cancelQueries({ queryKey: key, exact: true });
      client.setQueryData<Order[]>(key, (previous) => previous?.map((entry) => entry.id === updated.id
        ? {
          ...entry,
          orderStatus: updated.orderStatus,
          paymentStatus: updated.paymentStatus,
          cancelledAt: updated.cancelledAt,
          completedAt: updated.completedAt,
        }
        : entry));
      refresh();
      if (action === 'cancel') {
        void client.invalidateQueries({ queryKey: ['cart', buyer.accountId] });
        void client.invalidateQueries({ queryKey: ['checkout-cart', buyer.accountId] });
        for (const productId of new Set(updated.items.map((item) => item.productId))) {
          void client.invalidateQueries({ queryKey: ['product', productId] });
        }
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 400 || error.status === 409)) refresh();
    },
  });

  const review = useMutation({
    mutationFn: async ({ target, score, content }: { target: ReviewTarget; score: number; content: string }) => {
      if (!content) throw new Error('Hãy nhập nội dung đánh giá.');
      if (target.existing) {
        return api('/reviews/' + segment(target.existing.id), {
          token: buyer.token, method: 'PUT', data: { rating: score, content },
        });
      }
      return api('/reviews', {
        token: buyer.token, data: { rating: score, content, orderId: target.order.id, orderItemId: target.item.orderItemId },
      });
    },
    onSuccess: (_, { target }) => {
      void client.invalidateQueries({ queryKey: ['reviews', target.item.productId] });
      void client.invalidateQueries({ queryKey: ['product', target.item.productId] });
      setEditing(undefined);
      void client.invalidateQueries({ queryKey: ['my-reviews', buyer.accountId] });
      refresh();
    },
  });

  const vnpay = useMutation({
    mutationFn: async (id: string) => {
      const data = await api<{ paymentUrl: string }>('/orders/checkout-sessions/' + segment(id) + '/retry-payment', { token: buyer.token, method: 'POST' });
      await WebBrowser.openBrowserAsync(vnPayCheckoutUrl(data.paymentUrl), {
        createTask: false, dismissButtonStyle: 'close', toolbarColor: colors.navy,
      });
    },
    onSettled: refresh,
  });

  const displayed = (orders.data ?? []).filter((order) => matchesOrderFilter(order, filter));
  if (focusOrder) displayed.sort((left, right) => Number(right.id === focusOrder) - Number(left.id === focusOrder));

  return (
    <View style={styles.flex}>
      {/* Shopee-exact Underline Status Tab Bar (15_orders.png) */}
      <View style={tracking.tabStrip}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={tracking.tabRow}>
          {filters.map((item) => {
            const active = filter === item;
            return (
              <Pressable key={item} onPress={() => setFilter(item)} style={[tracking.tabBtn, active && tracking.tabBtnActive]}>
                <Text style={[tracking.tabLabel, active && tracking.tabLabelActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={tracking.listBody} keyboardShouldPersistTaps="handled">
        {orders.isPending && <Skeleton />}
        <Notice error={orders.error ?? change.error ?? vnpay.error} retry={orders.isError ? () => void orders.refetch() : undefined} />
        {orders.isSuccess && !displayed.length && (
          <View style={tracking.emptyWrap}>
            <Empty title="Chưa có đơn hàng nào" detail="Các đơn hàng ở trạng thái này sẽ xuất hiện tại đây." icon="receipt-outline" />
          </View>
        )}

        {displayed.map((order) => {
          const pendingPayment = awaitingPayment(order);
          const statusLabel = pendingPayment ? 'Chờ thanh toán' : orderLabels[order.orderStatus];
          const statusColor = pendingPayment
            ? colors.amberInk
            : order.orderStatus === 'CANCELLED'
              ? colors.muted
              : order.orderStatus === 'COMPLETED'
                ? colors.blueDeep
                : colors.blue;

          return (
            <View key={order.id} style={tracking.orderCard}>
              {/* Shop + Status Row (exact Shopee 15_orders.png) */}
              <View style={tracking.orderTop}>
                <View style={tracking.shopLeft}>
                  <View style={tracking.mallBadge}><Text style={tracking.mallText}>Mall</Text></View>
                  <Text numberOfLines={1} style={tracking.shopName}>{order.shopName}</Text>
                </View>
                <Text style={[tracking.statusText, { color: statusColor }]}>{statusLabel}</Text>
              </View>

              {order.items.map((item) => {
                const existing = reviews.data?.find((c) => c.orderId === order.id && c.orderItemId === item.orderItemId);
                const canReview = order.orderStatus === 'COMPLETED' && order.paymentMethod !== 'SEPAY_SANDBOX' && reviews.isSuccess &&
                  (existing ? existing.editCount === 0 : !item.isReviewed);
                const options = Object.values(item.attributes ?? {}).join(', ');
                return (
                  <View key={item.orderItemId} style={tracking.itemWrap}>
                    <Pressable
                      onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.productId, variantId: item.variantId } })}
                      style={tracking.productRow}
                    >
                      <View style={tracking.thumb}>
                        {item.imageUrl ? (
                          <Image source={item.imageUrl} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                        ) : (
                          <Ionicons name="bag-handle-outline" size={20} color={colors.muted} />
                        )}
                      </View>
                      <View style={styles.flex}>
                        <Text numberOfLines={1} style={tracking.itemTitle}>{item.productName}</Text>
                        <View style={tracking.variantRow}>
                          <Text numberOfLines={1} style={styles.muted}>{options || 'Phân loại tiêu chuẩn'}</Text>
                          <Text style={styles.muted}>x{item.quantity}</Text>
                        </View>
                        <Text style={tracking.itemUnitPrice}>{vnd(item.unitSellingPrice)}</Text>
                      </View>
                    </Pressable>

                    {existing && editing?.item.orderItemId !== item.orderItemId && (
                      <View style={tracking.savedReview}>
                        <View style={styles.between}>
                          <Text style={styles.label}>Đánh giá của bạn</Text>
                          <Text style={tracking.ratingTag}>{existing.rating} ★</Text>
                        </View>
                        <Text style={styles.text}>{existing.content}</Text>
                      </View>
                    )}

                    {editing?.item.orderItemId === item.orderItemId && (
                      <Card>
                        <View style={styles.wrap}>
                          {[1, 2, 3, 4, 5].map((score) => (
                            <Chip key={score} label={score + ' ★'} active={rating === score} onPress={() => setRating(score)} />
                          ))}
                        </View>
                        <Field label="Nội dung đánh giá" multiline value={reviewText} onChangeText={setReviewText} />
                        <Notice error={review.error} />
                        <View style={styles.wrap}>
                          <Button
                            title="Gửi đánh giá"
                            onPress={() => review.mutate({ target: editing, score: rating, content: reviewText.trim() })}
                            busy={review.isPending}
                            disabled={!reviewText.trim()}
                          />
                          <Button title="Đóng" tone="quiet" disabled={review.isPending} onPress={() => setEditing(undefined)} />
                        </View>
                      </Card>
                    )}

                    {(canReview || order.orderStatus === 'COMPLETED' || order.orderStatus === 'CANCELLED') && (
                      <View style={tracking.itemBtnRow}>
                        {(order.orderStatus === 'COMPLETED' || order.orderStatus === 'CANCELLED') && (
                          <Pressable
                            onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.productId, variantId: item.variantId } })}
                            style={tracking.outlineBtn}
                          >
                            <Text style={tracking.outlineBtnText}>Mua lại</Text>
                          </Pressable>
                        )}
                        {canReview && (
                          <Pressable
                            disabled={review.isPending}
                            onPress={() => {
                              setEditing({ order, item, existing });
                              setRating(existing?.rating ?? 5);
                              setReviewText(existing?.content ?? '');
                              review.reset();
                            }}
                            style={tracking.primaryOutlineBtn}
                          >
                            <Text style={tracking.primaryOutlineText}>{existing ? 'Sửa đánh giá' : 'Đánh giá'}</Text>
                          </Pressable>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}

              {/* Summary Line (exact Shopee "Tổng số tiền (N sản phẩm): ...") */}
              <View style={tracking.summaryRow}>
                <View style={styles.row}>
                  {order.paymentMethod === 'VNPAY_SANDBOX' ? (
                    <PaymentBrandLogo />
                  ) : (
                    <Ionicons name={order.paymentMethod === 'COD' ? 'cash-outline' : 'qr-code-outline'} size={15} color={colors.muted} />
                  )}
                  <Text style={styles.muted}>{paymentNames[order.paymentMethod]}</Text>
                </View>
                <Text style={tracking.totalText}>
                  Tổng số tiền ({order.items.reduce((s, i) => s + i.quantity, 0)} SP):{' '}
                  <Text style={tracking.totalBold}>{vnd(order.grandTotal)}</Text>
                </Text>
              </View>

              {/* Expandable Tracking Timeline */}
              <Pressable
                onPress={() => setTrackingOrder(trackingOrder === order.id ? undefined : order.id)}
                style={tracking.timelineToggle}
              >
                <Ionicons name="navigate-circle-outline" size={16} color={colors.blueDeep} />
                <Text style={tracking.timelineToggleText}>
                  {trackingOrder === order.id ? 'Thu gọn tiến trình' : `Theo dõi đơn · ${order.orderCode}`}
                </Text>
                <Ionicons name={trackingOrder === order.id ? 'chevron-up' : 'chevron-down'} size={15} color={colors.blueDeep} />
              </Pressable>

              {trackingOrder === order.id && (
                <View style={{ gap: 8 }}>
                  <OrderTimeline order={order} />
                  <OrderBreakdown order={order} />
                  {canViewSepayReceipt(order) && (
                    <Pressable accessibilityRole="button"
                      onPress={() => router.push({ pathname: '/payment/[id]', params: { id: order.checkoutSessionId, from: 'orders' } })}
                      style={({ pressed }) => [tracking.receiptLink, pressed && styles.pressed]}>
                      <Ionicons name="receipt-outline" size={17} color={colors.blueDeep} />
                      <Text style={tracking.timelineToggleText}>Xem biên nhận SePay</Text>
                      <Ionicons name="chevron-forward" size={16} color={colors.blueDeep} />
                    </Pressable>
                  )}
                </View>
              )}

              {/* Order-level Actions */}
              <View style={tracking.orderActions}>
                {awaitingPayment(order) && order.paymentMethod === 'SEPAY_SANDBOX' && (
                  <Pressable
                    onPress={() => router.push({ pathname: '/payment/[id]', params: { id: order.checkoutSessionId } })}
                    style={tracking.solidBtn}
                  >
                    <Text style={tracking.solidBtnText}>Thanh toán SePay</Text>
                  </Pressable>
                )}
                {awaitingPayment(order) && order.paymentMethod === 'VNPAY_SANDBOX' && (
                  <Pressable
                    disabled={vnpay.isPending}
                    onPress={() => vnpay.mutate(order.checkoutSessionId)}
                    style={tracking.solidBtn}
                  >
                    <Text style={tracking.solidBtnText}>Thanh toán VNPay</Text>
                  </Pressable>
                )}
                {order.orderStatus === 'PENDING_CONFIRM' && (
                  <Pressable
                    disabled={change.isPending}
                    onPress={() => Alert.alert('Hủy đơn ' + order.orderCode + '?', 'Shop sẽ không tiếp tục xử lý đơn này.', [
                      { text: 'Quay lại', style: 'cancel' },
                      { text: 'Hủy đơn', style: 'destructive', onPress: () => change.mutate({ id: order.id, action: 'cancel' }) },
                    ])}
                    style={tracking.outlineBtn}
                  >
                    <Text style={tracking.outlineBtnText}>Hủy đơn</Text>
                  </Pressable>
                )}
                {order.orderStatus === 'SHIPPING' && !awaitingPayment(order) && (
                  <Pressable
                    disabled={change.isPending}
                    onPress={() => Alert.alert('Xác nhận đã nhận hàng?', order.orderCode, [
                      { text: 'Quay lại', style: 'cancel' },
                      { text: 'Xác nhận', onPress: () => change.mutate({ id: order.id, action: 'confirm-received' }) },
                    ])}
                    style={tracking.solidBtn}
                  >
                    <Text style={tracking.solidBtnText}>Đã nhận hàng</Text>
                  </Pressable>
                )}
                {!!order.routePolyline && order.orderStatus !== 'CANCELLED' && !awaitingPayment(order) && (
                  <Pressable
                    onPress={() => setExpanded(expanded === order.id ? undefined : order.id)}
                    style={tracking.outlineBtn}
                  >
                    <Text style={tracking.outlineBtnText}>{expanded === order.id ? 'Ẩn bản đồ' : 'Xem lộ trình'}</Text>
                  </Pressable>
                )}
              </View>

              {expanded === order.id && order.routePolyline && order.orderStatus !== 'CANCELLED' && !awaitingPayment(order) && (
                <RoutePreview encoded={order.routePolyline} distanceKm={order.distanceKm} />
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const tracking = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: colors.paper,
  },
  headerTitle: { flex: 1, marginLeft: 12, color: colors.navy, fontSize: 18, fontWeight: '700' },
  tabStrip: { backgroundColor: colors.paper, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  tabRow: { paddingHorizontal: 8 },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabBtnActive: { borderBottomColor: colors.blueDeep },
  tabLabel: { color: colors.ink, fontSize: 13.5, fontWeight: '500' },
  tabLabelActive: { color: colors.blueDeep, fontWeight: '700' },
  listBody: { padding: 10, gap: 10, paddingBottom: 28 },
  emptyWrap: { backgroundColor: colors.paper, borderRadius: 12, margin: 10 },
  orderCard: { backgroundColor: colors.paper, borderRadius: 10, padding: 12, gap: 10 },
  orderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  shopLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  mallBadge: { backgroundColor: colors.navy, paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 3 },
  mallText: { color: colors.paper, fontSize: 9.5, fontWeight: '800' },
  shopName: { color: colors.navy, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  statusText: { fontSize: 13, fontWeight: '600' },
  itemWrap: { gap: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.canvas },
  productRow: { flexDirection: 'row', gap: 10 },
  thumb: { width: 72, height: 72, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { color: colors.ink, fontSize: 13.5, fontWeight: '500' },
  variantRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  itemUnitPrice: { color: colors.ink, fontSize: 13.5, fontWeight: '600', textAlign: 'right', marginTop: 6, fontVariant: ['tabular-nums'] },
  savedReview: { gap: 4, padding: 10, borderRadius: 8, backgroundColor: colors.canvas },
  ratingTag: { color: colors.amberInk, fontWeight: '800', fontSize: 12 },
  itemBtnRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  totalText: { color: colors.ink, fontSize: 13 },
  totalBold: { color: colors.navy, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  timelineToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.mist, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
  timelineToggleText: { flex: 1, color: colors.blueDeep, fontSize: 12.5, fontWeight: '700' },
  receiptLink: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, paddingHorizontal: 10 },
  orderActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 },
  outlineBtn: { borderWidth: 1, borderColor: colors.line, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 8 },
  outlineBtnText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  primaryOutlineBtn: { borderWidth: 1, borderColor: colors.blueDeep, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 8 },
  primaryOutlineText: { color: colors.blueDeep, fontSize: 13, fontWeight: '700' },
  solidBtn: { backgroundColor: colors.blueDeep, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 8 },
  solidBtnText: { color: colors.paper, fontSize: 13, fontWeight: '700' },
  detail: { borderRadius: 10, padding: 10, backgroundColor: colors.canvas, gap: 7 },
  step: { flexDirection: 'row', gap: 9, minHeight: 36 },
  rail: { width: 28, alignItems: 'center' },
  connector: { position: 'absolute', top: 24, bottom: -5, width: 1, backgroundColor: colors.line },
  connectorVisited: { backgroundColor: colors.blue },
  dot: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  dotVisited: { backgroundColor: colors.mist },
  stepCopy: { paddingTop: 2, paddingBottom: 6 },
  receiver: { backgroundColor: colors.paper, padding: 9, borderRadius: 8 },
});
