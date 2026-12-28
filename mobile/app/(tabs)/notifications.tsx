import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable, Reveal } from '../../src/motion';
import { Skeleton } from '../../src/skeleton';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, vnd, webAsset, type Cart, type Order, type Review } from '../../src/api';
import { voucherExpired } from '../../src/checkout-flow';
import { campaignImage, showcaseCampaigns, useCampaignShowcase } from '../../src/offers';
import { awaitingPayment, orderLabels } from '../../src/order-presentation';
import { useBuyer, useLocalList } from '../../src/session';
import { colors, Empty, Loading, Notice, styles, type Icon } from '../../src/ui';

type FilterTab = 'featured' | 'promos' | 'orders' | 'system';

const tabs: Array<{ id: FilterTab; label: string; icon: Icon }> = [
  { id: 'featured', label: 'Thông báo\nnổi bật', icon: 'thumbs-up' },
  { id: 'promos', label: 'Khuyến mãi', icon: 'pricetag-outline' },
  { id: 'orders', label: 'Đơn &\nĐánh giá', icon: 'receipt-outline' },
  { id: 'system', label: 'Cập nhật\nMIXI', icon: 'sparkles-outline' },
];

interface FeedNotice {
  id: string;
  category: Exclude<FilterTab, 'featured'>;
  title: string;
  detail: string;
  timeText: string;
  icon: Icon;
  accent: string;
  thumb?: string;
  href?: Href;
}

const dateFmt = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
});

function fmtTime(iso?: string | null) {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? dateFmt.format(t) : 'Hôm nay';
}

