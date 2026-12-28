import Animated, { useAnimatedReaction, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable, useReducedMotion } from '../../src/motion';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, coverPhoto, segment, type Cart, type Product } from '../../src/api';
import { GradientFill } from '../../src/gradient';
import { campaignImage, VoucherList, type Shop } from '../../src/offers';
import { useBuyerAction, useLocalList } from '../../src/session';
import { badgeLabels, collectionItems, shopCategories, shopResults, type ShopSlide, type ShopSort } from '../../src/shop-catalog';
import { ShopAvatar, ShopBanner, ShopCollection, ShopDetails } from '../../src/shop-display';
import { CompareBar, useBrowseActions } from '../../src/browse-tools';
import { Button, colors, confirmHaptic, Empty, Loading, Notice, ProductCard, styles, type Icon } from '../../src/ui';

type Tab = 'Shop' | 'Sản phẩm' | 'Danh mục' | 'Voucher';
type Row = { key: 'tabs' | 'home' | 'categories' | 'vouchers' | 'empty' } | { key: 'pair'; products: Product[] };
const tabs: Tab[] = ['Shop', 'Sản phẩm', 'Danh mục'];
const sticky = [1];

export default function ShopScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const query = useQuery({
    queryKey: ['shop', id],
    queryFn: ({ signal }) => api<Shop>('/catalog/shops/' + segment(id), { signal }),
  });
  const back = () => router.canGoBack() ? router.back() : router.replace('/');
  if (!query.data) return <View style={[s.page, { paddingTop: insets.top + 8, paddingHorizontal: 14 }]}>
    <Button title="Quay lại" icon="arrow-back" tone="quiet" onPress={back} />
    {query.isPending ? <Loading /> : <Notice error={query.error} retry={() => void query.refetch()} />}
  </View>;
  return <Storefront key={query.data.shopId} shop={query.data} onBack={back}
    refreshing={query.isRefetching} onRefresh={() => void query.refetch()} error={query.error} />;
}

