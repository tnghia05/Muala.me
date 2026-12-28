import Animated, { useAnimatedScrollHandler, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { MotionPress as Pressable, easeOut, easeMove, useReducedMotion } from '../../src/motion';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
  FlatList,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, productPrice, segment, vnd, webAsset, type Cart, type DealVoucher, type Product } from '../../src/api';
import {
  EventProductRailCard,
  FoldedBlueRibbon,
  GiftBoxLuckyCard,
  MixiYearEndFortuneView,
  PrimaryRibbon,
  ScallopedVoucherTicket,
  SpringPressable,
  SuperCheapPromoStrip,
  TabbedCollectionCard,
  type CollectionTabDef,
} from '../../src/campaign-1212-widgets';
import { campaignRefreshMs, campaignState, campaignTime, flashState, type FlashState } from '../../src/campaign-timing';
import { searchCatalog } from '../../src/discovery';
import { GradientFill } from '../../src/gradient';
import { campaignImage, useCampaignShowcase, type CampaignLanding } from '../../src/offers';
import { useBuyerAction } from '../../src/session';
import { colors, confirmHaptic, Empty, Loading, Notice, styles } from '../../src/ui';

type EventBottomTab = 'sale' | 'fortune' | 'voucher';
const TAB_ORDER: EventBottomTab[] = ['sale', 'fortune', 'voucher'];

const slotLabel: Record<FlashState, string> = {
  ACTIVE: 'Đang diễn ra',
  UPCOMING: 'Sắp diễn ra',
  ENDED: 'Đã kết thúc',
};

