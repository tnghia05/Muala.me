import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useIsFocused, useRouter } from 'expo-router';
import { memo, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { api, segment, vnd, type DealVoucher, type Product } from './api';
import { campaignRefreshMs, campaignState, campaignTime, flashState, type FlashState } from './campaign-timing';
import { normalizeVoucherCode, voucherExpired } from './checkout-flow';
import { useBuyerAction } from './session';
import { Button, Card, colors, confirmHaptic, Empty, IconButton, Loading, Notice, PriceLabel, styles, type Icon } from './ui';
import { MotionPress as Pressable, Pulse, MotionPress } from './motion';
import { VoucherTicket } from './voucher-ticket';
import type { ShopBlock } from './shop-catalog';
import { useChangeShopVoucher, useShopVoucherWallet } from './voucher-wallet';

export interface Shop {
  shopId: string;
  shopSlug?: string;
  shopName: string;
  description?: string;
  policyAndPromotions?: string;
  logoUrl?: string;
  coverUrl?: string;
  badge?: 'NONE' | 'MALL' | 'PREFERRED';
  shopStats?: { avgTrustRating: number; avgTrustScorePercent: number; totalReviews: number; replyRatePercent: number };
  storefrontLayout?: { blocks: ShopBlock[] } | null;
  products: Product[];
  vouchers?: DealVoucher[];
}

export interface CampaignBannerAsset {
  imageUrl?: string;
  url?: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
}

export interface Campaign {
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  bannerImageUrl: string;
  badgeText?: string;
  heroBanners?: Array<string | CampaignBannerAsset>;
  sectionBanners?: Array<string | CampaignBannerAsset>;
  approvedDealsCount?: number;
  participatingShopsCount?: number;
  totalSoldUnits?: number;
  status?: string;
  startsAt?: string;
  endsAt?: string;
}

interface CampaignShowcase {
  serverTime?: string;
  featuredCampaign: (Campaign & { flashSlots?: FlashSlot[] }) | null;
  activeCampaigns: Campaign[];
  platformVouchers: DealVoucher[];
}

interface CampaignDeal {
  id: string;
  productId: string;
  productName: string;
  productImage?: string | null;
  shopName?: string;
  slotId?: string;
  campaignPrice: number;
  originalPrice: number;
  remainingQuota: number;
}

export interface FlashSlot {
  slotId: string;
  label: string;
  state: FlashState;
  countdownTargetAt?: string;
  items: CampaignDeal[];
}

export interface CampaignLanding {
  serverTime?: string;
  campaign: Campaign;
  deals: CampaignDeal[];
  flashSlots: FlashSlot[];
  vouchers: DealVoucher[];
}

export function useCampaignShowcase(refreshOnSchedule = false) {
  const { token, accountId } = useBuyerAction();
  return useQuery({
    queryKey: ['campaign-home', accountId],
    queryFn: ({ signal }) => api<CampaignShowcase>('/campaigns/home-showcase', { token, signal }),
    refetchInterval: ({ state }) => {
      const featured = state.data?.featuredCampaign;
      return refreshOnSchedule && featured && !state.error
        ? campaignRefreshMs(featured, featured.flashSlots ?? [], campaignTime(state.data?.serverTime, state.dataUpdatedAt, Date.now()))
        : false;
    },
  });
}

export function showcaseCampaigns(data?: CampaignShowcase) {
  const campaigns = data ? [data.featuredCampaign, ...data.activeCampaigns].filter((item): item is Campaign => Boolean(item)) : [];
  return [...new Map(campaigns.map((item) => [item.slug, item])).values()];
}

export function CampaignShortcut({ fallbackImage, children }: { fallbackImage?: string; children: ReactNode }) {
  const router = useRouter();
  const focused = useIsFocused();
  const buyer = useBuyerAction();
  const { width } = useWindowDimensions();
  const promoRail = useRef<ComponentRef<typeof ScrollView>>(null);
  const [promoPage, setPromoPage] = useState(0);
  const [showVouchers, setShowVouchers] = useState(false);
  const query = useCampaignShowcase(focused);
  const now = campaignTime(query.data?.serverTime, query.dataUpdatedAt, Date.now());
  const campaigns = showcaseCampaigns(query.data).filter((campaign) => campaignState(campaign, now) !== 'ENDED');
  const featured = campaigns.find((campaign) => campaignState(campaign, now) === 'ACTIVE') ?? campaigns[0];
  const otherCampaigns = campaigns.filter((campaign) => campaign.slug !== featured?.slug).slice(0, 2);
  const fallback = featured?.slug !== query.data?.featuredCampaign?.slug;
  const landing = useQuery({
    queryKey: ['campaign', buyer.accountId, featured?.slug],
    enabled: Boolean(featured && fallback && focused),
    queryFn: ({ signal }) => api<CampaignLanding>('/campaigns/' + segment(featured!.slug), { token: buyer.token, signal }),
    refetchInterval: ({ state }) => focused && state.data && !state.error
      ? campaignRefreshMs(state.data.campaign, state.data.flashSlots, campaignTime(state.data.serverTime, state.dataUpdatedAt, Date.now()))
      : false,
  });
  const quoteTime = fallback ? campaignTime(landing.data?.serverTime, landing.dataUpdatedAt, Date.now()) : now;
  const featuredSlots = fallback ? landing.data?.flashSlots : query.data?.featuredCampaign?.flashSlots;
  const active = featured && campaignState(featured, quoteTime) === 'ACTIVE'
    ? featuredSlots?.find((slot) => flashState(slot, 'ACTIVE', quoteTime) === 'ACTIVE') : undefined;
  const deals = (active?.items ?? []).filter((deal) => deal.remainingQuota > 0).slice(0, 5);
  const promos = featured ? [featured, ...otherCampaigns] : [undefined];
  const promoRailWidth = width - 24;
  const promoWidth = Math.min(500, promoRailWidth - (otherCampaigns.length ? 18 : 0));
  const currentPage = Math.min(promoPage, promos.length - 1);
  const clockSource = fallback ? landing : query;
  const openCampaign = (campaign: Campaign) => router.push({ pathname: '/campaigns/[slug]', params: { slug: campaign.slug } });
  const openAssistant = () => router.push('/assistant');
  const openWallet = () => router.navigate({ pathname: '/account', params: { section: 'voucher' } });
  return <View style={storefront.group}>
    <View>
      <ScrollView ref={promoRail} horizontal showsHorizontalScrollIndicator={false} snapToInterval={promoWidth + 8}
        onMomentumScrollEnd={({ nativeEvent }) => setPromoPage(Math.max(0, Math.round(nativeEvent.contentOffset.x / (promoWidth + 8))))}
        decelerationRate="fast" contentContainerStyle={[storefront.promos,
          promos.length > 1 && { paddingRight: Math.max(0, promoRailWidth - promoWidth) }]}>
        {promos.map((campaign, index) => {
          const artwork = campaignImage(campaign?.bannerImageUrl) ?? (index === 0 ? fallbackImage : undefined);
          return <Pressable key={campaign?.slug ?? 'assistant'} accessibilityRole="button"
            accessibilityLabel={campaign ? 'Xem ' + campaign.name : 'Mở trợ lý mua sắm'}
            onPress={() => campaign ? openCampaign(campaign) : openAssistant()}
            style={({ pressed }) => [storefront.hero, { width: promoWidth }, index > 0 && storefront.heroAlternate, pressed && styles.pressed]}>
            {!!artwork && <Image source={artwork} cachePolicy="memory-disk" contentFit="cover"
              contentPosition="right center" style={[storefront.artwork, index > 0 && storefront.artworkAlternate]} />}
            <View style={[storefront.copy, artwork && (index > 0 ? storefront.copyAlternate : storefront.copyWithArtwork)]}>
              <Text style={storefront.eyebrow}>{campaign ? 'Ưu đãi trên Muala' : 'Muala AI'}</Text>
              <Text style={storefront.title} numberOfLines={2}>{campaign ? campaign.name.split(' — ')[0] : 'Tư vấn mua sắm'}</Text>
              <View style={storefront.heroLink}>
                <Text style={storefront.linkText}>{campaign ? 'Xem ưu đãi' : 'Hỏi trợ lý'}</Text>
                <Ionicons name="arrow-forward" color={colors.blueDeep} size={14} />
              </View>
            </View>
          </Pressable>;
        })}
      </ScrollView>
      {promos.length > 1 && <View style={storefront.promoPager}>
        <Pressable accessibilityRole="button" accessibilityLabel="Ưu đãi trước" disabled={currentPage === 0}
          onPress={() => { setPromoPage(currentPage - 1); promoRail.current?.scrollTo({ x: (currentPage - 1) * (promoWidth + 8) }); }}
          style={({ pressed }) => [storefront.pageArrow, currentPage === 0 && styles.dim, pressed && styles.pressed]}>
          <Ionicons name="chevron-back" color={colors.blueDeep} size={16} />
        </Pressable>
        <Text style={storefront.pageCounter} accessibilityLabel={'Ưu đãi ' + (currentPage + 1) + ' trong ' + promos.length}>
          {currentPage + 1}/{promos.length}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Ưu đãi tiếp theo" disabled={currentPage === promos.length - 1}
          onPress={() => { setPromoPage(currentPage + 1); promoRail.current?.scrollTo({ x: (currentPage + 1) * (promoWidth + 8) }); }}
          style={({ pressed }) => [storefront.pageArrow, currentPage === promos.length - 1 && styles.dim, pressed && styles.pressed]}>
          <Ionicons name="chevron-forward" color={colors.blueDeep} size={16} />
        </Pressable>
      </View>}
    </View>
    <View style={storefront.launcher}>
      {children}
      <View style={storefront.actions}>
        {featured && <StorefrontAction label="Flash Sale" icon="flash" onPress={() => openCampaign(featured)} color={colors.amber} />}
        <StorefrontAction label="Voucher" icon="ticket-outline" onPress={() => setShowVouchers((visible) => !visible)}
          expanded={showVouchers} color={colors.mint} />
        <StorefrontAction label="Tư vấn AI" icon="sparkles-outline" onPress={openAssistant} color={colors.mist} />
        <StorefrontAction label="Đã lưu" icon="heart-outline" color={colors.blush}
          onPress={() => router.navigate({ pathname: '/account', params: { section: 'saved' } })} />
      </View>
    </View>
    {showVouchers && <Card>
      <View style={styles.between}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, styles.flex]}>Voucher toàn sàn</Text>
        <IconButton icon="bookmark-outline" label="Mở kho voucher" onPress={openWallet} />
      </View>
      <VoucherList vouchers={query.data?.platformVouchers.slice(0, 2) ?? []} returnTo="/" />
    </Card>}
    {featured && active && deals.length > 0 && <View style={storefront.flash}>
      <View style={styles.between}>
        <View style={[styles.row, styles.flex]}>
          <Ionicons name="flash" color={colors.blueDeep} size={17} />
          <Text accessibilityRole="header" style={storefront.flashTitle}>Flash Sale</Text>
          <OfferClock focused={focused} target={active.countdownTargetAt} endsAt={featured.endsAt}
            serverTime={clockSource.data?.serverTime} fetchedAt={clockSource.dataUpdatedAt} label={active.slotId} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Xem tất cả ưu đãi Flash Sale"
          onPress={() => openCampaign(featured)} hitSlop={6} style={storefront.flashLink}>
          <Ionicons name="arrow-forward" color={colors.blueDeep} size={19} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={storefront.dealRail}>
        {deals.map((item) => <Pressable key={item.id} accessibilityRole="button"
          accessibilityLabel={item.productName + ', giá ưu đãi ' + vnd(item.campaignPrice)}
          onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.productId } })}
          style={({ pressed }) => [storefront.dealTile, pressed && styles.pressed]}>
          <View style={storefront.dealImage}>
            {item.productImage ? <Image source={item.productImage} cachePolicy="memory-disk"
              style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="bag-handle-outline" size={21} color={colors.muted} />}
            {item.originalPrice > item.campaignPrice && <Text style={storefront.dealDiscount}>
              −{Math.round((1 - item.campaignPrice / item.originalPrice) * 100)}%
            </Text>}
          </View>
          <Text style={storefront.dealText} numberOfLines={1}>{item.productName}</Text>
          <Text style={storefront.dealPrice}>{vnd(item.campaignPrice)}</Text>
          {item.originalPrice > item.campaignPrice && <Text style={storefront.dealOriginal}>{vnd(item.originalPrice)}</Text>}
        </Pressable>)}
      </ScrollView>
    </View>}
  </View>;
}