export default function NotificationsTabScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { token, accountId } = useBuyer();
  const [activeTab, setActiveTab] = useState<FilterTab>('featured');
  const read = useLocalList('read-notices', accountId, Infinity);

  const cart = useQuery({
    queryKey: ['cart', accountId],
    queryFn: ({ signal }) => api<Cart>('/cart', { signal, token }),
    enabled: Boolean(token && focused),
    staleTime: 30_000,
  });
  const cartCount = cart.data?.shopGroups.reduce(
    (sum, g) => sum + g.items.reduce((sub, i) => sub + i.quantity, 0),
    0,
  ) ?? 0;

  const orders = useQuery({
    queryKey: ['orders', accountId],
    enabled: Boolean(token),
    queryFn: ({ signal }) => api<Order[]>('/orders/my', { token, signal }),
  });
  const reviews = useQuery({
    queryKey: ['my-reviews', accountId],
    enabled: Boolean(token),
    queryFn: ({ signal }) => api<Review[]>('/reviews/my', { token, signal }),
  });
  const showcase = useCampaignShowcase(focused);

  const orderCards = useMemo(() => (orders.data ?? []).slice(0, 2), [orders.data]);

  const feedItems = useMemo<FeedNotice[]>(() => {
    const items: FeedNotice[] = [];
    for (const campaign of showcaseCampaigns(showcase.data).slice(0, 4)) {
      const brightThumb = /my-pham|beauty/i.test(campaign.slug)
        ? webAsset('/tiki-ui/meta-shortcut-beauty.png')
        : /12-12|sieu-hoi/i.test(campaign.slug)
          ? webAsset('/tiki-ui/meta-shortcut-sale.png')
          : webAsset('/tiki-ui/meta-shortcut-voucher.png');
      items.push({
        id: 'campaign:' + campaign.slug,
        category: 'promos',
        title: campaign.name.toUpperCase(),
        detail: campaign.subtitle || campaign.description || 'Deal siêu hội chính hãng đang diễn ra trên MIXI.',
        timeText: 'Đang diễn ra',
        icon: 'flash',
        accent: colors.blueDeep,
        thumb: brightThumb ?? campaignImage(campaign.bannerImageUrl),
        href: { pathname: '/campaigns/[slug]', params: { slug: campaign.slug } },
      });
    }
    for (const v of (showcase.data?.platformVouchers ?? [])
      .filter((i) => i.isActive !== false && !voucherExpired(i, Date.now(), true))
      .slice(0, 4)) {
      items.push({
        id: 'voucher:' + (v.id ?? v.code),
        category: 'promos',
        title: `QUÀ TẶNG VOUCHER ${v.code}`,
        detail: `${v.title} · Áp dụng cho đơn tối thiểu ${vnd(v.minOrderValue)}. Lưu mã ngay!`,
        timeText: 'Ưu đãi mới',
        icon: 'ticket',
        accent: colors.orange,
        thumb: webAsset('/tiki-ui/meta-shortcut-voucher.png'),
        href: { pathname: '/account', params: { section: 'voucher' } },
      });
    }
    for (const order of (orders.data ?? []).slice(0, 5)) {
      items.push({
        id: 'order:' + order.id + ':' + order.orderStatus,
        category: 'orders',
        title: awaitingPayment(order) ? 'Chờ thanh toán đơn hàng' : orderLabels[order.orderStatus],
        detail: `Đơn ${order.orderCode} tại ${order.shopName} (${vnd(order.grandTotal)}).`,
        timeText: fmtTime(order.createdAt),
        icon: 'cube',
        accent: colors.teal,
        href: { pathname: '/orders', params: { focusOrder: order.id } },
      });
    }
    for (const rv of (reviews.data ?? []).filter((r) => r.aiSummary?.status === 'COMPLETED').slice(0, 3)) {
      if (!rv.productId) continue;
      items.push({
        id: 'review:' + rv.id,
        category: 'system',
        title: 'BamiBERT đã phân tích đánh giá của bạn',
        detail: 'Nhận xét của bạn đã góp phần nâng cao độ minh bạch mua sắm trên MIXI.',
        timeText: 'Đã phân tích',
        icon: 'shield-checkmark',
        accent: colors.blue,
        href: { pathname: '/products/[id]', params: { id: rv.productId } },
      });
    }
    items.push({
      id: 'mixi-ai-welcome',
      category: 'system',
      title: 'MIXI AI Stylist 2026 đã sẵn sàng',
      detail: 'Đọc thông số thật, gợi ý chọn size chuẩn form và mặc thử áo quần bằng AI ngay trong tab MIXI AI.',
      timeText: 'Tính năng mới',
      icon: 'sparkles',
      accent: colors.blueDeep,
      thumb: webAsset('/tiki-ui/mascot-ai.jpg'),
      href: '/ai',
    });
    return items;
  }, [orders.data, reviews.data, showcase.data]);

  const seen = useMemo(() => new Set(read.items), [read.items]);
  const unreadIds = useMemo(
    () => (read.ready ? feedItems.filter((n) => !seen.has(n.id)).map((n) => n.id) : []),
    [feedItems, read.ready, seen],
  );
  const visibleFeed = useMemo(
    () => (activeTab === 'featured' ? feedItems : feedItems.filter((n) => n.category === activeTab)),
    [activeTab, feedItems],
  );

  return (
    <View style={n.page}>
      <StatusBar style="dark" />
      {/* Shopee-exact Notifications Header (13_notifications.png!) */}
      <View style={[n.header, { paddingTop: Math.max(insets.top, 8) + 6 }]}>
        <View style={{ width: 62 }} />
        <Text style={n.headerTitle}>Thông báo</Text>
        <View style={n.headerRight}>
          <Pressable onPress={() => router.push('/cart')} style={n.iconBtn}>
            <Ionicons name="cart-outline" size={23} color={colors.blueDeep} />
            {cartCount > 0 && <Text style={n.badge}>{cartCount > 99 ? '99+' : cartCount}</Text>}
          </Pressable>
          <Pressable onPress={() => router.navigate('/ai')} style={n.iconBtn}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.blueDeep} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {/* Top Block: Cập nhật đơn hàng (Exact Shopee 13_notifications.png!) */}
        <View style={n.orderSection}>
          <View style={styles.between}>
            <View style={styles.row}>
              <Text style={n.sectionHeading}>Cập nhật đơn hàng</Text>
              {(orders.data?.length ?? 0) > 0 && (
                <View style={n.countPill}>
                  <Text style={n.countPillText}>{orders.data?.length}</Text>
                </View>
              )}
            </View>
            <Pressable onPress={() => router.push('/orders')} style={styles.row}>
              <Text style={styles.muted}>Xem thêm</Text>
              <Ionicons name="chevron-forward" size={14} color={colors.muted} />
            </Pressable>
          </View>

          {orderCards.length > 0 ? (
            orderCards.map((order) => (
              <Pressable
                key={order.id}
                onPress={() => router.push({ pathname: '/orders', params: { focusOrder: order.id } })}
                style={({ pressed }) => [n.orderCard, pressed && styles.pressed]}
              >
                <View style={styles.flex}>
                  <Text style={n.orderCardTitle}>
                    {awaitingPayment(order) ? 'Chờ thanh toán đơn hàng' : orderLabels[order.orderStatus]}
                  </Text>
                  <Text numberOfLines={2} style={n.orderCardDesc}>
                    Đơn <Text style={n.orderHighlight}>{order.orderCode}</Text> tại {order.shopName} · {vnd(order.grandTotal)}
                  </Text>
                  <Text style={n.orderTime}>{fmtTime(order.createdAt)}</Text>
                </View>
                <View style={n.orderBlueTile}>
                  <Ionicons name="bag-check" size={28} color={colors.paper} />
                </View>
              </Pressable>
            ))
          ) : (
            <Pressable
              onPress={() => router.push(token ? '/orders' : '/sign-in')}
              style={n.orderCard}
            >
              <View style={styles.flex}>
                <Text style={n.orderCardTitle}>{token ? 'Chưa có cập nhật đơn hàng mới' : 'Đăng nhập để theo dõi đơn'}</Text>
                <Text style={n.orderCardDesc}>
                  Trạng thái xác nhận, giao hàng và nhắc đánh giá đơn sẽ hiển thị tại đây.
                </Text>
              </View>
              <View style={n.orderBlueTile}>
                <Ionicons name="receipt" size={26} color={colors.paper} />
              </View>
            </Pressable>
          )}
        </View>

        {/* Bottom Block: Cập nhật mới nhất + 4 Icon Tabs (Exact Shopee 13_notifications.png!) */}
        <View style={n.latestSection}>
          <View style={n.latestTop}>
            <Text style={n.sectionHeading}>Cập nhật mới nhất</Text>
            <Pressable
              disabled={!unreadIds.length}
              onPress={() => read.remember(unreadIds)}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <Text style={[n.markAllText, !unreadIds.length && styles.dim]}>Đọc Tất Cả</Text>
            </Pressable>
          </View>

          <View style={n.tabRow}>
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id)}
                  style={[n.tabItem, active && n.tabItemActive]}
                >
                  <View style={n.tabIconWrap}>
                    <Ionicons name={tab.icon} size={22} color={active ? colors.blueDeep : colors.muted} />
                    {tab.id === 'featured' && unreadIds.length > 0 && (
                      <Text style={n.tabUnread}>{unreadIds.length > 9 ? '9+' : unreadIds.length}</Text>
                    )}
                  </View>
                  <Text style={[n.tabLabel, active && n.tabLabelActive]}>{tab.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {showcase.isPending && !visibleFeed.length && <Skeleton />}
          <Notice error={showcase.error} retry={showcase.isError ? () => void showcase.refetch() : undefined} />

          {!visibleFeed.length && !showcase.isPending ? (
            <Empty icon="notifications-off-outline" title="Chưa có thông báo trong mục này" />
          ) : (
            visibleFeed.map((item, index) => {
              const unread = read.ready && !seen.has(item.id);
              return (
                <Reveal key={item.id} enabled={index < 4} distance={-6} delay={index * 32}>
                <Pressable row
                  onPress={() => {
                    if (read.ready) read.remember([item.id]);
                    if (item.href) router.push(item.href);
                  }}
                  style={({ pressed }) => [n.feedRow, unread && n.feedRowUnread, pressed && styles.pressed]}
                >
                  <View style={[n.feedIconBox, { backgroundColor: item.thumb ? colors.mist : item.accent }]}>
                    {item.thumb ? (
                      <Image source={item.thumb} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                    ) : (
                      <Ionicons name={item.icon} size={19} color={colors.paper} />
                    )}
                  </View>
                  <View style={styles.flex}>
                    <Text style={n.feedTitle} numberOfLines={2}>{item.title}</Text>
                    <Text style={n.feedDetail} numberOfLines={3}>{item.detail}</Text>
                    <Text style={n.feedTime}>{item.timeText}</Text>
                  </View>
                  {unread && <View style={n.unreadDot} />}
                </Pressable>
                </Reveal>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const n = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: colors.paper,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  headerTitle: { color: colors.navy, fontSize: 18, fontWeight: '700' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -1,
    right: -3,
    minWidth: 16,
    paddingHorizontal: 3,
    textAlign: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.red,
    color: colors.paper,
    fontSize: 9.5,
    fontWeight: '900',
  },
  orderSection: { padding: 12, gap: 10 },
  sectionHeading: { color: colors.navy, fontSize: 15.5, fontWeight: '700' },
  countPill: {
    backgroundColor: colors.blueDeep,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countPillText: { color: colors.paper, fontSize: 11, fontWeight: '800' },
  orderCard: {
    backgroundColor: colors.paper,
    borderRadius: 12,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  orderCardTitle: { color: colors.navy, fontSize: 14.5, fontWeight: '700', marginBottom: 4 },
  orderCardDesc: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  orderHighlight: { color: colors.teal, fontWeight: '700' },
  orderTime: { color: '#94A3B8', fontSize: 11.5, marginTop: 6 },
  orderBlueTile: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.blueDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  latestSection: { backgroundColor: colors.paper, paddingTop: 12 },
  latestTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  markAllText: { color: colors.ink, fontSize: 13.5, fontWeight: '600' },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 5,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: { borderBottomColor: colors.blueDeep },
  tabIconWrap: { alignItems: 'center', justifyContent: 'center' },
  tabUnread: {
    position: 'absolute',
    top: -4,
    right: -12,
    minWidth: 16,
    paddingHorizontal: 4,
    textAlign: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.red,
    color: colors.paper,
    fontSize: 9.5,
    fontWeight: '900',
  },
  tabLabel: { color: colors.muted, fontSize: 11, lineHeight: 14, textAlign: 'center', fontWeight: '500' },
  tabLabelActive: { color: colors.blueDeep, fontWeight: '700' },
  feedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    backgroundColor: colors.paper,
  },
  feedRowUnread: { backgroundColor: '#F8FAFF' },
  feedIconBox: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  feedTitle: { color: colors.ink, fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  feedDetail: { color: '#555555', fontSize: 12.5, lineHeight: 17.5, marginTop: 2 },
  feedTime: { color: '#94A3B8', fontSize: 11, marginTop: 5 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.blue, marginTop: 6 },
});