function pad2(n: number) {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function RealCountdownBoxes({ targetIso, fallbackEndIso, nowMs }: { targetIso?: string; fallbackEndIso?: string; nowMs: number }) {
  const t1 = targetIso ? Date.parse(targetIso) : NaN;
  const t2 = fallbackEndIso ? Date.parse(fallbackEndIso) : NaN;
  let target = Number.isFinite(t1) && t1 > nowMs ? t1 : (Number.isFinite(t2) && t2 > nowMs ? t2 : NaN);
  if (!Number.isFinite(target)) {
    const next = new Date(nowMs);
    next.setHours(24, 0, 0, 0);
    target = next.getTime();
  }
  const totalSec = Math.max(0, Math.ceil((target - nowMs) / 1_000));
  const h = pad2(Math.min(99, totalSec / 3_600));
  const m = pad2((totalSec % 3_600) / 60);
  const s = pad2(totalSec % 60);

  return (
    <View style={c.clockRow}>
      <Text style={c.clockBox}>{h}</Text>
      <Text style={c.clockColon}>:</Text>
      <Text style={c.clockBox}>{m}</Text>
      <Text style={c.clockColon}>:</Text>
      <Text style={c.clockBox}>{s}</Text>
    </View>
  );
}

const emptyProducts: Product[] = [];

export default function CampaignScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const buyer = useBuyerAction();
  const queryClient = useQueryClient();
  const focused = useIsFocused();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const heroScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [activeTab, setActiveTab] = useState<EventBottomTab>('sale');
  const [heroIdx, setHeroIdx] = useState(0);
  const [slotChoice, setSlotChoice] = useState<string>();
  const [localNow, setLocalNow] = useState(Date.now);
  const [claimedLocal, setClaimedLocal] = useState<Record<string, boolean>>({});
  const [claimingCode, setClaimingCode] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [topBtnEnabled, setTopBtnEnabled] = useState(false);

  const reduced = useReducedMotion();
  const scrollY = useSharedValue(0);
  const handleScroll = useAnimatedScrollHandler(e => { scrollY.set(e.contentOffset.y); });
  useAnimatedReaction(() => scrollY.get() > 420, (active, previous) => {
    if (active !== (previous ?? false)) scheduleOnRN(setTopBtnEnabled, active);
  });
  const floating = useAnimatedStyle(() => {
    const target = topBtnEnabled ? 1 : 0;
    const config = { duration: 150, easing: easeOut };
    return { opacity: reduced ? target : withTiming(target, config),
      transform: [{ translateY: reduced ? 0 : withTiming((1 - target) * 12, config) }] };
  });

  const query = useQuery({
    queryKey: ['campaign', buyer.accountId, slug],
    queryFn: ({ signal }) => api<CampaignLanding>('/campaigns/' + segment(slug), { token: buyer.token, signal }),
    refetchInterval: ({ state }) => {
      const d = state.data;
      if (!d || !focused || state.error) return false;
      const n = campaignTime(d.serverTime, state.dataUpdatedAt, Date.now());
      return campaignState(d.campaign, n) === 'ENDED' ? false : campaignRefreshMs(d.campaign, d.flashSlots, n);
    },
    refetchOnWindowFocus: 'always',
  });

  const showcase = useCampaignShowcase(focused);

  const catalog = useQuery({
    queryKey: ['event-1212-catalog'],
    queryFn: ({ signal }) =>
      searchCatalog(
        { q: undefined, categorySlug: undefined, category: undefined, gender: undefined, subCategory: undefined },
        signal,
      ),
    staleTime: 5 * 60_000,
  });

  const cart = useQuery({
    queryKey: ['cart', buyer.accountId],
    queryFn: ({ signal }) => api<Cart>('/cart', { signal, token: buyer.token }),
    enabled: Boolean(buyer.token && focused),
    staleTime: 30_000,
  });

  const cartCount = cart.data?.shopGroups.reduce(
    (sum, g) => sum + g.items.reduce((sub, i) => sub + i.quantity, 0),
    0,
  ) ?? 0;

  const claimMutation = useMutation({
    mutationFn: async (voucher: DealVoucher) => {
      if (!buyer.token) throw new Error('Đăng nhập để lưu voucher.');
      if (!voucher.id) throw new Error('Không xác định được mã ưu đãi.');
      await api('/campaigns/vouchers/' + segment(voucher.id) + '/claim', { token: buyer.token, method: 'POST' });
      return voucher;
    },
    onSuccess: (voucher) => {
      setClaimedLocal((prev) => ({ ...prev, [voucher.code]: true }));
      setToastMsg(`Đã lưu mã ${voucher.code} vào ví Voucher MIXI!`);
      void queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      void queryClient.invalidateQueries({ queryKey: ['campaign-home'] });
      void queryClient.invalidateQueries({ queryKey: ['campaign'] });
      confirmHaptic();
    },
    onError: (err) => {
      setToastMsg(err instanceof Error ? err.message : 'Không thể lưu mã ưu đãi.');
    },
    onSettled: () => setClaimingCode(null),
  });

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3_000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const data = query.data;
  const now = campaignTime(data?.serverTime, query.dataUpdatedAt, localNow);
  const eventState = data ? campaignState(data.campaign, now) : 'ACTIVE';

  useEffect(() => {
    if (!focused || eventState === 'ENDED') return;
    const timer = setInterval(() => setLocalNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [eventState, focused]);

  // Smooth bottom-bar indicator animation
  const tabColW = width / 3;
  const tabPosition = TAB_ORDER.indexOf(activeTab) * tabColW;
  const slider = useAnimatedStyle(() => ({
    transform: [{ translateX: reduced ? tabPosition : withTiming(tabPosition, { duration: 150, easing: easeMove }) }],
  }));

  const slots = useMemo(
    () => (data?.flashSlots ?? []).map((slot) => ({ ...slot, displayState: flashState(slot, eventState, now) })),
    [data?.flashSlots, eventState, now],
  );
  const currentSlot = slots.find(({ slotId }) => slotId === slotChoice)
    ?? slots.find(({ displayState }) => displayState === 'ACTIVE' && (slots.find((s) => s.displayState === 'ACTIVE')?.items.length ?? 0) > 0)
    ?? slots.find(({ items }) => items.length > 0)
    ?? slots.find(({ displayState }) => displayState === 'ACTIVE')
    ?? slots[0];

  const heroBanners = useMemo(() => {
    const list: string[] = [];
    const pushUnique = (u?: string) => {
      if (u && !list.includes(u)) list.push(u);
    };
    const cacheBust = (u?: string) => {
      if (!u) return undefined;
      return u.includes('muala.me/') && !u.includes('?') ? `${u}?v=e1212` : u;
    };

    if (data) {
      for (const entry of data.campaign.heroBanners ?? []) {
        const raw = typeof entry === 'string' ? entry : (entry.imageUrl ?? entry.url);
        pushUnique(cacheBust(campaignImage(raw)));
      }
    }
    pushUnique(webAsset('/tiki-ui/banner-real-mixi-squad.jpg'));
    pushUnique(webAsset('/tiki-ui/banner-real-noel-squad.jpg'));
    pushUnique(webAsset('/tiki-ui/banner-real-mall-models.jpg'));
    pushUnique(webAsset('/tiki-ui/banner-real-1212-group.jpg'));
    return list.slice(0, 4);
  }, [data]);

  // Gentle auto-advance on Hero Carousel when user is on Tab 1
  useEffect(() => {
    if (reduced || !focused || activeTab !== 'sale' || heroBanners.length <= 1) return;
    const id = setInterval(() => {
      setHeroIdx((prev) => {
        const next = (prev + 1) % heroBanners.length;
        heroScrollRef.current?.scrollTo({ x: next * width, animated: true });
        return next;
      });
    }, 5_500);
    return () => clearInterval(id);
  }, [activeTab, focused, heroBanners.length, width, reduced]);

  const allVouchers = useMemo<DealVoucher[]>(() => {
    const map = new Map<string, DealVoucher>();
    for (const v of [...(data?.vouchers ?? []), ...(showcase.data?.platformVouchers ?? [])]) {
      if (!map.has(v.code)) map.set(v.code, v);
    }
    return [...map.values()];
  }, [data?.vouchers, showcase.data?.platformVouchers]);

  const allProducts = catalog.data ?? emptyProducts;

  const collections = useMemo(() => {
    const rankReviewedFirst = (list: Product[]) =>
      [...list].sort((a, b) => {
        const ra = a.reviewSummary?.avgRating ?? 0;
        const rb = b.reviewSummary?.avgRating ?? 0;
        if ((rb > 0) !== (ra > 0)) return rb > 0 ? 1 : -1;
        return rb - ra;
      });
    const byPrice = (maxVnd: number) =>
      rankReviewedFirst(
        allProducts.filter((p) => {
          const amt = productPrice(p).amount;
          return amt > 0 && amt <= maxVnd;
        }),
      );
    const skincare = rankReviewedFirst(allProducts.filter((p) => p.category === 'SKINCARE'));
    const lipstick = rankReviewedFirst(allProducts.filter((p) => p.category === 'LIPSTICK'));
    const hairCare = rankReviewedFirst(allProducts.filter((p) => /tóc|gội|xả|bưởi|elseve|cocoon/i.test(p.name)));
    const fashionAll = rankReviewedFirst(allProducts.filter((p) => p.category === 'FASHION'));
    const fashionFemale = fashionAll.filter((p) => p.targetGender === 'FEMALE');
    const fashionMale = fashionAll.filter((p) => p.targetGender === 'MALE');
    const outerwear = fashionAll.filter((p) => /khoác|hoodie|sweater|blazer|len|áo gió|cardigan|nỉ/i.test(p.name));
    const topRated = rankReviewedFirst(allProducts);
    const discounted = [...allProducts].sort((a, b) => {
      const pa = productPrice(a);
      const pb = productPrice(b);
      const da = pa.original ? 1 - pa.amount / pa.original : 0;
      const db = pb.original ? 1 - pb.amount / pb.original : 0;
      if (db !== da) return db - da;
      return (b.reviewSummary?.avgRating ?? 0) - (a.reviewSummary?.avgRating ?? 0);
    });
    const mallBrands = rankReviewedFirst(
      allProducts.filter((p) =>
        /roche|oréal|maybelline|rom&nd|cocoon|yody|coolmate|polomanor|focallure/i.test(p.shopName),
      ),
    );
    // Pick 3 distinct Mall brands (Beauty + Lipstick + Fashion) for DEAL HOT HÔM NAY
    const mallHot3: Product[] = [];
    const seenShops = new Set<string>();
    for (const pool of [skincare, lipstick, fashionAll, mallBrands, topRated]) {
      for (const p of pool) {
        if (!seenShops.has(p.shopId)) {
          seenShops.add(p.shopId);
          mallHot3.push(p);
          break;
        }
      }
      if (mallHot3.length >= 3) break;
    }

    const promoTabs: CollectionTabDef[] = [
      { key: 'trend', label: 'Xu Hướng', products: discounted.slice(0, 10) },
      { key: 'beauty', label: 'Làm Đẹp', products: [...skincare, ...lipstick].slice(0, 10) },
      { key: 'fashion', label: 'Mặc Xinh', products: [...fashionFemale, ...fashionMale].slice(0, 10) },
    ];

    const cheapTabs: CollectionTabDef[] = [
      { key: '199k', label: 'Dưới 199K', products: byPrice(199_000).slice(0, 10) },
      { key: '299k', label: 'Dưới 299K', products: byPrice(299_000).slice(0, 10) },
      { key: '499k', label: 'Dưới 499K', products: byPrice(499_000).slice(0, 10) },
      { key: 'all', label: 'Nổi Bật', products: topRated.slice(0, 10) },
    ];

    const noelTabs: CollectionTabDef[] = [
      { key: 'outfit', label: 'Lên Đồ Lễ Hội', products: (outerwear.length >= 4 ? outerwear : fashionFemale).slice(0, 10) },
      { key: 'gift', label: 'Quà Tặng Sắc Đẹp', products: [...lipstick, ...skincare].slice(0, 10) },
    ];

    const beautyTabs: CollectionTabDef[] = [
      { key: 'skin', label: 'Chăm Sóc Da', products: (skincare.length ? skincare : allProducts).slice(0, 10) },
      { key: 'makeup', label: 'Trang Điểm', products: (lipstick.length ? lipstick : allProducts).slice(0, 10) },
      { key: 'hair', label: 'Chăm Sóc Tóc', products: (hairCare.length >= 3 ? hairCare : skincare).slice(0, 10) },
    ];

    const winterTabs: CollectionTabDef[] = [
      { key: 'women', label: 'Thu Đông Nữ', products: (fashionFemale.length ? fashionFemale : fashionAll).slice(0, 10) },
      { key: 'men', label: 'Thời Trang Nam', products: (fashionMale.length ? fashionMale : fashionAll).slice(0, 10) },
      { key: 'coat', label: 'Áo Khoác Hot', products: (outerwear.length >= 3 ? outerwear : fashionAll).slice(0, 10) },
    ];

    return {
      promoTabs,
      cheapTabs,
      noelTabs,
      beautyTabs,
      winterTabs,
      mallHot3,
      voucherDeals: [...mallHot3, ...mallBrands.filter((p) => !mallHot3.includes(p)).slice(0, 7)].slice(0, 10),
      fortunePicks: topRated.slice(0, 10),
    };
  }, [allProducts]);

  const handleClaimVoucher = useCallback(
    (v: DealVoucher) => {
      if (!buyer.requireToken('/campaigns/' + segment(slug))) return;
      setClaimingCode(v.code);
      claimMutation.mutate(v);
    },
    [buyer, claimMutation, slug],
  );

  const showVoucherCondition = useCallback((v: DealVoucher) => {
    Alert.alert(
      `Điều kiện mã ${v.code}`,
      `${v.title}\n• Đơn tối thiểu: ${vnd(v.minOrderValue)}\n• Áp dụng cộng dồn cùng Voucher Shop tại bước Thanh toán trên MIXI.`,
    );
  }, []);

  const switchTab = useCallback(
    (next: EventBottomTab) => {
      if (next === activeTab) {
        scrollRef.current?.scrollTo({ y: 0, animated: !reduced });
        return;
      }
      void Haptics.selectionAsync();
      setActiveTab(next);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    },
    [activeTab],
  );

  const openProduct = useCallback(
    (id: string) => {
      router.push({ pathname: '/products/[id]', params: { id } });
    },
    [router],
  );

  const openSearch = useCallback(() => router.push('/search'), [router]);
  const openMall = useCallback(() => router.navigate('/mall'), [router]);


  if (query.isPending) return <View style={c.page}><Loading /></View>;
  if (!data) {
    return (
      <View style={[c.page, { padding: 16, paddingTop: insets.top + 16 }]}>
        <Notice error={query.error} retry={() => void query.refetch()} />
      </View>
    );
  }

  const { campaign } = data;
  const countdownTarget = eventState === 'UPCOMING' ? campaign.startsAt : currentSlot?.countdownTargetAt;
  const flashDeals = (currentSlot?.items?.length ? currentSlot.items : data.deals) ?? [];
  const heroHeight = Math.round((width * 9) / 16);
  const mall3CardW = Math.floor((width - 48) / 3);
  const voucherRailCardW = Math.max(134, Math.min(156, Math.round(width * 0.39)));

  const headerTitle =
    activeTab === 'voucher'
      ? 'Siêu Voucher'
      : activeTab === 'fortune'
        ? 'MIXI Chốt Năm 2026'
        : '12.12 Siêu Sale Sinh Nhật';

  const heroVoucher = allVouchers[0];

  return (
    <View style={c.page}>
      <StatusBar style="dark" />

      {/* ================================================================ */}
      {/* EXACT SHOPEE 12.12 CLEAN WHITE STICKY HEADER                     */}
      {/* ================================================================ */}
      <View style={[c.topBar, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
        <SpringPressable
          accessibilityLabel="Quay lại"
          onPress={() => router.back()}
          scaleTo={0.88}
          style={c.headerIconBtn}
        >
          <Ionicons name="arrow-back" size={23} color={colors.blueDeep} />
        </SpringPressable>

        <Text numberOfLines={1} style={c.headerTitle}>
          {headerTitle}
        </Text>

        <View style={c.headerRight}>
          <SpringPressable
            accessibilityLabel="Giỏ hàng"
            onPress={() => router.push('/cart')}
            scaleTo={0.88}
            style={c.headerIconBtn}
          >
            <Ionicons name="bag-handle-outline" size={22} color={colors.blueDeep} />
            {cartCount > 0 && (
              <Text style={c.cartBadge}>{cartCount > 99 ? '99+' : cartCount}</Text>
            )}
          </SpringPressable>
          <SpringPressable
            accessibilityLabel="Chia sẻ sự kiện"
            onPress={() =>
              void Share.share({
                message: `${campaign.name} — Săn Voucher MIXI 12.12 ngay!\nhttps://muala.me/campaigns/${segment(slug)}`,
              })
            }
            scaleTo={0.88}
            style={c.headerIconBtn}
          >
            <Ionicons name="ellipsis-vertical" size={20} color={colors.blueDeep} />
          </SpringPressable>
        </View>
      </View>

      {!!toastMsg && (
        <View style={c.toastBar}>
          <Ionicons name="checkmark-circle" size={16} color="#FDE047" />
          <Text numberOfLines={2} style={c.toastText}>{toastMsg}</Text>
        </View>
      )}

      {/* ================================================================ */}
      {/* Campaign content         */}
      {/* ================================================================ */}
      <Animated.ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        removeClippedSubviews
      >
        <View>
          {activeTab === 'sale' && (
            <View style={c.tabStack}>
              {/* 1. FULL-BLEED 16:9 REAL-PEOPLE HERO CAROUSEL */}
              <View style={{ backgroundColor: '#FFFFFF' }}>
                <ScrollView
                  ref={heroScrollRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  decelerationRate="fast"
                  onMomentumScrollEnd={({ nativeEvent }) =>
                    setHeroIdx(Math.max(0, Math.round(nativeEvent.contentOffset.x / Math.max(1, width))))
                  }
                >
                  {heroBanners.map((uri) => (
                    <View key={uri} style={{ width, height: heroHeight, backgroundColor: colors.navy }}>
                      <Image
                        source={uri}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        transition={180}
                      />
                    </View>
                  ))}
                </ScrollView>
                {heroBanners.length > 1 && (
                  <View style={c.heroDotsStrip}>
                    {heroBanners.map((_, i) => (
                      <View key={i} style={[c.heroDot, i === heroIdx && c.heroDotActive]} />
                    ))}
                  </View>
                )}
              </View>

              {/* 2. HOT NHẤT HÔM NAY + FEATURED VIP SCALLOPED TICKET + 3D ANIMATED GIFT BOX */}
              <PrimaryRibbon
                title="HOT NHẤT HÔM NAY"
                note={'Số lượng có hạn, dành cho những bạn nhanh nhất.\nVoucher MIXI VIP áp dụng cộng dồn cùng Voucher Shop tại Checkout.'}
              />

              {heroVoucher && (
                <View style={{ paddingHorizontal: 10 }}>
                  <ScallopedVoucherTicket
                    voucher={heroVoucher}
                    variant="full"
                    claimed={Boolean(heroVoucher.isClaimed || claimedLocal[heroVoucher.code])}
                    busy={claimingCode === heroVoucher.code}
                    onClaim={() => handleClaimVoucher(heroVoucher)}
                    onInfo={() => showVoucherCondition(heroVoucher)}
                    tagText="MIXI VIP · Cộng dồn Voucher Shop"
                  />
                </View>
              )}

              <GiftBoxLuckyCard onGoVouchers={() => switchTab('voucher')} />

              <SpringPressable
                onPress={() => switchTab('fortune')}
                scaleTo={0.985}
                style={{ width, height: heroHeight, backgroundColor: colors.navy }}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-real-sky-group.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={180}
                />
              </SpringPressable>

              {/* 3. KHUYẾN MÃI LÊN TỚI 90% + L'ORÉAL MALL BANNER + TABBED CARD */}
              <PrimaryRibbon title="KHUYẾN MÃI LÊN TỚI" highlight="90%" />

              <SpringPressable
                onPress={openMall}
                scaleTo={0.985}
                style={{ width, height: heroHeight, backgroundColor: colors.navy }}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-real-mall-models.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={180}
                />
              </SpringPressable>

              <TabbedCollectionCard
                tabs={collections.promoTabs}
                onSeeAll={openSearch}
                onSelectProduct={openProduct}
              />

              {/* 4. SIÊU RẺ CHỈ TỪ 99K + DEAL ĐỒNG GIÁ STRIP + PRICE-TIER TABBED CARD */}
              <PrimaryRibbon
                title="SIÊU RẺ CHỈ TỪ"
                highlight="99K"
                note="Số lượng có hạn, chỉ dành cho người dùng sớm nhất. Giá ưu đãi tự động cập nhật khi hết suất."
              />

              <SuperCheapPromoStrip onPress={openSearch} />

              <TabbedCollectionCard
                tabs={collections.cheapTabs}
                onSeeAll={openSearch}
                onSelectProduct={openProduct}
              />

              {/* 5. GIÁNG SINH LUNG LINH + ĐỘ MIXI × THẦY GIÁO BA NOEL 2026 BANNER + TABBED CARD */}
              <FoldedBlueRibbon title="GIÁNG SINH LUNG LINH" highlight="NOEL 2026" />

              <SpringPressable
                onPress={() => switchTab('voucher')}
                scaleTo={0.985}
                style={{ width, height: heroHeight, backgroundColor: '#7F1D1D' }}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-real-noel-squad.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={180}
                />
              </SpringPressable>

              <TabbedCollectionCard
                tabs={collections.noelTabs}
                onSeeAll={openSearch}
                onSelectProduct={openProduct}
              />

              {/* 6. SẮC ĐẸP CHÍNH HÃNG + BEAUTY KOL 12.12 BANNER + TABBED CARD */}
              <FoldedBlueRibbon title="SẮC ĐẸP CHÍNH HÃNG" highlight="GIẢM 50%" />

              <SpringPressable
                onPress={openMall}
                scaleTo={0.985}
                style={{ width, height: heroHeight, backgroundColor: colors.navy }}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-real-beauty-kol.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={180}
                />
              </SpringPressable>

              <TabbedCollectionCard
                tabs={collections.beautyTabs}
                onSeeAll={openMall}
                onSelectProduct={openProduct}
              />

              {/* 7. SIÊU HỘI MÙA ĐÔNG + COUPLE DEAL BANNER + TABBED CARD */}
              <FoldedBlueRibbon title="SIÊU HỘI MÙA ĐÔNG" />

              <SpringPressable
                onPress={openSearch}
                scaleTo={0.985}
                style={{ width, height: heroHeight, backgroundColor: colors.navy }}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-real-couple-deal.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={180}
                />
              </SpringPressable>

              <TabbedCollectionCard
                tabs={collections.winterTabs}
                onSeeAll={openSearch}
                onSelectProduct={openProduct}
              />

              {/* 8. THƯƠNG HIỆU SALE ĐỈNH + DEAL HOT HÔM NAY (3 Distinct Mall Brands!) */}
              <PrimaryRibbon title="THƯƠNG HIỆU SALE ĐỈNH" />
              <FoldedBlueRibbon title="DEAL HOT HÔM NAY" />

              {collections.mallHot3.length > 0 && (
                <View style={c.mallHotBox}>
                  <View style={c.mallHotRow}>
                    {collections.mallHot3.map((product) => (
                      <EventProductRailCard
                        key={product.id}
                        product={product}
                        cardWidth={mall3CardW}
                        variant="mallHot"
                        onPress={() => openProduct(product.id)}
                      />
                    ))}
                  </View>
                </View>
              )}

              {/* 9. FLASH SALE CHỚP NHOÁNG */}
              <FoldedBlueRibbon title="FLASH SALE CHỚP NHOÁNG" />

              <View style={c.flashSectionCard}>
                <View style={c.flashTopRow}>
                  <View style={styles.row}>
                    <Ionicons name="flash" size={16} color={colors.red} />
                    <Text style={c.flashTitle}>GIỜ VÀNG SĂN DEAL</Text>
                  </View>
                  <View style={c.countdownRight}>
                    <Text style={c.countdownLabel}>
                      {eventState === 'UPCOMING' ? 'MỞ SAU' : 'KẾT THÚC TRONG'}
                    </Text>
                    <RealCountdownBoxes targetIso={countdownTarget} fallbackEndIso={campaign.endsAt} nowMs={now} />
                  </View>
                </View>

                {slots.length > 0 && (
                  <View style={c.slotRow}>
                    {slots.map((slot) => {
                      const selected = slot.slotId === currentSlot?.slotId;
                      return (
                        <Pressable
                          key={slot.slotId}
                          onPress={() => {
                            void Haptics.selectionAsync();
                            setSlotChoice(slot.slotId);
                          }}
                          style={[c.slotTab, selected && c.slotTabActive]}
                        >
                          <Text style={[c.slotTime, selected && c.slotTimeActive]}>{slot.slotId}</Text>
                          <Text style={[c.slotState, selected && c.slotStateActive]}>{slotLabel[slot.displayState]}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                <View style={{ gap: 8, paddingTop: 6 }}>
                  {flashDeals.length > 0 ? (
                    flashDeals.map((item) => {
                      const pct =
                        item.originalPrice > item.campaignPrice
                          ? Math.round((1 - item.campaignPrice / item.originalPrice) * 100)
                          : 0;
                      const isActive = currentSlot?.displayState === 'ACTIVE' && item.remainingQuota > 0;
                      return (
                        <SpringPressable
                          key={item.id}
                          onPress={() => openProduct(item.productId)}
                          scaleTo={0.975}
                          style={c.flashDealRow}
                        >
                          <View style={c.flashImgBox}>
                            {item.productImage ? (
                              <Image
                                source={item.productImage}
                                style={StyleSheet.absoluteFill}
                                contentFit="cover"
                                cachePolicy="memory-disk"
                                transition={160}
                              />
                            ) : (
                              <Ionicons name="bag-handle-outline" size={24} color={colors.muted} />
                            )}
                            <View style={c.flashImgTag}>
                              <Text style={c.flashImgTagText}>12·12</Text>
                            </View>
                          </View>

                          <View style={c.flashDealRight}>
                            <Text numberOfLines={2} style={c.flashDealName}>
                              <Text style={c.mallTag}> Mall </Text>
                              {' ' + item.productName}
                            </Text>
                            <View style={c.origRow}>
                              {item.originalPrice > item.campaignPrice && (
                                <Text style={c.origPrice}>{vnd(item.originalPrice)}</Text>
                              )}
                              {pct > 0 && (
                                <View style={c.pctBadge}>
                                  <Text style={c.pctText}>-{pct}%</Text>
                                </View>
                              )}
                            </View>
                            <View style={c.flashBottomRow}>
                              <View style={{ flex: 1, gap: 4 }}>
                                <Text style={c.flashPrice}>{vnd(item.campaignPrice)}</Text>
                                <View style={c.progressTrack}>
                                  <View style={[c.progressFill, { width: item.remainingQuota <= 5 ? '84%' : '58%' }]}>
                                    <GradientFill horizontal colors={['#E11D48', '#FB7185']} />
                                  </View>
                                  <Text style={c.progressText}>
                                    {isActive
                                      ? item.remainingQuota <= 5
                                        ? '🔥 SẮP HẾT SUẤT'
                                        : `🔥 ĐANG BÁN · CÒN ${item.remainingQuota}`
                                      : slotLabel[currentSlot?.displayState ?? 'UPCOMING'].toUpperCase()}
                                  </Text>
                                </View>
                              </View>
                              <View style={c.buyNowBtn}>
                                <GradientFill horizontal colors={['#163EB5', '#2563EB']} />
                                <Text style={c.buyNowText}>{isActive ? 'Mua ngay' : 'Xem SP'}</Text>
                              </View>
                            </View>
                          </View>
                        </SpringPressable>
                      );
                    })
                  ) : (
                    <Empty icon="flash-outline" title="Chưa có deal trong khung giờ này" />
                  )}
                </View>
              </View>
            </View>
          )}

          {/* TAB 2: MIXI CHỐT NĂM 2026 — NGŨ HÀNH KHAI VẬN */}
          {activeTab === 'fortune' && (
            <MixiYearEndFortuneView
              products={collections.fortunePicks}
              onSelectProduct={openProduct}
              onGoVouchers={() => switchTab('voucher')}
              onGoSale={() => switchTab('sale')}
            />
          )}

          {/* TAB 3: SĂN VOUCHER / SIÊU VOUCHER */}
          {activeTab === 'voucher' && (
            <View style={c.tabStack}>
              <PrimaryRibbon title="VOUCHER MIXI" />

              <View style={c.bulletBox}>
                <Text style={c.bulletText}>• Số lượng có hạn, dành cho những bạn nhanh nhất. Lưu để sử dụng khi mã có hiệu lực.</Text>
                <Text style={c.bulletText}>• Voucher Toàn Sàn MIXI áp dụng cộng dồn trực tiếp cùng Voucher Shop tại bước Thanh toán.</Text>
              </View>

              {heroVoucher && (
                <View style={{ paddingHorizontal: 10 }}>
                  <ScallopedVoucherTicket
                    voucher={heroVoucher}
                    variant="full"
                    claimed={Boolean(heroVoucher.isClaimed || claimedLocal[heroVoucher.code])}
                    busy={claimingCode === heroVoucher.code}
                    onClaim={() => handleClaimVoucher(heroVoucher)}
                    onInfo={() => showVoucherCondition(heroVoucher)}
                    tagText="Toàn sàn MIXI · Số lượng có hạn"
                    multiplier="x10"
                  />
                </View>
              )}

              {allVouchers.length > 1 && (
                <View style={c.voucherGrid}>
                  {allVouchers.slice(1).map((v, idx) => (
                    <ScallopedVoucherTicket
                      key={v.code}
                      voucher={v}
                      variant="compact"
                      stubTone={idx % 2 === 0 ? 'royal' : 'navy'}
                      claimed={Boolean(v.isClaimed || claimedLocal[v.code])}
                      busy={claimingCode === v.code}
                      onClaim={() => handleClaimVoucher(v)}
                      onInfo={() => showVoucherCondition(v)}
                      tagText={idx % 2 === 0 ? 'MIXI Mall' : 'Toàn sàn'}
                      multiplier="x5"
                    />
                  ))}
                </View>
              )}

              <FoldedBlueRibbon title="DEAL DÙNG VOUCHER XTRA" highlight="SIÊU CHẤT" />

              <SpringPressable
                onPress={() => switchTab('sale')}
                scaleTo={0.985}
                style={{ width, height: heroHeight, backgroundColor: colors.navy }}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-real-mixi-squad.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={180}
                />
              </SpringPressable>

              <View style={c.voucherRailCard}>
                <FlatList
                  horizontal
                  data={collections.voucherDeals}
                  keyExtractor={(item) => item.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 8, gap: 9 }}
                  initialNumToRender={3}
                  maxToRenderPerBatch={3}
                  windowSize={3}
                  decelerationRate="fast"
                  renderItem={({ item }) => (
                    <EventProductRailCard
                      product={item}
                      cardWidth={voucherRailCardW}
                      variant="voucherCart"
                      onPress={() => openProduct(item.id)}
                      onQuickCart={() => openProduct(item.id)}
                    />
                  )}
                />
              </View>

              <PrimaryRibbon title="ƯU ĐÃI NGẬP TRÀN" />
              <FoldedBlueRibbon title="VOUCHER MIXI MALL" highlight="GIAO NHANH 2H" />

              <SpringPressable
                onPress={openMall}
                scaleTo={0.985}
                style={{ width, height: heroHeight, backgroundColor: colors.navy }}
              >
                <Image
                  source={webAsset('/tiki-ui/banner-real-mall-models.jpg')}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={180}
                />
              </SpringPressable>

              {allVouchers.length > 0 && (
                <View style={c.voucherGrid}>
                  {allVouchers.slice(0, 2).map((v) => (
                    <ScallopedVoucherTicket
                      key={'mall-' + v.code}
                      voucher={v}
                      variant="compact"
                      stubTone="navy"
                      claimed={Boolean(v.isClaimed || claimedLocal[v.code])}
                      busy={claimingCode === v.code}
                      onClaim={() => handleClaimVoucher(v)}
                      onInfo={() => showVoucherCondition(v)}
                      tagText="MIXI Mall"
                      multiplier="x10"
                    />
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      </Animated.ScrollView>

      {/* ================================================================ */}
      {/* Back to top                      */}
      {/* ================================================================ */}
      <Animated.View
        pointerEvents={topBtnEnabled ? 'auto' : 'none'}
        style={[
          c.backTopWrap,
          { bottom: Math.max(insets.bottom, 10) + 74 }, floating,
        ]}
      >
        <SpringPressable
          accessibilityLabel="Cuộn lên đầu trang"
          onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: !reduced })}
          haptic
          scaleTo={0.86}
          style={c.backTopBtn}
        >
          <Ionicons name="arrow-up" size={20} color={colors.blueDeep} />
        </SpringPressable>
      </Animated.View>

      {/* ================================================================ */}
      {/* SHOPEE 3-TAB STICKY BOTTOM BAR WITH SLIDING ROYAL-BLUE ACCENT    */}
      {/* ================================================================ */}
      <View style={[c.bottomBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {/* Animated sliding Royal-Blue top indicator bar */}
        <Animated.View
          pointerEvents="none"
          style={[
            c.bottomTopIndicatorWrap,
            {
              width: tabColW,
            }, slider,
          ]}
        >
          <View style={c.bottomTopIndicator} />
        </Animated.View>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'sale' }}
          onPress={() => switchTab('sale')}
          style={c.bottomTab}
        >
          <Text style={[c.tab1212Mark, activeTab === 'sale' && c.tab1212MarkActive]}>
            12⚡12
          </Text>
          <Text numberOfLines={2} style={[c.bottomLabel, activeTab === 'sale' && c.bottomLabelActive]}>
            Siêu Sale{'\n'}Sinh Nhật
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'fortune' }}
          onPress={() => switchTab('fortune')}
          style={c.bottomTab}
        >
          <Ionicons
            name={activeTab === 'fortune' ? 'bag-handle' : 'bag-handle-outline'}
            size={22}
            color={activeTab === 'fortune' ? colors.blueDeep : colors.muted}
          />
          <Text numberOfLines={2} style={[c.bottomLabel, activeTab === 'fortune' && c.bottomLabelActive]}>
            MIXI{'\n'}Chốt Năm
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'voucher' }}
          onPress={() => switchTab('voucher')}
          style={c.bottomTab}
        >
          <Ionicons
            name={activeTab === 'voucher' ? 'ticket' : 'ticket-outline'}
            size={22}
            color={activeTab === 'voucher' ? colors.blueDeep : colors.muted}
          />
          <Text numberOfLines={2} style={[c.bottomLabel, activeTab === 'voucher' && c.bottomLabelActive]}>
            Săn{'\n'}Voucher
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const c = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5ECF6',
    elevation: 2,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    marginHorizontal: 6,
    color: colors.ink,
    fontSize: 17.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  cartBadge: {
    position: 'absolute',
    top: 0,
    right: -1,
    minWidth: 16,
    paddingHorizontal: 3.5,
    textAlign: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.red,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.navy,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  toastText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600', flex: 1 },
  tabStack: { gap: 6 },

  heroDotsStrip: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 7,
    gap: 5,
    backgroundColor: '#FFFFFF',
  },
  heroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
  heroDotActive: {
    width: 20,
    backgroundColor: colors.blueDeep,
  },

  bulletBox: { paddingHorizontal: 14, gap: 4, marginBottom: 4 },
  bulletText: { color: colors.ink, fontSize: 12.5, lineHeight: 18 },
  voucherGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 10,
    marginTop: 4,
  },
  voucherRailCard: {
    marginHorizontal: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5ECF6',
    paddingVertical: 10,
    elevation: 2,
  },

  mallHotBox: {
    marginHorizontal: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5ECF6',
    padding: 10,
    elevation: 2,
  },
  mallHotRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },

  flashSectionCard: {
    marginHorizontal: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5ECF6',
    padding: 10,
    gap: 8,
    elevation: 2,
  },
  flashTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  flashTitle: { color: colors.blueDeep, fontSize: 13, fontWeight: '900' },
  countdownRight: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  countdownLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  clockRow: { flexDirection: 'row', alignItems: 'center' },
  clockBox: {
    backgroundColor: colors.navy,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    paddingHorizontal: 4.5,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    fontVariant: ['tabular-nums'],
  },
  clockColon: { color: colors.navy, fontSize: 11, fontWeight: '900', marginHorizontal: 1.5 },
  slotRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 2,
  },
  slotTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 6,
  },
  slotTabActive: { backgroundColor: '#FFFFFF', elevation: 2 },
  slotTime: { color: colors.muted, fontSize: 13.5, fontWeight: '700' },
  slotTimeActive: { color: colors.blueDeep, fontWeight: '900' },
  slotState: { color: colors.muted, fontSize: 9.5, fontWeight: '500' },
  slotStateActive: { color: colors.blueDeep, fontWeight: '700' },

  flashDealRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F1F5F9',
  },
  flashImgBox: {
    width: 96,
    height: 96,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flashImgTag: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    backgroundColor: colors.blueDeep,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderTopRightRadius: 5,
  },
  flashImgTagText: { color: '#FDE047', fontSize: 9, fontWeight: '900' },
  flashDealRight: { flex: 1, justifyContent: 'space-between', gap: 4 },
  flashDealName: { color: colors.ink, fontSize: 12.5, lineHeight: 17, fontWeight: '500' },
  mallTag: { backgroundColor: colors.navy, color: '#FDE047', fontSize: 9.5, fontWeight: '900' },
  origRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  origPrice: { color: colors.muted, fontSize: 11, textDecorationLine: 'line-through' },
  pctBadge: { backgroundColor: '#FEF2F2', paddingHorizontal: 4.5, paddingVertical: 1, borderRadius: 4 },
  pctText: { color: colors.red, fontSize: 10, fontWeight: '800' },
  flashBottomRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  flashPrice: { color: colors.blueDeep, fontSize: 15.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  progressTrack: {
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFE4E6',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 7, overflow: 'hidden' },
  progressText: { color: '#FFFFFF', fontSize: 8.5, fontWeight: '900' },
  buyNowBtn: {
    height: 31,
    paddingHorizontal: 13,
    borderRadius: 6,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 1,
  },
  buyNowText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },

  backTopWrap: {
    position: 'absolute',
    right: 14,
  },
  backTopBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFFF8',
    borderWidth: 1,
    borderColor: '#DCE6F5',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },

  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
    elevation: 10,
    position: 'relative',
  },
  bottomTopIndicatorWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    alignItems: 'center',
  },
  bottomTopIndicator: {
    width: 46,
    height: 2.8,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: colors.blueDeep,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tab1212Mark: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  tab1212MarkActive: {
    color: colors.blueDeep,
  },
  bottomLabel: {
    color: colors.muted,
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  bottomLabelActive: {
    color: colors.blueDeep,
    fontWeight: '800',
  },
});
