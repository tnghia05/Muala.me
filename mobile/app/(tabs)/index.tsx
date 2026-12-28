import Animated, { useAnimatedStyle, useAnimatedScrollHandler, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Skeleton } from '../../src/skeleton';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { CartBadge, FeedbackToast } from '../../src/shopping-motion';
import { MotionPress as Pressable, useMotionLoop, useReducedMotion } from '../../src/motion';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, coverPhoto, productPrice, vnd, webAsset, type Cart, type Product, type Profile } from '../../src/api';
import { CompareBar, useBrowseActions } from '../../src/browse-tools';
import { hasStock, score } from '../../src/browse';
import { campaignState, campaignTime, flashState } from '../../src/campaign-timing';
import { catalogFilters, defaultShortcuts, type CategoryShortcut } from '../../src/catalog-navigation';
import { searchCatalog } from '../../src/discovery';
import { GradientFill } from '../../src/gradient';
import { HomeBackdrop, HomeBag, homeCanvas } from '../../src/home-backdrop';
import { campaignImage, showcaseCampaigns, useCampaignShowcase } from '../../src/offers';
import { useBuyer } from '../../src/session';
import { Button, colors, Empty, Notice, styles } from '../../src/ui';
import { HomeFeedTabs, HomeProductCard } from '../../src/home-feed';
import { HomeQuickCart } from '../../src/home-quick-cart';

function BannerArt({ image, index, stride, scroll }: {
  image: string; index: number; stride: number; scroll: SharedValue<number>;
}) {
  const reduced = useReducedMotion();
  const parallax = useAnimatedStyle(() => {
    const position = scroll.get() / stride - index;
    return { transform: [{ translateX: reduced ? 0 : 8 * Math.min(1, Math.max(-1, position)) },
      { scale: reduced ? 1 : 1.07 }] };
  });
  return <Animated.View style={[StyleSheet.absoluteFill, parallax]}>
    <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk"
      transition={reduced ? 0 : 150} />
  </Animated.View>;
}