function OfferClock({ focused, target, endsAt, label, serverTime, fetchedAt }: {
  focused: boolean; target?: string; endsAt?: string; label: string; serverTime?: string; fetchedAt: number;
}) {
  const [localNow, setLocalNow] = useState(Date.now);
  const slotEnd = target ? Date.parse(target) : Infinity;
  const campaignEnd = endsAt ? Date.parse(endsAt) : Infinity;
  const end = Math.min(Number.isFinite(slotEnd) ? slotEnd : Infinity, Number.isFinite(campaignEnd) ? campaignEnd : Infinity);
  useEffect(() => {
    if (!focused || !Number.isFinite(end)) return;
    setLocalNow(Date.now());
    const timer = setInterval(() => setLocalNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [end, focused]);
  if (!Number.isFinite(end)) return <Text style={storefront.flashStatus}>{label}</Text>;
  const seconds = Math.max(0, Math.ceil((end - campaignTime(serverTime, fetchedAt, localNow)) / 1_000));
  const parts = [Math.floor(seconds / 3_600), Math.floor(seconds / 60) % 60, seconds % 60];
  return <Text style={storefront.flashStatus}
    accessibilityLabel={seconds ? 'Kết thúc sau ' + parts[0] + ' giờ ' + parts[1] + ' phút' : 'Khung giờ đã kết thúc'}>
    {seconds ? parts.map((part) => String(part).padStart(2, '0')).join(':') : 'Đã hết giờ'}
  </Text>;
}

function StorefrontAction({ label, icon, onPress, color, expanded }: { label: string; icon: Icon; onPress: () => void; color: string; expanded?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress}
    style={({ pressed }) => [storefront.action, pressed && styles.pressed]}>
    <View style={[storefront.actionIcon, { backgroundColor: color }]}><Ionicons name={icon} color={colors.navy} size={20} /></View>
    <Text style={storefront.actionLabel} numberOfLines={2}>{label}</Text>
  </Pressable>;
}

const storefront = StyleSheet.create({
  group: { gap: 11 },
  promos: { gap: 8 },
  promoPager: { position: 'absolute', left: '50%', bottom: 7, flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFFFFFF5', borderRadius: 11 },
  pageArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pageCounter: { color: colors.muted, fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
  hero: { minHeight: 133, backgroundColor: colors.mist, borderRadius: 15, overflow: 'hidden',
    borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth, justifyContent: 'center' },
  heroAlternate: { backgroundColor: colors.mint },
  artwork: { position: 'absolute', width: '52%', height: '100%', right: 0 },
  artworkAlternate: { width: '43%' },
  copy: { padding: 12, gap: 5, justifyContent: 'center' },
  copyWithArtwork: { width: '48%' },
  copyAlternate: { width: '57%' },
  eyebrow: { color: colors.muted, fontWeight: '600', fontSize: 11 },
  title: { color: colors.navy, fontWeight: '700', fontSize: 21, lineHeight: 25, letterSpacing: -.35 },
  heroLink: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 5, marginTop: 2 },
  linkText: { color: colors.blueDeep, fontWeight: '700', fontSize: 12, flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  launcher: { padding: 8, gap: 5, borderRadius: 14, backgroundColor: colors.paper },
  action: { flex: 1, minWidth: 65, minHeight: 52, padding: 4, alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionIcon: { width: 31, height: 31, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { color: colors.ink, fontSize: 11, lineHeight: 15, fontWeight: '600', textAlign: 'center' },
  flash: { gap: 6, paddingHorizontal: 9, paddingBottom: 9, borderRadius: 14, backgroundColor: colors.paper },
  flashTitle: { color: colors.navy, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  flashStatus: { color: colors.amberInk, backgroundColor: colors.amber, paddingHorizontal: 7, paddingVertical: 3,
    borderRadius: 7, overflow: 'hidden', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  flashLink: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dealRail: { gap: 6 },
  dealTile: { width: 91, backgroundColor: colors.canvas, borderRadius: 10, overflow: 'hidden', paddingBottom: 6 },
  dealImage: { height: 68, backgroundColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  dealDiscount: { position: 'absolute', right: 4, top: 4, color: colors.amberInk, backgroundColor: colors.amber,
    borderRadius: 6, overflow: 'hidden', paddingVertical: 2, paddingHorizontal: 4, fontSize: 10, fontWeight: '700' },
  dealText: { fontSize: 10, fontWeight: '600', color: colors.muted, paddingHorizontal: 6, paddingTop: 4 },
  dealPrice: { color: colors.blueDeep, fontSize: 13, fontWeight: '700', paddingHorizontal: 6, fontVariant: ['tabular-nums'] },
  dealOriginal: { color: colors.muted, fontSize: 10, textDecorationLine: 'line-through', paddingHorizontal: 6 },
});

export function VoucherList({ vouchers, shop, returnTo = '/account', compact = false }: {
  vouchers: DealVoucher[]; shop?: Shop; returnTo?: string; compact?: boolean;
}) {
  const buyer = useBuyerAction();
  const client = useQueryClient();
  const current = useShopVoucherWallet(shop ? buyer.accountId : undefined);
  const change = useChangeShopVoucher(buyer.accountId);
  const save = useMutation({
    mutationFn: async (voucher: DealVoucher) => {
      if (!buyer.token) throw new Error('Đăng nhập để lưu voucher.');
      if (!voucher.id) throw new Error('Không xác định được voucher.');
      await api('/campaigns/vouchers/' + segment(voucher.id) + '/claim', { token: buyer.token, method: 'POST' });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['vouchers'] });
      void client.invalidateQueries({ queryKey: ['campaign-home'] });
      void client.invalidateQueries({ queryKey: ['campaign'] });
      void client.invalidateQueries({ queryKey: ['cart', buyer.accountId], exact: true });
      void client.invalidateQueries({ queryKey: ['checkout-cart'] });
      confirmHaptic();
    },
  });
  const tickets = vouchers.map((voucher) => {
      const expired = voucher.isActive === false || voucherExpired(voucher, Date.now(), !shop);
      const code = normalizeVoucherCode(voucher.code);
      const claimed = shop ? current.data?.[shop.shopId]?.includes(code) : voucher.isClaimed;
      const removable = Boolean(shop && claimed);
      const action = (
        <MotionPress
          accessibilityRole="button"
          accessibilityLabel={(removable ? 'Bỏ lưu' : expired ? 'Hết hạn' : claimed ? 'Đã lưu' : 'Lưu') + ' ' + code}
          disabled={(Boolean(shop && buyer.token) && !current.isSuccess) || (!removable && Boolean(expired || claimed)) || save.isPending || change.isPending}
          onPress={() => {
            if (!buyer.requireToken(returnTo)) return;
            if (shop) change.mutate({ shopId: shop.shopId, code, save: !claimed }, {
              onSuccess: () => { if (!claimed) confirmHaptic(); },
            });
            else save.mutate(voucher);
          }}
          style={({ pressed }) => [
            voucherStyles.actionBtn,
            (claimed || expired) && voucherStyles.actionBtnSaved,
            pressed && styles.pressed,
          ]}
        >
          <Pulse active={!!claimed} stamp>
            <Text style={[voucherStyles.actionBtnText, (claimed || expired) && voucherStyles.actionBtnTextSaved]}>
            {removable ? 'Bỏ lưu' : expired ? 'Hết hạn' : claimed ? 'Đã lưu' : 'Lưu'}
            </Text>
          </Pulse>
        </MotionPress>
      );
      if (!compact) return <VoucherTicket key={code} offer={voucher} shop={!!shop}
        reason={expired ? 'Voucher không còn hiệu lực.' : undefined} action={action} />;
      const percent = voucher.discountType === 'PERCENT';
      return <View key={code} style={voucherStyles.compact}>
        <View style={styles.flex}>
          <Text style={voucherStyles.benefit}>Giảm {percent ? voucher.discountValue + '%' : vnd(voucher.discountValue)}</Text>
          <Text style={voucherStyles.terms}>Đơn từ {vnd(voucher.minOrderValue)}
            {percent && voucher.maxDiscount ? ' · Tối đa ' + vnd(voucher.maxDiscount) : ''}</Text>
          <Text style={voucherStyles.code} numberOfLines={1}>{code}</Text>
        </View>
        <View style={voucherStyles.cut}>
          <View style={[voucherStyles.notch, { top: -16 }]} />
          <View style={[voucherStyles.notch, { bottom: -16 }]} />
        </View>
        {action}
      </View>;
    });
  return <View style={{ gap: 8 }}>
    {compact ? <ScrollView horizontal showsHorizontalScrollIndicator={false}
      contentContainerStyle={voucherStyles.strip}>{tickets}</ScrollView> : tickets}
    <Notice error={save.error ?? change.error ?? current.error} retry={current.isError ? () => void current.refetch() : undefined} />
  </View>;
}

const voucherStyles = StyleSheet.create({
  strip: { gap: 9, paddingHorizontal: 11 },
  compact: { backgroundColor: '#EFF5FF', width: 247, borderRadius: 7, borderWidth: 1, borderColor: '#CCDEFF',
    flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 9, gap: 8, alignItems: 'center' },
  benefit: { fontSize: 14, fontWeight: '700', color: colors.blueDeep },
  terms: { fontSize: 11, lineHeight: 15, color: '#274783', marginTop: 3 },
  code: { fontSize: 10, color: '#52658A', marginTop: 4, letterSpacing: .4, fontWeight: '600' },
  cut: { alignSelf: 'stretch', borderLeftWidth: 1, borderStyle: 'dashed', borderColor: '#AEC8F9' },
  notch: { position: 'absolute', height: 12, width: 12, left: -6.5, borderRadius: 6, backgroundColor: colors.paper },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper },
  tab: { flex: 1, paddingVertical: 13, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  activeTab: { borderBottomColor: colors.blue },
  filterLabel: { fontSize: 13, color: colors.ink },
  active: { fontWeight: '600', color: colors.blueDeep },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 7, backgroundColor: colors.paper, borderRadius: 7 },
  input: { flex: 1, color: colors.ink, minHeight: 45, fontSize: 14 },
  wallet: { gap: 10, paddingBottom: 20 },
  heading: { color: colors.ink, fontSize: 14, fontWeight: '600', marginTop: 5 },
  actionBtn: {
    backgroundColor: colors.blueDeep,
    paddingHorizontal: 10,
    minHeight: 35,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnSaved: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.blueDeep },
  actionBtnText: { color: colors.paper, fontSize: 12, fontWeight: '700' },
  actionBtnTextSaved: { color: colors.blueDeep },
});

export function ShopVoucherPreview({ shop, returnTo }: { shop?: Shop; returnTo?: string }) {
  if (!shop?.vouchers?.length) return null;
  return <Card><Text style={styles.sectionTitle}>Voucher của shop</Text><VoucherList vouchers={shop.vouchers} shop={shop} returnTo={returnTo} /></Card>;
}

function SavedShopVouchers({ shopId, codes }: { shopId: string; codes: string[] }) {
  const { accountId } = useBuyerAction();
  const change = useChangeShopVoucher(accountId);
  const shop = useQuery({ queryKey: ['shop', shopId], queryFn: () => api<Shop>('/catalog/shops/' + segment(shopId)) });
  if (shop.isPending) return <Loading />;
  if (shop.isError) return <Notice error={shop.error} retry={() => void shop.refetch()} />;
  const vouchers = shop.data.vouchers?.filter((item) => codes.includes(normalizeVoucherCode(item.code))) ?? [];
  const missing = codes.filter((code) => !vouchers.some((item) => normalizeVoucherCode(item.code) === code));
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={voucherStyles.heading}>{shop.data.shopName}</Text>
    {!!vouchers.length && <VoucherList vouchers={vouchers} shop={shop.data} />}
    {missing.map((code) => <View key={code} style={styles.between}>
      <Text style={[styles.muted, styles.flex]}>{code} đã ngừng phát hành.</Text>
      <Button title={'Bỏ lưu mã ' + code} tone="quiet" disabled={change.isPending}
        onPress={() => change.mutate({ shopId, code, save: false })} />
    </View>)}
    <Notice error={change.error} />
  </View>;
}

export function VoucherWallet() {
  const { token, accountId } = useBuyerAction();
  const router = useRouter();
  const [scope, setScope] = useState('Tất cả');
  const [keyword, setKeyword] = useState('');
  const shops = useShopVoucherWallet(accountId);
  const platform = useQuery({ queryKey: ['vouchers', accountId], queryFn: () => api<DealVoucher[]>('/campaigns/vouchers/active', { token }) });
  const query = normalizeVoucherCode(keyword);
  const saved = Object.entries(shops.data ?? {}).map(([id, codes]) =>
    [id, codes.filter((code) => code.includes(query))] as const).filter(([, codes]) => codes.length);
  const codes = platform.data?.filter((voucher) => normalizeVoucherCode(voucher.code).includes(query)) ?? [];
  const claimed = codes.filter((voucher) => voucher.isClaimed);
  const available = codes.filter((voucher) => !voucher.isClaimed);
  const count = saved.reduce((sum, [, list]) => sum + list.length, 0);
  const tabs = { 'Tất cả': count + codes.length, MIXI: codes.length, Shop: count };
  const showShop = scope !== 'MIXI';
  const showPlatform = scope !== 'Shop';
  const empty = (!showShop || !count) && (!showPlatform || !codes.length);
  return <View style={voucherStyles.wallet}>
    <View style={voucherStyles.tabs}>
      {Object.entries(tabs).map(([name, total]) =>
        <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: scope === name }}
          style={[voucherStyles.tab, name === scope && voucherStyles.activeTab]} onPress={() => setScope(name)}>
          <Text style={[voucherStyles.filterLabel, name === scope && voucherStyles.active]}>{name} ({total})</Text>
        </Pressable>)}
    </View>
    <View style={voucherStyles.search}>
      <Ionicons name="ticket-outline" size={19} color={colors.blue} />
      <TextInput accessibilityLabel="Tìm mã voucher" placeholder="Tìm mã voucher" placeholderTextColor={colors.muted}
        value={keyword} onChangeText={setKeyword} autoCapitalize="characters" autoCorrect={false} style={voucherStyles.input} />
      {!!keyword && <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm" hitSlop={10} onPress={() => setKeyword('')}>
        <Ionicons name="close-circle" color={colors.muted} size={18} />
      </Pressable>}
    </View>
    {(platform.isPending || shops.isPending) && <Loading />}
    <Notice error={platform.error} retry={platform.isError ? () => void platform.refetch() : undefined} />
    <Notice error={shops.error} retry={shops.isError ? () => void shops.refetch() : undefined} />
    {showPlatform && !!claimed.length && <>
      <Text style={voucherStyles.heading}>MIXI Voucher đã lưu</Text>
      <VoucherList vouchers={claimed} />
    </>}
    {showShop && saved.map(([shopId, list]) => <SavedShopVouchers key={shopId} shopId={shopId} codes={list} />)}
    {showPlatform && !!available.length && <>
      <Text style={voucherStyles.heading}>Voucher toàn sàn có thể lưu</Text>
      <VoucherList vouchers={available} />
    </>}
    {platform.isSuccess && shops.isSuccess && empty && <Card>
      <Empty title={query ? 'Không tìm thấy mã' : scope === 'Shop' ? 'Chưa lưu voucher shop' : 'Chưa có voucher'} icon="ticket-outline"
        detail={query ? 'Thử nhập một phần khác của mã.' : 'Lưu mã ở trang sản phẩm hoặc gian hàng để dùng khi thanh toán.'}
        action={query ? <Button title="Xóa tìm kiếm" onPress={() => setKeyword('')} /> :
          <Button title="Khám phá sản phẩm" onPress={() => router.navigate('/')} />} />
    </Card>}
  </View>;
}

export const DealList = memo(function DealList({ deals, state }: { deals: CampaignDeal[]; state: FlashState }) {
  const router = useRouter();
  return <View style={dealList.list}>{deals.map((item) => {
    const active = state === 'ACTIVE' && item.remainingQuota > 0;
    const priceDescription = state === 'UPCOMING' ? 'Giá khi mở bán' : state === 'ENDED' ? 'Giá của khung đã qua' : 'Giá từng áp dụng';
    const availability = state === 'ACTIVE' ? (item.remainingQuota > 0 ? 'Còn ' + item.remainingQuota + ' suất' : 'Đã hết suất ưu đãi') : undefined;
    return <Pressable key={item.id} accessibilityRole="button" accessibilityHint="Mở chi tiết sản phẩm"
      accessibilityLabel={[item.productName, active ? 'Giá ưu đãi' : priceDescription, vnd(item.campaignPrice), availability].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.productId } })}
      style={({ pressed }) => [dealList.card, pressed && styles.pressed]}>
      <View style={dealList.photo}>
        {item.productImage ? <Image source={item.productImage} style={StyleSheet.absoluteFill} cachePolicy="memory-disk"
          contentFit="cover" recyclingKey={item.id} /> : <Ionicons name="bag-handle-outline" size={22} color={colors.muted} />}
      </View>
      <View style={[styles.flex, dealList.info]}>
        {!!item.shopName && <Text style={styles.muted} numberOfLines={1}>{item.shopName}</Text>}
        <Text style={styles.label} numberOfLines={2}>{item.productName}</Text>
        {active ? <PriceLabel amount={item.campaignPrice} original={item.originalPrice > item.campaignPrice ? item.originalPrice : undefined} />
          : <Text style={styles.muted}>{priceDescription} · {vnd(item.campaignPrice)}</Text>}
        {!!availability && <Text style={active ? styles.success : styles.muted}>{availability}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={17} color={colors.muted} />
    </Pressable>;
  })}</View>;
});

const dealList = StyleSheet.create({
  list: { gap: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, borderRadius: 12, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.paper },
  photo: { width: 68, height: 78, alignItems: 'center', justifyContent: 'center', borderRadius: 9,
    overflow: 'hidden', backgroundColor: colors.mist },
  info: { gap: 3 },
});

export function CampaignBanner({ banner }: { banner?: string }) {
  const image = campaignImage(banner);
  return image ? <Image source={image} cachePolicy="memory-disk" style={{ width: '100%', aspectRatio: 2.1, borderRadius: 16 }} contentFit="cover" /> : null;
}

export function campaignImage(path?: string | null) {
  if (!path) return undefined;
  if (path.startsWith('https://') || path.startsWith('http://')) return path;
  return path.startsWith('/') ? 'https://muala.me' + path : undefined;
}
