import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable } from '../../src/motion';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { Skeleton } from '../../src/skeleton';
import { FlatList, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, webAsset, type Cart } from '../../src/api';
import { catalogFilters, defaultShortcuts, type CategoryShortcut } from '../../src/catalog-navigation';
import { CompareBar, useBrowseActions } from '../../src/browse-tools';
import { campaignTime, campaignState } from '../../src/campaign-timing';
import { searchCatalog } from '../../src/discovery';
import { GradientFill } from '../../src/gradient';
import { showcaseCampaigns, useCampaignShowcase } from '../../src/offers';
import { useBuyer } from '../../src/session';
import { colors, Empty, Loading, Notice, ProductCard, styles, type Icon } from '../../src/ui';

const mallShortcuts: Array<{ id: string; label: string; icon: Icon; tint: string; color: string }> = [
  { id: 'premium', label: 'MIXI\nPREMIUM', icon: 'diamond', tint: '#FEF3C7', color: '#D97706' },
  { id: 'hot', label: 'SĂN DEAL\nSIÊU HOT', icon: 'flame', tint: '#FFF1F2', color: '#E11D48' },
  { id: 'new', label: 'THƯƠNG HIỆU\nCHÍNH HÃNG', icon: 'ribbon', tint: '#EFF6FF', color: '#1D4ED8' },
  { id: 'beauty', label: 'MỸ PHẨM\nCHUẨN AUTH', icon: 'sparkles', tint: '#ECFDF5', color: '#059669' },
  { id: 'flash', label: 'FLASH\nSALE', icon: 'flash', tint: '#DBEAFE', color: '#1E3A8A' },
];

const circleCategories = [
  { key: 'all', label: 'Tất cả\nMall', image: webAsset('/tiki-ui/cat-mall-clay.png'), slug: undefined },
  { key: 'men', label: 'Thời Trang\nNam', image: webAsset('/tiki-ui/cat-men.jpg'), gender: 'MALE' },
  { key: 'women', label: 'Thời Trang\nNữ', image: webAsset('/tiki-ui/cat-women.jpg'), gender: 'FEMALE' },
  { key: 'skincare', label: 'Sắc Đẹp &\nSkincare', image: webAsset('/tiki-ui/cat-skincare.jpg'), aiCategory: 'SKINCARE' },
  { key: 'lipstick', label: 'Son Môi &\nTrang Điểm', image: webAsset('/tiki-ui/cat-lipstick.jpg'), aiCategory: 'LIPSTICK' },
  { key: 'jacket', label: 'Áo Khoác &\nBlazer', image: webAsset('/tiki-ui/cat-jacket.png'), keyword: 'áo khoác' },
] as const;