function Storefront({ shop, onBack, refreshing, onRefresh, error }: {
  shop: Shop; onBack: () => void; refreshing: boolean; onRefresh: () => void; error: unknown;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const buyer = useBuyerAction();
  const followed = useLocalList('followed-shops', buyer.accountId, Infinity);
  const following = followed.items.includes(shop.shopId);
  const cart = useQuery({
    queryKey: ['cart', buyer.accountId],
    enabled: Boolean(buyer.token),
    queryFn: ({ signal }) => api<Cart>('/cart', { token: buyer.token, signal }),
    staleTime: 30_000,
  });
  const count = cart.data?.shopGroups.reduce((sum, group) =>
    sum + group.items.reduce((n, item) => n + item.quantity, 0), 0) ?? 0;
  const list = useRef<FlatList<Row>>(null);
  const offset = useSharedValue(0);
  const reduced = useReducedMotion();
  const [headerHeight, setHeaderHeight] = useState(128);
  const [details, setDetails] = useState(false);
  const [tab, setTab] = useState<Tab>('Shop');
  const [sort, setSort] = useState<ShopSort>('popular');
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState('');
  const [stock, setStock] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const onScroll = useAnimatedScrollHandler(e => { offset.set(e.contentOffset.y); });
  useAnimatedReaction(() => offset.get() >= headerHeight - 1, (active, prev) => {
    if (active !== (prev ?? false)) scheduleOnRN(setPinned, active);
  });
  useAnimatedReaction(() => offset.get() > headerHeight + 200, (active, prev) => {
    if (active !== (prev ?? false)) scheduleOnRN(setScrolled, active);
  });
  const returnTo = '/shops/' + segment(shop.shopSlug || shop.shopId);
  const actions = useBrowseActions(returnTo);
  const cover = campaignImage(shop.coverUrl) || (shop.products[0] && coverPhoto(shop.products[0]));
  const badge = badgeLabels[shop.badge ?? 'NONE'];
  const stats = shop.shopStats;
  const vouchers = shop.vouchers ?? [];
  const active = tab === 'Voucher' && !vouchers.length ? 'Shop' : tab;
  const categories = useMemo(() => shopCategories(shop.products), [shop.products]);
  const { slides, collections } = useMemo(() => {
    const blocks = (shop.storefrontLayout?.blocks ?? []).filter((b) => b.enabled !== false);
    const slides = blocks.flatMap((b) => b.type === 'HERO_BANNER' ? b.slides ?? [] : [])
      .filter((item) => campaignImage(item.imageUrl));
    const collections = blocks.filter((b) => b.type === 'PRODUCT_COLLECTION')
      .map((block) => ({ block, items: collectionItems(shop.products, block) })).filter(({ items }) => items.length);
    return { slides, collections };
  }, [shop]);
  const rows = useMemo(() => {
    const data: Row[] = [{ key: 'tabs' }];
    if (active === 'Danh mục') data.push({ key: 'categories' });
    else if (active === 'Voucher') data.push({ key: 'vouchers' });
    else {
      if (active === 'Shop') data.push({ key: 'home' });
      if (active === 'Sản phẩm' || !collections.length) {
        const products = active === 'Shop' ? shop.products : shopResults(shop.products, sort, term, category, stock);
        if (!products.length) data.push({ key: 'empty' });
        for (let i = 0; i < products.length; i += 2) data.push({ key: 'pair', products: products.slice(i, i + 2) });
      }
    }
    return data;
  }, [active, category, collections, shop.products, sort, stock, term]);

  function resetOffset() {
    if (offset.get() > headerHeight) list.current?.scrollToOffset({ offset: headerHeight, animated: false });
  }

  function selectTab(next: Tab, selected = '', order: ShopSort = 'popular') {
    Keyboard.dismiss();
    setTab(next);
    setTerm('');
    setCategory(selected);
    setSort(order);
    setStock(false);
    resetOffset();
  }

  function search(value: string) {
    setTerm(value);
    setTab('Sản phẩm');
    resetOffset();
  }

  function openSlide(slide: ShopSlide) {
    const target = shop.products.find((p) => p.id === slide.targetProductId);
    if (target) return router.push({ pathname: '/products/[id]', params: { id: target.id } });
    const cat = categories.find((c) => c.title === slide.targetSubCategory ||
      c.items.some((item) => slide.targetSubCategory && item.subCategory === slide.targetSubCategory));
    selectTab('Sản phẩm', cat?.title);
  }

  function toggleFollow() {
    if (!buyer.requireToken(returnTo) || !followed.ready) return;
    followed.update(shop.shopId);
    confirmHaptic();
  }

  const metrics: [Icon, string][] = stats?.totalReviews ? [
    ['chatbubbles-outline', stats.totalReviews.toLocaleString('vi-VN') + ' đánh giá'],
    ['shield-checkmark-outline', stats.avgTrustScorePercent + '% tin cậy'],
    ['return-up-back-outline', stats.replyRatePercent + '% phản hồi'],
  ] : [['information-circle-outline', 'Giới thiệu và chính sách Shop']];

  const identity = <View style={s.identity} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
    <View style={s.identityLine}>
      <Pressable style={s.brand} accessibilityRole="button" accessibilityLabel={'Chi tiết ' + shop.shopName} onPress={() => setDetails(true)}>
        <View style={s.logo}>
          <ShopAvatar shop={shop} />
          {!!badge && <Text style={[s.badge, shop.badge === 'MALL' && s.mall]}>{badge}</Text>}
        </View>
        <View style={styles.flex}>
          <View style={s.titleLine}>
            <Text numberOfLines={2} style={s.shopName}>{shop.shopName}</Text>
            <Ionicons name="chevron-forward" size={15} color="white" />
          </View>
          <View style={s.ratingLine}>
            {!!stats?.totalReviews && stats.avgTrustRating > 0 && <>
              <Ionicons name="star" size={13} color="#FFCE55" />
              <Text style={s.rating}>{stats.avgTrustRating.toFixed(1)}</Text>
              <View style={s.divider} />
            </>}
            <Text style={s.secondary}>{shop.products.length} sản phẩm</Text>
          </View>
        </View>
      </Pressable>
      <View style={s.actions}>
        <Pressable onPress={toggleFollow} disabled={buyer.loading || !followed.ready} accessibilityRole="button"
          accessibilityState={{ selected: following }} style={[s.action, !following && s.actionPrimary]}>
          <Ionicons name={following ? 'checkmark' : 'add'} size={15} color={following ? 'white' : colors.blueDeep} />
          <Text style={[s.actionLabel, !following && s.primaryLabel]}>{following ? 'Đã theo dõi' : 'Theo dõi'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={s.action} onPress={() => router.push({ pathname: '/assistant', params: { shopName: shop.shopName, shopId: shop.shopId } })}>
          <Ionicons name="sparkles-outline" size={14} color="white" /><Text style={s.actionLabel}>Hỏi AI</Text>
        </Pressable>
      </View>
    </View>
    <Pressable onPress={() => setDetails(true)} accessibilityRole="button" style={s.metrics}>
      {metrics.map(([icon, text]) => <View key={icon} style={s.metric}>
        <Ionicons name={icon} size={13} color="#E3F0FF" />
        <Text style={s.metricText}>{text}</Text>
      </View>)}
    </Pressable>
  </View>;

  function filter(label: string, selected: boolean, onPress: () => void, icon?: Icon) {
    const color = selected ? colors.blueDeep : '#515966';
    return <Pressable style={s.filter} accessibilityRole="button" accessibilityState={{ selected }}
      onPress={() => { onPress(); resetOffset(); }}>
      <Text style={[s.filterText, { color }, selected && s.bold]}>{label}</Text>
      {icon && <Ionicons name={icon} size={13} color={color} />}
    </Pressable>;
  }

  function renderRow({ item }: { item: Row }) {
    if (item.key === 'tabs') return <View style={[s.navigation, !pinned && s.rounded]}>
      <View style={s.tabs} accessibilityRole="tablist">
        {(vouchers.length ? [...tabs, 'Voucher' as const] : tabs).map((label) =>
          <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: active === label }}
            onPress={() => active === label ? list.current?.scrollToOffset({ offset: 0, animated: !reduced }) : selectTab(label)}
            style={({ pressed }) => [s.tab, pressed && styles.pressed]}>
            <Text style={[s.tabText, active === label && s.selected]}>{label}</Text>
            {active === label && <View style={s.indicator} />}
          </Pressable>)}
      </View>
      {active === 'Sản phẩm' && <>
        <View style={s.filters}>
          {filter('Phổ biến', sort === 'popular', () => setSort('popular'))}
          {filter('Đánh giá', sort === 'rating', () => setSort('rating'))}
          {filter('Giá', sort === 'low' || sort === 'high', () => setSort(sort === 'low' ? 'high' : 'low'),
            sort === 'low' ? 'arrow-up' : sort === 'high' ? 'arrow-down' : 'swap-vertical')}
          {filter('Còn hàng', stock, () => setStock(!stock), stock ? 'checkmark' : undefined)}
        </View>
        {!!category && <Pressable accessibilityRole="button" accessibilityLabel={'Bỏ lọc ' + category}
          onPress={() => { setCategory(''); resetOffset(); }} style={s.categoryFilter}>
          <Text style={s.link}>{category}</Text><Ionicons name="close" size={15} color={colors.blueDeep} />
        </Pressable>}
      </>}
    </View>;
    if (item.key === 'pair') return <View style={s.pair}>
      {item.products.map((product) => <ProductCard product={product} key={product.id} dense actions={actions} inShop />)}
      {item.products.length === 1 && <View style={styles.flex} />}
    </View>;
    if (item.key === 'empty') return <View style={s.content}>
      <Empty title={shop.products.length ? 'Không tìm thấy sản phẩm phù hợp' : 'Shop chưa có sản phẩm'}
        icon="search-outline" action={shop.products.length ? <Button title="Xem tất cả sản phẩm" tone="quiet" onPress={() => selectTab('Sản phẩm')} /> : undefined} />
    </View>;
    if (item.key === 'categories') return <View style={s.content}>
      <View style={s.panel}>
        {categories.map(({ title, items }) => <Pressable key={title} onPress={() => selectTab('Sản phẩm', title)}
          accessibilityRole="button" style={s.categoryRow}>
          <Image source={coverPhoto(items[0])} style={s.thumb} contentFit="cover" cachePolicy="memory-disk" />
          <Text numberOfLines={2} style={s.categoryText}>{title}</Text>
          <Text style={s.count}>({items.length})</Text>
          <View style={styles.flex} /><Ionicons name="chevron-forward" size={17} color={colors.muted} />
        </Pressable>)}
        {!categories.length && <Empty title="Shop chưa có danh mục" icon="grid-outline" />}
      </View>
    </View>;
    if (item.key === 'vouchers') return <View style={[s.content, s.vouchers]}>
      <VoucherList vouchers={vouchers} shop={shop} returnTo={returnTo} />
      <Button title="Kho voucher của tôi" icon="ticket-outline" tone="quiet"
        onPress={() => router.push({ pathname: '/account', params: { section: 'voucher' } })} />
    </View>;
    return <View style={s.content}>
      {!!vouchers.length && <View style={[s.panel, s.tickets]}>
        <Pressable onPress={() => selectTab('Voucher')} accessibilityRole="button" style={s.heading}>
          <Ionicons name="ticket-outline" size={17} color={colors.blueDeep} />
          <Text style={s.headingText}>Voucher của Shop</Text>
          <Text style={s.link}>Xem tất cả</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.blueDeep} />
        </Pressable>
        <VoucherList compact vouchers={vouchers} shop={shop} returnTo={returnTo} />
      </View>}
      {!!slides.length && <ShopBanner slides={slides} onOpen={openSlide} />}
      {collections.map(({ block, items }) => <ShopCollection key={block.id} title={block.title || 'Shop gợi ý'} products={items}
        onOpen={() => selectTab('Sản phẩm', '', block.selectionMode === 'BEST_PRICE' ? 'low' : 'rating')} />)}
      {collections.length ? <View style={s.all}><Button title="Xem tất cả sản phẩm" tone="quiet"
        onPress={() => selectTab('Sản phẩm')} /></View> :
        <Pressable style={s.heading} accessibilityRole="button" onPress={() => selectTab('Sản phẩm')}>
          <Text style={s.headingText}>Sản phẩm của Shop</Text>
          <Text style={s.link}>Sắp xếp và lọc</Text><Ionicons name="options-outline" size={15} color={colors.blueDeep} />
        </Pressable>}
    </View>;
  }

  return <View style={s.page}>
    <StatusBar style="light" />
    <View pointerEvents="none" style={[s.cover, { height: insets.top + 54 + headerHeight + 15 }]}>
      {cover && <Image source={cover} style={StyleSheet.absoluteFill} blurRadius={4} contentFit="cover" cachePolicy="memory-disk" />}
      <GradientFill colors={[{ offset: '0%', color: '#06162B', opacity: .44 }, { offset: '100%', color: '#081E44', opacity: .88 }]} />
    </View>
    <View style={[s.toolbar, { paddingTop: insets.top, height: insets.top + 54 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={s.tool}>
        <Ionicons name="arrow-back" size={24} color="white" />
      </Pressable>
      <View style={s.search}>
        <Ionicons name="search-outline" size={18} color="#FFFFFF" />
        <TextInput style={s.input} placeholder="Tìm trong Shop" placeholderTextColor="#EDF4FF"
          value={term} onChangeText={search} returnKeyType="search" autoCorrect={false}
          onSubmitEditing={() => search(term)} accessibilityLabel="Tìm trong Shop" />
        {!!term && <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm" hitSlop={8} onPress={() => search('')}>
          <Ionicons name="close-circle" size={17} color="white" /></Pressable>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Giỏ hàng" style={s.tool} onPress={() => router.push('/cart')}>
        <Ionicons name="cart-outline" size={24} color="white" />
        {count > 0 && <Text style={s.counter}>{count > 99 ? '99+' : count}</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Thông tin Shop" style={s.tool} onPress={() => setDetails(true)}>
        <Ionicons name="ellipsis-horizontal" size={22} color="white" />
      </Pressable>
    </View>
    <Animated.FlatList ref={list} data={rows} keyExtractor={(row) => row.key === 'pair' ? row.products[0].id : row.key}
      renderItem={renderRow} ListHeaderComponent={identity} stickyHeaderIndices={sticky}
      ListFooterComponent={<View style={{ backgroundColor: colors.canvas, minHeight: Math.max(insets.bottom, 20) }}>
        <Notice error={error} retry={onRefresh} /></View>}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
      onScroll={onScroll} scrollEventThrottle={16}
      refreshing={refreshing} onRefresh={onRefresh} />
    {scrolled && <Pressable accessibilityRole="button" accessibilityLabel="Về đầu Shop"
      style={[s.top, { bottom: insets.bottom + 16 }]} onPress={() => list.current?.scrollToOffset({ offset: 0, animated: !reduced })}>
      <Ionicons name="arrow-up" size={21} color={colors.blueDeep} />
    </Pressable>}
    <CompareBar selection={actions.compare} bottom={insets.bottom} />
    {details && <ShopDetails shop={shop} onClose={() => setDetails(false)} />}
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#2358A1' },
  toolbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5 },
  tool: { width: 39, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, borderRadius: 9, gap: 6,
    backgroundColor: '#07182E66', marginHorizontal: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: '#FFFFFF65' },
  input: { color: 'white', fontSize: 14, flex: 1, height: 35, paddingVertical: 0 },
  counter: { position: 'absolute', right: -1, top: 1, borderRadius: 10, minWidth: 17, paddingHorizontal: 4, lineHeight: 16,
    fontSize: 10.5, fontWeight: '700', textAlign: 'center', backgroundColor: colors.blue, color: 'white' },
  identity: { paddingTop: 6, paddingHorizontal: 13, paddingBottom: 13 },
  identityLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  logo: { alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  badge: { position: 'absolute', bottom: -4, paddingHorizontal: 5, borderRadius: 4, color: 'white',
    fontSize: 9.5, lineHeight: 15, fontWeight: '700', backgroundColor: colors.blue },
  mall: { backgroundColor: '#1F379D' },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  shopName: { flexShrink: 1, color: 'white', fontSize: 16, lineHeight: 21, fontWeight: '700' },
  ratingLine: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  rating: { color: 'white', fontWeight: '700', fontSize: 12.5 },
  divider: { height: 11, width: 1, backgroundColor: '#FFFFFF65', marginHorizontal: 4 },
  secondary: { color: 'white', fontSize: 12, flexShrink: 1 },
  actions: { gap: 6 },
  action: { minWidth: 88, paddingHorizontal: 5, minHeight: 30, borderRadius: 6, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 3, borderWidth: 1, borderColor: '#FFFFFFDB', backgroundColor: '#08152D33' },
  actionPrimary: { backgroundColor: 'white' },
  actionLabel: { color: 'white', fontSize: 12, fontWeight: '600' },
  primaryLabel: { color: colors.blueDeep },
  metrics: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, marginTop: 13, flexWrap: 'wrap' },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 5, backgroundColor: '#FFFFFF1C', paddingHorizontal: 6, paddingVertical: 4 },
  metricText: { fontSize: 10.8, color: 'white', fontWeight: '500' },
  navigation: { backgroundColor: 'white', overflow: 'hidden' },
  rounded: { borderTopLeftRadius: 15, borderTopRightRadius: 15 },
  tabs: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  tab: { flex: 1, minHeight: 45, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: colors.ink, fontSize: 14 },
  selected: { color: colors.blueDeep, fontWeight: '700' },
  indicator: { position: 'absolute', bottom: 0, height: 2.5, left: '13%', right: '13%', borderRadius: 3, backgroundColor: colors.blue },
  filters: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  filter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 40 },
  filterText: { fontSize: 12.5 },
  bold: { fontWeight: '600' },
  categoryFilter: { flexDirection: 'row', alignSelf: 'flex-start', gap: 8, paddingHorizontal: 10, paddingVertical: 6, margin: 8,
    backgroundColor: colors.mist, borderRadius: 6, alignItems: 'center' },
  content: { backgroundColor: colors.canvas },
  panel: { marginHorizontal: 8, marginTop: 8, borderRadius: 10, backgroundColor: 'white', overflow: 'hidden' },
  tickets: { paddingBottom: 11 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, minHeight: 43 },
  headingText: { flex: 1, fontSize: 14.5, fontWeight: '600', color: colors.ink },
  link: { color: colors.blueDeep, fontSize: 12 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, marginHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  thumb: { height: 43, width: 43, borderRadius: 6, backgroundColor: colors.mist },
  categoryText: { color: colors.ink, fontSize: 14, flexShrink: 1 },
  count: { fontSize: 13, color: colors.muted },
  pair: { flexDirection: 'row', paddingTop: 6, paddingHorizontal: 6, gap: 6, backgroundColor: colors.canvas },
  vouchers: { padding: 10, gap: 12 },
  all: { margin: 9 },
  top: { position: 'absolute', right: 14, width: 40, height: 40, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center',
    borderRadius: 20, borderWidth: 1, borderColor: colors.line, elevation: 3 },
});