function MiniFlashClock({ target, endsAt, serverTime, fetchedAt, focused }: {
  target?: string; endsAt?: string; serverTime?: string; fetchedAt: number; focused: boolean;
}) {
  const [nowTick, setNowTick] = useState(Date.now);
  const slotEnd = target ? Date.parse(target) : Infinity;
  const campEnd = endsAt ? Date.parse(endsAt) : Infinity;
  const end = Math.min(Number.isFinite(slotEnd) ? slotEnd : Infinity, Number.isFinite(campEnd) ? campEnd : Infinity);

  useEffect(() => {
    if (!focused || !Number.isFinite(end)) return;
    setNowTick(Date.now());
    const id = setInterval(() => setNowTick(Date.now()), 1_000);
    return () => clearInterval(id);
  }, [end, focused]);

  if (!Number.isFinite(end)) return null;
  const sec = Math.max(0, Math.ceil((end - campaignTime(serverTime, fetchedAt, nowTick)) / 1_000));
  const h = String(Math.floor(sec / 3_600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3_600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return (
    <View style={hStyles.clockRow}>
      <Text style={hStyles.clockBox}>{h}</Text>
      <Text style={hStyles.clockSep}>:</Text>
      <Text style={hStyles.clockBox}>{m}</Text>
      <Text style={hStyles.clockSep}>:</Text>
      <Text style={hStyles.clockBox}>{s}</Text>
    </View>
  );
}

const emptyList: Product[] = [];

type FeedTabKey = 'all' | 'discount' | 'rating' | string;

export default function HomeScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { token, accountId } = useBuyer();
  const actions = useBrowseActions('/');
  const profile = useQuery({
    queryKey: ['profile', accountId],
    enabled: !!token && focused,
    staleTime: 60_000,
    queryFn: ({ signal }) => api<Profile>('/auth/me', { token, signal }),
  });
  const address = profile.data?.addresses?.find((a) => a.isDefault) ?? profile.data?.addresses?.[0];
  const reduced = useReducedMotion();
  const pageY = useSharedValue(0);
  const skyPhase = useMotionLoop(9600);
  const heroHeight = useSharedValue(0);
  // Only the pinned ribbon stays in motion after the shortcuts scroll out of view.
  const heroPhase = useDerivedValue(() =>
    pageY.get() > heroHeight.get() + 16 ? 0 : skyPhase.get(),
  );
  const bannerX = useSharedValue(0);
  const shortcutProgress = useSharedValue(0);
  const pageScroll = useAnimatedScrollHandler(e => { pageY.set(e.contentOffset.y); });
  const bannerScroll = useAnimatedScrollHandler(e => { bannerX.set(e.contentOffset.x); });
  const shortcutScroll = useAnimatedScrollHandler(e => {
    const max = Math.max(1, e.contentSize.width - e.layoutMeasurement.width);
    shortcutProgress.set(Math.max(0, Math.min(1, e.contentOffset.x / max)));
  });
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: shortcutProgress.get() * 18 }] }));
  const searchScale = useAnimatedStyle(() => {
    const p = reduced ? 0 : Math.max(0, Math.min(1, pageY.get() / 110));
    return { transform: [{ scaleY: 1 - .06 * p }, { scaleX: 1 - .02 * p }] };
  });
  const [activeFeedTab, setActiveFeedTab] = useState<FeedTabKey>('all');
  const [quickItem, setQuickItem] = useState<Product>();
  const [added, setAdded] = useState<{ id: number; quantity: number }>();
  useEffect(() => {
    setQuickItem(undefined);
    setAdded(undefined);
  }, [accountId]);

  const categoryTree = useQuery({
    queryKey: ['catalog-categories'],
    queryFn: ({ signal }) => api<CategoryShortcut[]>('/catalog/categories', { signal }),
    staleTime: 5 * 60_000,
  });
  const cart = useQuery({
    queryKey: ['cart', accountId],
    queryFn: ({ signal }) => api<Cart>('/cart', { signal, token }),
    enabled: Boolean(token && focused),
    staleTime: 30_000,
  });
  const showcase = useCampaignShowcase(focused);

  const cartCount = cart.data?.shopGroups.reduce(
    (sum, g) => sum + g.items.reduce((sub, i) => sub + i.quantity, 0),
    0,
  ) ?? 0;

  const shortcuts = categoryTree.data?.length ? categoryTree.data : defaultShortcuts;
  const activeCategory = shortcuts.find((entry) => entry.slug === activeFeedTab);
  const filters = catalogFilters('', activeCategory, undefined);

  const catalog = useQuery({
    queryKey: ['catalog', filters],
    queryFn: ({ signal }) => searchCatalog(filters, signal),
  });

  const now = campaignTime(showcase.data?.serverTime, showcase.dataUpdatedAt, Date.now());
  const campaigns = showcaseCampaigns(showcase.data).filter((c) => campaignState(c, now) !== 'ENDED');
  const featured = campaigns.find((c) => campaignState(c, now) === 'ACTIVE') ?? campaigns[0];
  const campaign = showcase.data?.featuredCampaign;
  const activeSlot = campaign && campaign.slug === featured?.slug
    ? campaign.flashSlots?.find((slot) => flashState(slot, campaignState(campaign, now), now) === 'ACTIVE')
    : undefined;
  const flashDeals = (activeSlot?.items ?? []).filter((d) => d.remainingQuota > 0).slice(0, 2);

  const allProducts = catalog.data ?? emptyList;
  const displayedProducts = useMemo(() => {
    if (activeFeedTab === 'discount') {
      return allProducts.filter((p) => productPrice(p).original != null);
    }
    if (activeFeedTab === 'rating') {
      return [...allProducts]
        .filter((p) => (p.reviewSummary?.reviewCount ?? 0) > 0)
        .sort((a, b) => score(b) - score(a));
    }
    return [...allProducts].sort((a, b) => Number(hasStock(b)) - Number(hasStock(a)));
  }, [activeFeedTab, allProducts]);

  const topRated = useMemo(() => allProducts.filter((p) => hasStock(p) && score(p) > 0)
    .sort((a, b) => score(b) - score(a)).slice(0, 2), [allProducts]);

  const promoBanners = campaigns.map((campaign) => ({
    key: campaign.slug, label: campaign.name, image: campaignImage(campaign.bannerImageUrl),
    onPress: () => router.push({ pathname: '/campaigns/[slug]', params: { slug: campaign.slug } }),
  })).filter((b) => b.image);
  const today = new Date(now + 7 * 3600_000);
  if (today.getUTCMonth() === 11 && today.getUTCDate() <= 25) promoBanners.push({
    key: 'festive', label: 'MIXI mùa Giáng sinh', image: webAsset('/tiki-ui/banner-real-noel-squad.jpg'),
    onPress: () => router.navigate({ pathname: '/account', params: { section: 'voucher' } }),
  });
  promoBanners.push({
    key: 'beauty', label: 'Khám phá sản phẩm làm đẹp', image: webAsset('/tiki-ui/banner-real-mall-models.jpg'),
    onPress: () => router.navigate('/mall'),
  }, {
    key: 'fashion', label: 'Khám phá thời trang', image: webAsset('/tiki-ui/banner-real-couple-deal.jpg'),
    onPress: () => router.push({ pathname: '/search', params: { mode: 'browse', filter: 'category' } }),
  });

  const quickIcons = useMemo(() => [
    {
      id: 'sale',
      label: featured ? 'Săn ưu đãi' : 'MIXI Mall',
      image: webAsset('/tiki-ui/meta-shortcut-sale.png'),
      hot: Boolean(featured),
      onPress: () => featured
        ? router.push({ pathname: '/campaigns/[slug]', params: { slug: featured.slug } })
        : router.navigate('/mall'),
    },
    {
      id: 'tryon',
      label: 'Thử Đồ\nAI',
      image: webAsset('/tiki-ui/meta-shortcut-tryon.png'),
      onPress: () => router.push('/try-on'),
    },
    {
      id: 'visual',
      label: 'Tìm Bằng\nẢnh',
      image: webAsset('/tiki-ui/meta-shortcut-visual.png'),
      onPress: () => router.push({ pathname: '/search', params: { mode: 'visual' } }),
    },
    {
      id: 'ai',
      label: 'Trợ Lý\nMIXI AI',
      image: webAsset('/tiki-ui/meta-shortcut-ai.png'),
      onPress: () => router.navigate('/ai'),
    },
    {
      id: 'voucher',
      label: 'Mã Giảm\nGiá',
      image: webAsset('/tiki-ui/meta-shortcut-voucher.png'),
      onPress: () => router.navigate({ pathname: '/account', params: { section: 'voucher' } }),
    },
    {
      id: 'compare',
      label: 'Bàn Cân\nSo Sánh',
      image: webAsset('/tiki-ui/meta-shortcut-compare.png'),
      onPress: () => router.push('/compare'),
    },
    {
      id: 'women',
      label: 'Thời Trang\nNữ',
      image: webAsset('/tiki-ui/meta-shortcut-women.png'),
      onPress: () => {
        const women = shortcuts.find((s) => s.targetGender === 'FEMALE');
        router.push({ pathname: '/search', params: { mode: 'browse', department: women?.slug } });
      },
    },
    {
      id: 'beauty',
      label: 'Sắc Đẹp\nMall',
      image: webAsset('/tiki-ui/meta-shortcut-beauty.png'),
      onPress: () => {
        const beauty = shortcuts.find((s) => s.aiCategory === 'SKINCARE' || s.aiCategory === 'LIPSTICK');
        router.push({ pathname: '/search', params: { mode: 'browse', department: beauty?.slug } });
      },
    },
  ], [featured, router, shortcuts]);

  const feedTabs = useMemo<Array<{ key: FeedTabKey; label: string }>>(() => [
    { key: 'all', label: 'Gợi ý hôm nay' },
    { key: 'discount', label: 'Đang giảm sâu' },
    ...shortcuts.map((s) => ({ key: s.slug, label: s.name.replace(/^Thời trang /i, '') })),
    { key: 'rating', label: 'Đánh giá tốt' },
  ], [shortcuts]);

  const promoWidth = Math.min(268, Math.round(width * 0.72));
  const promoHeight = Math.round((promoWidth * 9) / 16);

  const listHeader = (
    <View style={hStyles.headerWrap}>
      <View style={hStyles.heroWrap}>
        <View style={hStyles.heroTop} onLayout={e => heroHeight.set(e.nativeEvent.layout.height)}>
          <HomeBackdrop phase={heroPhase} />

          <View style={hStyles.delivery}>
            <Pressable accessibilityRole="button" accessibilityLabel="Địa chỉ giao hàng" style={hStyles.destination}
              onPress={() => router.navigate({ pathname: '/account', params: { section: 'addresses' } })}>
              <Ionicons name="location-outline" size={15} color="white" />
              <Text style={hStyles.deliveryText} numberOfLines={1}>
                {address ? 'Giao đến ' + [address.district, address.province].filter(Boolean).join(', ') : 'Chọn địa chỉ giao hàng'}
              </Text>
              <Ionicons name="chevron-forward" size={13} color="white" />
              <HomeBag phase={heroPhase} />
            </Pressable>
            <Pressable accessibilityRole="button" style={hStyles.saved} onPress={() => router.push({ pathname: '/search', params: { mode: 'saved' } })}>
              <Ionicons name="heart-outline" size={15} color="white" />
              <Text style={hStyles.deliveryText}>Đã lưu{actions.saved.items.length ? ' (' + actions.saved.items.length + ')' : ''}</Text>
            </Pressable>
          </View>
          <View style={hStyles.utilityCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tìm bằng ảnh"
              onPress={() => router.push({ pathname: '/search', params: { mode: 'visual' } })}
              style={({ pressed }) => [hStyles.scanCell, pressed && styles.pressed]}
            >
              <Ionicons name="scan-outline" size={19} color={colors.blueDeep} />
            </Pressable>
            <View style={hStyles.utilDivider} />
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/try-on')}
              style={({ pressed }) => [hStyles.utilCell, pressed && styles.pressed]}
            >
              <View style={hStyles.utilTop}>
                <Ionicons name="shirt" size={13} color={colors.blueDeep} />
                <Text numberOfLines={1} style={hStyles.utilTitle}>Thử đồ AI</Text>
              </View>
              <Text numberOfLines={1} style={hStyles.utilSubAccent}>Mặc thử siêu thật</Text>
            </Pressable>
            <View style={hStyles.utilDivider} />
            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate({ pathname: '/account', params: { section: 'voucher' } })}
              style={({ pressed }) => [hStyles.utilCell, pressed && styles.pressed]}
            >
              <View style={hStyles.utilTop}>
                <Ionicons name="ticket" size={13} color={colors.orange} />
                <Text numberOfLines={1} style={hStyles.utilTitle}>Voucher</Text>
              </View>
              <Text numberOfLines={1} style={hStyles.utilSub}>Kho mã của tôi</Text>
            </Pressable>
            <View style={hStyles.utilDivider} />
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/compare')}
              style={({ pressed }) => [hStyles.utilCell, pressed && styles.pressed]}
            >
              <View style={hStyles.utilTop}>
                <Ionicons name="git-compare" size={13} color={colors.red} />
                <Text numberOfLines={1} style={hStyles.utilTitle}>Bàn cân AI</Text>
              </View>
              <Text numberOfLines={1} style={hStyles.utilSub}>So sánh nhanh</Text>
            </Pressable>
          </View>

          <Animated.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={hStyles.shortcutRow}
            onScroll={shortcutScroll}
            scrollEventThrottle={16}
          >
            {quickIcons.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={item.onPress}
                style={({ pressed }) => [hStyles.shortcutItem, pressed && styles.pressed]}
              >
                <View style={hStyles.shortcutTile}>
                  {item.image ? (
                    <Image source={item.image} style={hStyles.shortcutImg} contentFit="cover" cachePolicy="memory-disk" />
                  ) : (
                    <Ionicons name="sparkles" size={22} color={colors.blueDeep} />
                  )}
                  {item.hot && (
                    <View style={hStyles.hotTag}>
                      <Text style={hStyles.hotTagText}>HOT</Text>
                    </View>
                  )}
                </View>
                <Text numberOfLines={2} style={hStyles.shortcutLabel}>{item.label}</Text>
              </Pressable>
            ))}
          </Animated.ScrollView>

          <View style={hStyles.indicatorTrack}>
            <Animated.View style={[hStyles.indicatorThumb, indicator]} />
          </View>
        </View>

        {/* Full-Art 16:9 Real-People MIXI Promo Banners (Zero colliding overlays!) */}
        <Animated.ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={reduced ? undefined : bannerScroll}
          snapToInterval={promoWidth + 8}
          decelerationRate="fast"
          contentContainerStyle={hStyles.promoRow}
        >
          {promoBanners.map((banner, index) => (
            <Pressable
              key={banner.key}
              accessibilityRole="button"
              accessibilityLabel={banner.label}
              onPress={banner.onPress}
              style={({ pressed }) => [
                hStyles.promoCard,
                { width: promoWidth, height: promoHeight },
                pressed && styles.pressed,
              ]}
            >
              {banner.image && (
                <BannerArt image={banner.image} index={index} stride={promoWidth + 8} scroll={bannerX} />
              )}
            </Pressable>
          ))}
        </Animated.ScrollView>

        <View style={hStyles.bentoRow}>
          {/* Left Bento: MIXI AI STUDIO */}
          <View style={hStyles.bentoCard}>
            <Pressable onPress={() => router.navigate('/ai')} style={hStyles.bentoHeader}>
              <Text style={hStyles.bentoTitleBlue} numberOfLines={1}>MIXI AI STUDIO</Text>
              <Ionicons name="chevron-forward" size={13} color={colors.muted} />
            </Pressable>
            <View style={hStyles.bentoPair}>
              <Pressable
                onPress={() => router.push('/try-on')}
                style={({ pressed }) => [hStyles.studioTile, pressed && styles.pressed]}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-real-sky-group.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                <GradientFill
                  colors={[
                    { offset: '0%', color: '#0F172A', opacity: 0.12 },
                    { offset: '55%', color: '#0F172A', opacity: 0.08 },
                    { offset: '100%', color: '#0F172A', opacity: 0.82 },
                  ]}
                />
                <View style={hStyles.livePill}>
                  <View style={hStyles.liveDot} />
                  <Text style={hStyles.livePillText}>AI LIVE</Text>
                </View>
                <Text numberOfLines={2} style={hStyles.studioCaption}>THỬ ĐỒ ẢO{'\n'}CỰC CHUẨN</Text>
              </Pressable>

              <Pressable
                onPress={() => router.push({ pathname: '/search', params: { mode: 'visual' } })}
                style={({ pressed }) => [hStyles.studioTile, pressed && styles.pressed]}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-beauty.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                <GradientFill
                  colors={[
                    { offset: '0%', color: '#0F172A', opacity: 0.12 },
                    { offset: '55%', color: '#0F172A', opacity: 0.08 },
                    { offset: '100%', color: '#0F172A', opacity: 0.82 },
                  ]}
                />
                <View style={[hStyles.livePill, { backgroundColor: colors.blueDeep }]}>
                  <Ionicons name="camera" size={8.5} color={colors.paper} />
                  <Text style={hStyles.livePillText}>SCAN</Text>
                </View>
                <Text numberOfLines={2} style={hStyles.studioCaption}>TÌM ĐỒ QUA{'\n'}HÌNH ẢNH</Text>
              </Pressable>
            </View>
          </View>

          {/* Right Bento: FLASH SALE (Compact single-row header with clock + Shopee fire bar!) */}
          <View style={hStyles.bentoCard}>
            <Pressable
              onPress={() => flashDeals.length && featured
                ? router.push({ pathname: '/campaigns/[slug]', params: { slug: featured.slug } })
                : router.push({ pathname: '/search', params: { mode: 'browse', order: 'rating' } })}
              style={hStyles.bentoHeader}
            >
              <View style={hStyles.flashHeaderLeft}>
                <Ionicons name={flashDeals.length ? 'flash' : 'star'} size={13} color={flashDeals.length ? colors.red : colors.orange} />
                <Text style={hStyles.bentoTitleFlash} numberOfLines={1}>{flashDeals.length ? 'FLASH SALE' : 'Đánh giá cao'}</Text>
                {!!flashDeals.length && activeSlot && featured && (
                  <MiniFlashClock
                    focused={focused}
                    target={activeSlot.countdownTargetAt}
                    endsAt={featured.endsAt}
                    serverTime={showcase.data?.serverTime}
                    fetchedAt={showcase.dataUpdatedAt}
                  />
                )}
              </View>
              <Ionicons name="chevron-forward" size={13} color={colors.muted} />
            </Pressable>

            <View style={hStyles.bentoPair}>
              {(flashDeals.length > 0 ? flashDeals : topRated.map((p) => {
                const c = productPrice(p);
                return {
                  id: p.id,
                  productId: p.id,
                  productName: p.name,
                  productImage: coverPhoto(p),
                  campaignPrice: c.amount,
                  originalPrice: c.original ?? c.amount,
                  remainingQuota: 0, stars: score(p),
                };
              })).map((deal) => {
                const pct = deal.originalPrice > deal.campaignPrice
                  ? Math.round((1 - deal.campaignPrice / deal.originalPrice) * 100)
                  : 0;
                return (
                  <Pressable
                    key={deal.id}
                    onPress={() => router.push({ pathname: '/products/[id]', params: { id: deal.productId } })}
                    style={({ pressed }) => [hStyles.flashMini, pressed && styles.pressed]}
                  >
                    <View style={hStyles.flashMiniImgBox}>
                      {deal.productImage ? (
                        <Image source={deal.productImage} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                      ) : (
                        <Ionicons name="bag-handle-outline" size={20} color={colors.muted} />
                      )}
                      {pct > 0 && (
                        <View style={hStyles.flashPctPill}>
                          <Text style={hStyles.flashPctText}>-{pct}%</Text>
                        </View>
                      )}
                      <View style={hStyles.miniRibbon}>
                        <Text style={hStyles.miniRibbonText}>{flashDeals.length ? 'Flash' : 'MIXI'}</Text>
                      </View>
                    </View>
                    <Text numberOfLines={1} style={hStyles.flashMiniPrice}>{vnd(deal.campaignPrice)}</Text>
                    {'stars' in deal ? <Text style={hStyles.stars}>★ {deal.stars.toFixed(1)}/5</Text> : <View style={[hStyles.fireBar, { backgroundColor: colors.red }]}>
                      <Text numberOfLines={1} style={hStyles.fireText}>Còn {deal.remainingQuota} suất</Text>
                    </View>}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={hStyles.questions}>
        <View style={hStyles.ask}>
          <Ionicons name="sparkles" color={colors.blueDeep} size={15} />
          <Text style={hStyles.askTitle}>Hỏi AI</Text>
        </View>
        {['Áo thun nam dưới 300k', 'Skincare cho da dầu', 'Son lì giữ màu'].map((prompt) =>
          <Pressable key={prompt} accessibilityRole="button"
            onPress={() => router.push({ pathname: '/assistant', params: { prompt } })} style={hStyles.question}>
            <Text style={hStyles.askLabel}>{prompt}</Text>
            <Ionicons name="arrow-forward" size={12} color={colors.blueDeep} />
          </Pressable>)}
      </ScrollView>
      <HomeFeedTabs tabs={feedTabs} current={activeFeedTab} select={setActiveFeedTab}
        filter={() => router.push({ pathname: '/search', params: {
          mode: 'browse', department: activeCategory?.slug, filter: '1',
          order: activeFeedTab === 'rating' ? 'rating' : undefined, deals: activeFeedTab === 'discount' ? '1' : undefined,
        } })} />
    </View>
  );

  return (
    <View style={hStyles.page}>
      <StatusBar style="light" />
      <Animated.View style={[hStyles.stickyTop, { paddingTop: Math.max(insets.top, 8) + 3 }]}>
        <HomeBackdrop pinned phase={skyPhase} />
        <Animated.View style={[styles.flex, searchScale]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tìm sản phẩm trên MIXI"
          onPress={() => router.push('/search')}
          style={({ pressed }) => [hStyles.searchBar, pressed && styles.pressed]}
        >
          <Ionicons name="search-outline" size={18} color={colors.muted} />
          <Text numberOfLines={1} style={hStyles.searchPlaceholder}>
            Tìm sản phẩm hoặc gian hàng
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tìm sản phẩm bằng ảnh"
            onPress={() => router.push({ pathname: '/search', params: { mode: 'visual' } })}
            hitSlop={8}
          >
            <Ionicons name="camera-outline" size={19} color={colors.muted} />
          </Pressable>
        </Pressable>
        </Animated.View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mở giỏ hàng"
          onPress={() => router.push('/cart')}
          style={({ pressed }) => [hStyles.topIconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="cart-outline" size={23} color={colors.paper} />
          <CartBadge count={cartCount} style={hStyles.topBadge} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mở MIXI AI"
          onPress={() => router.navigate('/ai')}
          style={({ pressed }) => [hStyles.topIconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.paper} />
          <View style={hStyles.aiOnlineDot} />
        </Pressable>
      </Animated.View>

      <Animated.FlatList
        scrollEventThrottle={16}
        onScroll={reduced ? undefined : pageScroll}
        data={displayedProducts}
        keyExtractor={(item) => item.id}
        numColumns={2}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
        columnWrapperStyle={hStyles.gridColumns}
        contentContainerStyle={hStyles.listBottom}
        ListHeaderComponent={listHeader}
        refreshing={catalog.isRefetching || showcase.isRefetching}
        onRefresh={() => void Promise.all([catalog.refetch(), showcase.refetch(), categoryTree.refetch()])}
        renderItem={({ item }) => <HomeProductCard product={item} pick={setQuickItem}
          saved={actions.saved.items.includes(item.id)} save={actions.toggleSave}
          compared={actions.compare.items.includes(item.id)} compare={actions.compare.toggle} />}
        ListEmptyComponent={
          catalog.isPending ? (
            <Skeleton kind="grid" />
          ) : catalog.isError ? (
            <View style={{ padding: 12 }}>
              <Notice error={catalog.error} retry={() => void catalog.refetch()} />
            </View>
          ) : (
            <Empty
              title={activeFeedTab === 'discount' ? 'Chưa có sản phẩm giảm giá' : 'Chưa có sản phẩm phù hợp'}
              icon={activeFeedTab === 'discount' ? 'pricetags-outline' : 'search-outline'}
              action={<Button title="Xem tất cả sản phẩm" tone="quiet" onPress={() => setActiveFeedTab('all')} />}
            />
          )
        }
      />
      <CompareBar selection={actions.compare} />
      {quickItem && <HomeQuickCart item={quickItem} close={() => setQuickItem(undefined)}
        added={quantity => {
          setQuickItem(undefined);
          setAdded({ id: Date.now(), quantity });
        }} />}
      {added && <FeedbackToast key={added.id} top={insets.top + 54} onClose={() => setAdded(undefined)}
        message={'Đã thêm ' + added.quantity + ' sản phẩm vào giỏ.'} />}
    </View>
  );
}

const hStyles = StyleSheet.create({
  questions: { gap: 7, paddingHorizontal: 9, alignItems: 'center' },
  ask: { flexDirection: 'row', gap: 4, alignItems: 'center', paddingRight: 2 },
  askTitle: { color: colors.blueDeep, fontSize: 12.5, fontWeight: '700' },
  askLabel: { color: '#244573', fontSize: 12 },
  question: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'white', borderWidth: 1, borderColor: '#D7E3FC', borderRadius: 17, minHeight: 33, paddingHorizontal: 10 },
  delivery: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, paddingBottom: 5 },
  destination: { flexDirection: 'row', gap: 4, flex: 1, alignItems: 'center', minHeight: 28 },
  saved: { flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 28 },
  deliveryText: { color: 'white', fontSize: 12, flexShrink: 1 },
  page: { flex: 1, backgroundColor: homeCanvas },
  stickyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 8,
    gap: 8,
    overflow: 'hidden',
  },
  searchBar: {
    height: 36,
    backgroundColor: colors.paper,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    gap: 7,
  },
  searchPlaceholder: { flex: 1, color: colors.blueDeep, fontSize: 13, fontWeight: '400' },
  topIconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  topBadge: {
    position: 'absolute',
    top: -1,
    right: -3,
    minWidth: 16,
    paddingHorizontal: 3.5,
    textAlign: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.red,
    borderWidth: 1.5,
    borderColor: colors.paper,
    color: colors.paper,
    fontSize: 9,
    fontWeight: '800',
  },
  aiOnlineDot: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#34D399',
    borderWidth: 1,
    borderColor: '#4521AD',
  },
  headerWrap: { gap: 7, marginBottom: 6 },
  heroTop: { paddingTop: 2, gap: 9 },
  heroWrap: {
    paddingBottom: 2,
    gap: 9,
    overflow: 'hidden',
  },
  utilityCard: {
    marginHorizontal: 10,
    backgroundColor: colors.paper,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 2,
    elevation: 2,
  },
  scanCell: { width: 34, alignItems: 'center', justifyContent: 'center' },
  utilDivider: { width: StyleSheet.hairlineWidth, height: 24, backgroundColor: '#EBEBEB' },
  utilCell: { flex: 1, paddingHorizontal: 6, gap: 1.5 },
  utilTop: { flexDirection: 'row', alignItems: 'center', gap: 3.5 },
  utilTitle: { color: colors.ink, fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  utilSubAccent: { color: colors.blueDeep, fontSize: 9.5, fontWeight: '600' },
  utilSub: { color: colors.muted, fontSize: 9.5 },
  shortcutRow: { paddingHorizontal: 10, gap: 9 },
  shortcutItem: { width: 58, alignItems: 'center', gap: 4 },
  shortcutTile: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 2,
    elevation: 1,
  },
  shortcutImg: { width: '100%', height: '100%', borderRadius: 10 },
  hotTag: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: colors.red,
    paddingHorizontal: 3.5,
    paddingVertical: 0.5,
    borderBottomLeftRadius: 5,
  },
  hotTagText: { color: colors.paper, fontSize: 7, fontWeight: '900' },
  shortcutLabel: { color: colors.paper, fontSize: 10, lineHeight: 13, fontWeight: '500', textAlign: 'center' },
  indicatorTrack: {
    width: 34,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#FFFFFF45',
    alignSelf: 'center',
    overflow: 'hidden',
  },
  indicatorThumb: { width: 16, height: 3.5, borderRadius: 2, backgroundColor: colors.paper },
  promoRow: { paddingHorizontal: 10, gap: 8 },
  promoCard: {
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.navy,
    borderWidth: 1,
    borderColor: '#FFFFFF30',
    elevation: 2,
  },
  bentoRow: { flexDirection: 'row', paddingHorizontal: 8, gap: 6 },
  bentoCard: {
    flex: 1,
    backgroundColor: colors.paper,
    borderRadius: 8,
    padding: 7,
    gap: 6,
    elevation: 1,
  },
  bentoHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 18 },
  bentoTitleBlue: { color: colors.blueDeep, fontSize: 11.5, fontWeight: '800', letterSpacing: .1 },
  flashHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 },
  bentoTitleFlash: { color: colors.red, fontSize: 11.5, fontWeight: '900', fontStyle: 'italic' },
  clockRow: { flexDirection: 'row', alignItems: 'center', marginLeft: 2 },
  clockBox: {
    backgroundColor: colors.navy,
    color: colors.paper,
    fontSize: 8.5,
    fontWeight: '800',
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 2.5,
    overflow: 'hidden',
    fontVariant: ['tabular-nums'],
  },
  clockSep: { color: colors.navy, fontSize: 8.5, fontWeight: '800', marginHorizontal: 1 },
  bentoPair: { flexDirection: 'row', gap: 5 },
  studioTile: {
    flex: 1,
    height: 118,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: colors.navy,
    justifyContent: 'space-between',
    padding: 5,
  },
  livePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.red,
    paddingHorizontal: 4.5,
    paddingVertical: 1.5,
    borderRadius: 3,
  },
  liveDot: { width: 4.5, height: 4.5, borderRadius: 2.5, backgroundColor: colors.paper },
  livePillText: { color: colors.paper, fontSize: 7.5, fontWeight: '800' },
  studioCaption: { color: colors.paper, fontSize: 9.5, lineHeight: 12, fontWeight: '700' },
  flashMini: { flex: 1, height: 118, justifyContent: 'space-between' },
  flashMiniImgBox: {
    width: '100%',
    height: 78,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flashPctPill: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#FEF3C7F2',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderBottomLeftRadius: 4,
  },
  flashPctText: { color: colors.red, fontSize: 9, fontWeight: '800' },
  miniRibbon: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    backgroundColor: colors.blueDeep,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderTopRightRadius: 4,
  },
  miniRibbonText: { color: '#FDE047', fontSize: 7.5, fontWeight: '900' },
  flashMiniPrice: { color: colors.blueDeep, fontSize: 12, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  stars: { color: colors.amberInk, fontWeight: '600', fontSize: 10.5 },
  fireBar: {
    height: 13,
    borderRadius: 7,
    backgroundColor: '#FFE4E6',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fireFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 7, overflow: 'hidden' },
  fireText: { color: colors.paper, fontSize: 7.5, fontWeight: '800', letterSpacing: .15, textShadowColor: '#9F123966', textShadowOffset: { width: 0, height: 0.5 }, textShadowRadius: 1 },
  gridColumns: { gap: 8, paddingHorizontal: 8, marginBottom: 9 },
  listBottom: { paddingBottom: 16 },
});