export default function MallScreen() {
  const router = useRouter();
  const actions = useBrowseActions('/mall');
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { token, accountId } = useBuyer();
  const [selectedCircle, setSelectedCircle] = useState('all');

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

  const categoryTree = useQuery({
    queryKey: ['catalog-categories'],
    queryFn: ({ signal }) => api<CategoryShortcut[]>('/catalog/categories', { signal }),
    staleTime: 5 * 60_000,
  });
  const shortcuts = categoryTree.data?.length ? categoryTree.data : defaultShortcuts;
  const showcase = useCampaignShowcase(focused);
  const now = campaignTime(showcase.data?.serverTime, showcase.dataUpdatedAt, Date.now());
  const featuredCampaign = showcaseCampaigns(showcase.data).find((campaign) => campaignState(campaign, now) === 'ACTIVE');

  const activeCircle = circleCategories.find((c) => c.key === selectedCircle);
  const matchedShortcut = useMemo(() => {
    if (!activeCircle || activeCircle.key === 'all') return undefined;
    if ('gender' in activeCircle && activeCircle.gender) {
      return shortcuts.find((s) => s.targetGender === activeCircle.gender);
    }
    if ('aiCategory' in activeCircle && activeCircle.aiCategory) {
      const category = activeCircle.aiCategory;
      const node = shortcuts.find((s) => s.aiCategory === category || s.aiCategories?.includes(category));
      return node && { ...node, aiCategories: [category] };
    }
    return undefined;
  }, [activeCircle, shortcuts]);

  const filters = catalogFilters(
    activeCircle && 'keyword' in activeCircle ? activeCircle.keyword ?? '' : '',
    matchedShortcut,
    undefined,
  );

  const catalog = useQuery({
    queryKey: ['mall-catalog', selectedCircle, filters],
    queryFn: ({ signal }) => searchCatalog(filters, signal),
  });

  const mallBanners = [
    webAsset('/tiki-ui/banner-real-mall-models.jpg'),
    webAsset(featuredCampaign?.bannerImageUrl),
    webAsset('/tiki-ui/banner-real-couple-deal.jpg'),
  ].filter((u): u is string => Boolean(u));
  const mallBannerHeight = Math.round((width * 9) / 16);
  const spotlightHeight = Math.round(((width - 20) * 9) / 16);

  const header = (
    <View style={m.headerWrap}>
      {/* Edge-to-Edge Full-Art 16:9 Mall Hero Carousel (L'Oréal Paris × MIXI Mall & Real-People Posters!) */}
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
        {mallBanners.map((uri) => (
          <Pressable
            key={uri}
            onPress={() => featuredCampaign
              ? router.push({ pathname: '/campaigns/[slug]', params: { slug: featuredCampaign.slug } })
              : router.push('/search')}
            style={{ width, height: mallBannerHeight, backgroundColor: colors.navy }}
          >
            <Image source={uri} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          </Pressable>
        ))}
      </ScrollView>

      {/* 3-Promise Bar (Exact Shopee Mall: Trả hàng 30 ngày | Chính hãng 100% | Giao miễn phí) */}
      <View style={m.promiseBar}>
        <View style={m.promiseItem}>
          <Ionicons name="return-up-back" size={14} color={colors.navy} />
          <Text style={m.promiseText}>Đổi trả 30 ngày</Text>
        </View>
        <View style={m.promiseItem}>
          <Ionicons name="shield-checkmark" size={14} color={colors.navy} />
          <Text style={m.promiseText}>Chính hãng 100%</Text>
        </View>
        <View style={m.promiseItem}>
          <Ionicons name="car" size={14} color={colors.navy} />
          <Text style={m.promiseText}>Freeship 99K</Text>
        </View>
      </View>

      {/* 5 Mall Shortcut Tiles (Exact Shopee Mall 12_mall.png!) */}
      <View style={m.shortcutStrip}>
        {mallShortcuts.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => {
              if (item.id === 'flash' && featuredCampaign) {
                router.push({ pathname: '/campaigns/[slug]', params: { slug: featuredCampaign.slug } });
              } else if (item.id === 'beauty') {
                setSelectedCircle('skincare');
              } else if (item.id === 'hot' || item.id === 'flash') {
                router.push({ pathname: '/account', params: { section: 'voucher' } });
              } else if (item.id === 'new') {
                router.push({ pathname: '/search', params: { mode: 'browse', filter: 'shops' } });
              } else if (item.id === 'premium') {
                router.push({ pathname: '/search', params: { mode: 'browse', order: 'rating' } });
              } else {
                setSelectedCircle('all');
              }
            }}
            style={({ pressed }) => [m.shortcutCol, pressed && styles.pressed]}
          >
            <View style={[m.shortcutBox, { backgroundColor: item.tint }]}>
              <Ionicons name={item.icon} size={22} color={item.color} />
            </View>
            <Text numberOfLines={2} style={m.shortcutText}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Full-Art Spotlight Brand Banner (MIXI Beauty 12.12 KOL Poster — zero colliding scrim!) */}
      <Pressable
        onPress={() => featuredCampaign
          ? router.push({ pathname: '/campaigns/[slug]', params: { slug: featuredCampaign.slug } })
          : setSelectedCircle('skincare')}
        style={({ pressed }) => [m.spotlightBanner, { height: spotlightHeight }, pressed && styles.pressed]}
      >
        <Image
          source={webAsset(featuredCampaign?.bannerImageUrl || '/tiki-ui/banner-beauty.jpg')}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      </Pressable>

      {/* Circular Category Rail (Exact Shopee Mall "Danh mục" in 12_mall.png!) */}
      <View style={m.categoryBlock}>
        <View style={styles.between}>
          <Text style={m.sectionHeading}>Danh mục MIXI Mall</Text>
          <Pressable onPress={() => router.push('/search')} style={styles.row}>
            <Text style={styles.muted}>Xem thêm</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.muted} />
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={m.circleRail}>
          {circleCategories.map((cat) => {
            const active = selectedCircle === cat.key;
            return (
              <Pressable
                key={cat.key}
                onPress={() => setSelectedCircle(cat.key)}
                style={({ pressed }) => [m.circleItem, pressed && styles.pressed]}
              >
                <View style={[m.circleImgBox, active && m.circleImgActive]}>
                  {cat.image ? (
                    <Image source={cat.image} style={m.circleImg} contentFit="cover" cachePolicy="memory-disk" />
                  ) : (
                    <Ionicons name="grid" size={24} color={colors.navy} />
                  )}
                </View>
                <Text numberOfLines={2} style={[m.circleLabel, active && m.circleLabelActive]}>
                  {cat.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={m.gridTitleBar}>
        <View style={m.navyAccent} />
        <Text style={m.gridTitle}>SIÊU SALE THƯƠNG HIỆU CHÍNH HÃNG</Text>
      </View>
    </View>
  );

  return (
    <View style={m.page}>
      <StatusBar style="light" />
      {/* Deep Navy / Cobalt Gradient Mall Top Bar */}
      <View style={[m.topBar, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
        <GradientFill colors={['#09122B', '#14295E']} />
        <Pressable onPress={() => router.push('/search')} style={m.searchBar}>
          <Ionicons name="search-outline" size={19} color={colors.navy} />
          <Text numberOfLines={1} style={m.searchText}>MIXI Mall · Chính hãng 100%</Text>
          <Pressable onPress={() => router.push({ pathname: '/search', params: { mode: 'visual' } })} hitSlop={8}>
            <Ionicons name="camera-outline" size={20} color={colors.muted} />
          </Pressable>
        </Pressable>
        <Pressable onPress={() => router.push('/cart')} style={m.cartBtn}>
          <Ionicons name="cart-outline" size={24} color={colors.paper} />
          {cartCount > 0 && <Text style={m.cartBadge}>{cartCount > 99 ? '99+' : cartCount}</Text>}
        </Pressable>
      </View>

      <FlatList
        data={catalog.data ?? []}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={m.columns}
        contentContainerStyle={{ paddingBottom: 20 }}
        ListHeaderComponent={header}
        refreshing={catalog.isRefetching}
        onRefresh={() => void catalog.refetch()}
        renderItem={({ item }) => <ProductCard product={item} dense actions={actions} />}
        ListEmptyComponent={
          catalog.isPending ? <Skeleton kind="grid" /> : catalog.isError
            ? <View style={{ padding: 12 }}><Notice error={catalog.error} retry={() => void catalog.refetch()} /></View>
            : <Empty icon="bag-handle-outline" title="Chưa có sản phẩm trong danh mục này" />
        }
      />
      <CompareBar selection={actions.compare} />
    </View>
  );
}

const m = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: {
    backgroundColor: colors.navy,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 9,
    gap: 10,
  },
  searchBar: {
    flex: 1,
    height: 36,
    borderRadius: 6,
    backgroundColor: colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  searchText: { flex: 1, color: colors.navy, fontSize: 13.5, fontWeight: '700' },
  cartBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  cartBadge: {
    position: 'absolute',
    top: -1,
    right: -2,
    minWidth: 17,
    paddingHorizontal: 4,
    textAlign: 'center',
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: colors.red,
    borderWidth: 1.5,
    borderColor: colors.paper,
    color: colors.paper,
    fontSize: 9.5,
    fontWeight: '900',
  },
  headerWrap: { gap: 8, marginBottom: 8 },
  mallBannerBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: colors.navy,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  mallBannerBadgeText: { color: '#FDE047', fontSize: 10, fontWeight: '800' },
  promiseBar: {
    backgroundColor: colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  promiseItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  promiseText: { color: colors.ink, fontSize: 11.5, fontWeight: '600' },
  shortcutStrip: {
    backgroundColor: colors.paper,
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 12,
    justifyContent: 'space-between',
  },
  shortcutCol: { flex: 1, alignItems: 'center', gap: 6 },
  shortcutBox: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  shortcutText: { color: colors.ink, fontSize: 9.5, lineHeight: 13, fontWeight: '700', textAlign: 'center' },
  spotlightBanner: {
    marginHorizontal: 10,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.navy,
    elevation: 2,
  },
  categoryBlock: { backgroundColor: colors.paper, paddingVertical: 12, paddingHorizontal: 12, gap: 10 },
  sectionHeading: { color: colors.navy, fontSize: 15, fontWeight: '800' },
  circleRail: { gap: 14 },
  circleItem: { width: 68, alignItems: 'center', gap: 6 },
  circleImgBox: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.canvas,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleImgActive: { borderColor: colors.blueDeep, backgroundColor: colors.mist },
  circleImg: { width: '100%', height: '100%' },
  circleLabel: { color: colors.ink, fontSize: 11, lineHeight: 14, textAlign: 'center', fontWeight: '500' },
  circleLabelActive: { color: colors.blueDeep, fontWeight: '800' },
  gridTitleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.paper,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  navyAccent: { width: 4, height: 16, borderRadius: 2, backgroundColor: colors.navy },
  gridTitle: { color: colors.navy, fontSize: 13.5, fontWeight: '900', letterSpacing: .3 },
  columns: { gap: 7, paddingHorizontal: 8, marginBottom: 7 },
});
