import Animated, { useAnimatedReaction, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { productSection } from '../../src/motion-math';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Skeleton } from '../../src/skeleton';
import { MotionPress as Pressable, Pulse, RollingText, useReducedMotion } from '../../src/motion';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CartBadge, CartFlight, FeedbackToast } from '../../src/shopping-motion';
import { api, coverPhoto, productPrice, segment, vnd, type Cart, type ItemKey, type Product, type Variant } from '../../src/api';
import { GradientFill } from '../../src/gradient';
import { cartWriteScope, writeCart } from '../../src/cart-update';
import { ProductEditorialDetails } from '../../src/product-editorial';
import { Reviews } from '../../src/reviews';
import { useBuyerAction, useLocalList } from '../../src/session';
import { colors, confirmHaptic, Notice, Page, styles } from '../../src/ui';
import { ShopVoucherPreview, type Shop } from '../../src/offers';
import { badgeLabels } from '../../src/shop-catalog';
import { ShopAvatar } from '../../src/shop-display';
import { useComparison } from '../../src/browse-tools';

import { ProductGallery } from '../../src/product-gallery';
import { ProductOptions, ProductPicker, type PurchaseMode, type Selection } from '../../src/product-picker';
import { optionAxes, resolveVariant, selectionFor, type Picks } from '../../src/product-options';
import { Mixi } from '../../src/chat-welcome';

export default function ProductDetail() {
  const { id, variantId } = useLocalSearchParams<{ id: string; variantId?: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const insets = useSafeAreaInsets();
  const { token, accountId, requireToken } = useBuyerAction();
  const recent = useLocalList('recent', accountId);
  const favorites = useLocalList('favorites', accountId);
  const comparison = useComparison();
  const tracked = useRef('');
  const [selectedVariantId, setSelectedVariantId] = useState<string>();
  const [sheet, setSheet] = useState<Selection>();
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState<{ id: number; message: string; added?: boolean }>();
  const [shareError, setShareError] = useState<unknown>(null);
  const [solidHeader, setSolidHeader] = useState(false);
  const [titleOpen, setTitleOpen] = useState(false);
  const adding = useRef(false);
  const layer = useRef<ComponentRef<typeof View>>(null);
  const source = useRef<ComponentRef<typeof View>>(null);
  const target = useRef<ComponentRef<typeof View>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const reviewsOffset = useSharedValue(0);
  const detailY = useSharedValue(0);
  const headerHeight = useSharedValue(0);
  const reduced = useReducedMotion();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(e => { scrollY.set(e.contentOffset.y); });
  const [tab, setTab] = useState(0);
  const [policyOpen, setPolicyOpen] = useState(false);
  const { width } = useWindowDimensions();
  useAnimatedReaction(
    () => scrollY.get() > Math.min(width, 490) - headerHeight.get() - 28,
    (value, prev) => { if (value !== (prev ?? false)) scheduleOnRN(setSolidHeader, value); },
  );
  useAnimatedReaction(
    () => productSection(scrollY.get(), headerHeight.get(), detailY.get(), reviewsOffset.get()),
    (value, prev) => { if (value !== (prev ?? 0)) scheduleOnRN(setTab, value); },
  );


  const productKey = ['product', id];
  const product = useQuery({
    queryKey: productKey,
    queryFn: ({ signal }) => api<Product>('/catalog/products/' + segment(id), { signal }),
    refetchInterval: sheet ? 30_000 : false,
  });
  const cartQuery = useQuery({
    queryKey: ['cart', accountId],
    queryFn: ({ signal }) => api<Cart>('/cart', { signal, token }),
    enabled: Boolean(token),
    staleTime: 30_000,
  });
  const cartCount = cartQuery.data?.shopGroups.reduce(
    (sum, g) => sum + g.items.reduce((sub, item) => sub + item.quantity, 0),
    0,
  ) ?? 0;

  const add = useMutation({
    scope: cartWriteScope(accountId),
    mutationFn: ({ token: authToken, item }: { token: string; item: ItemKey }) =>
      writeCart(client, accountId, () => api<Cart>('/cart/items', { token: authToken, data: item })),
    onSuccess: (_, request) => {
      setSheet(undefined);
      setNotice({ id: Date.now(), added: true, message: 'Đã thêm ' + request.item.quantity + ' sản phẩm vào giỏ.' });
      confirmHaptic();
    },
    onSettled: () => {
      adding.current = false;
    },
  });

  useEffect(() => {
    if (!recent.ready || !product.data || tracked.current === product.data.id) return;
    tracked.current = product.data.id;
    recent.update(product.data.id, false);
  }, [recent, product.data]);

  useEffect(() => {
    setSheet(undefined);
    setPolicyOpen(false);
    setTitleOpen(false);
    setSelectedVariantId(variantId);
    setQuantity(1);
    setNotice(undefined);
  }, [id, variantId]);

  const shopId = product.data?.shopSlug || product.data?.shopId;
  const { data: shop } = useQuery({
    queryKey: ['shop', shopId],
    queryFn: ({ signal }) => api<Shop>('/catalog/shops/' + segment(shopId!), { signal }),
    enabled: !!shopId,
  });
  const badge = badgeLabels[shop?.badge ?? 'NONE'];
  const stats = shop?.shopStats;
  if (product.isPending) return <Page><Skeleton kind="product" /></Page>;
  if (!product.data) return <Page><Notice error={product.error} retry={() => void product.refetch()} /></Page>;

  const item = product.data;
  const variant = item.variants.find((option) => option.id === selectedVariantId);
  const cost = productPrice(item, variant, quantity);
  const discountPct = cost.original != null && cost.original > cost.amount
    ? Math.round((1 - cost.amount / cost.original) * 100)
    : 0;
  const axes = optionAxes(item.variants);
  const saved = favorites.items.includes(id);
  const comparing = comparison.items.includes(id);
  const hasStock = item.variants.some((option) => option.stock > 0);
  const sectionOffset = (index: number) => index === 2 ? reviewsOffset.get() : index === 1 ? detailY.get() : 0;
  function jump(y: number) {
    scroll.current?.scrollTo({ y: Math.max(0, y - headerHeight.get() - 5), animated: !reduced });
  }
  function openSheet(mode: PurchaseMode, picks = selectionFor(axes, variant)) {
    add.reset();
    setSheet({ mode, picks, quantity: variant && resolveVariant(item.variants, axes, picks)?.id === variant.id ? quantity : 1 });
    void client.refetchQueries({ queryKey: productKey, exact: true, stale: true });
  }
  function closeSheet() {
    if (!adding.current) setSheet(undefined);
  }
  function preview(picks: Picks) {
    const match = resolveVariant(item.variants, axes, picks);
    if (!match || !match.stock) return openSheet('variant', picks);
    setSelectedVariantId(match.id);
    setQuantity(1);
  }
  function finish(option: Variant, count: number) {
    if (!sheet || adding.current || count < 1 || count > option.stock) return;
    setSelectedVariantId(option.id);
    setQuantity(count);
    if (sheet.mode === 'variant') return closeSheet();
    if (!token) closeSheet();
    const authToken = requireToken('/products/' + segment(id) + '?variantId=' + segment(option.id));
    if (!authToken) return;
    const request = { productId: id, variantId: option.id, quantity: count };
    if (sheet.mode === 'buy') {
      closeSheet();
      router.push({ pathname: '/checkout', params: { ...request, quantity: String(count) } });
    } else {
      adding.current = true;
      add.mutate({ token: authToken, item: request });
    }
  }
  const shareProduct = () => {
    void Share.share({ message: item.name + '\nhttps://muala.me/products/' + segment(id) }).catch(setShareError);
  };

  const toggleSave = () => {
    if (favorites.ready && requireToken('/products/' + segment(id))) {
      favorites.update(id);
      setNotice({ id: Date.now(), message: saved ? 'Đã bỏ lưu sản phẩm.' : 'Đã lưu sản phẩm vào mục Yêu thích.' });
      if (!saved) confirmHaptic();
    }
  };

  const openShop = () => router.push({ pathname: '/shops/[id]', params: { id: item.shopSlug || item.shopId } });
  const ask = () => router.push({ pathname: '/assistant', params: { productId: id } });
  const tryOn = () => router.push({ pathname: '/try-on', params: { productId: id } });
  const flyingImage = variant?.imageUrl || coverPhoto(item);
  const policy = shop?.policyAndPromotions || item.policyAndPromotions;
  const rating = item.reviewSummary;
  const hasRange = !variant && item.variants.some(v => v.stock > 0 && productPrice(item, v).amount !== cost.amount);
  const info = item.category === 'FASHION' ? 'Chọn size và phối đồ' :
    item.category === 'LIPSTICK' ? 'Chọn tông màu hợp với bạn' : 'Tư vấn theo loại da';
  const headerColor = solidHeader ? colors.navy : colors.paper;
  const headerButton = solidHeader ? s.topIcon : s.floating;
  const brand = item.brand?.trim();
  const displayTitle = item.name.replace(/^\[(?:best seller|bán chạy)\]\s*/i, '').trim() || item.name;
  return (
    <View style={s.page} ref={layer} collapsable={false}>
      <StatusBar style={solidHeader ? 'dark' : 'light'} />
      <View style={[s.header, { paddingTop: Math.max(insets.top, 6) + 4 }, solidHeader && s.solid]}
        onLayout={event => { headerHeight.set(event.nativeEvent.layout.height); }} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={5}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/')}
          style={({ pressed }) => [headerButton, pressed && styles.pressed]}>
          <Ionicons name="arrow-back" size={23} color={headerColor} />
        </Pressable>
        {solidHeader ? <View style={s.tabs}>
          {['Tổng quan','Chi tiết','Đánh giá'].map((name, index) => (
            <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === index }}
              onPress={() => jump(sectionOffset(index))} style={s.tab}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[s.tabName, tab === index && s.selected]}>{name}</Text>
              {tab === index && <View style={s.underline} />}
            </Pressable>
          ))}
        </View> : <View style={styles.flex} pointerEvents="none" />}
        <Pressable accessibilityRole="button" accessibilityLabel="Chia sẻ sản phẩm" onPress={shareProduct}
          style={({ pressed }) => [headerButton, pressed && styles.pressed]}>
          <Ionicons name="share-social-outline" size={20} color={headerColor} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Mở giỏ hàng" onPress={() => router.navigate('/cart')}
          style={({ pressed }) => [headerButton, pressed && styles.pressed]}>
          <View ref={target} collapsable={false}><Ionicons name="cart-outline" size={22} color={headerColor} /></View>
          <CartBadge count={cartCount} style={s.badge} delay={185} />
        </Pressable>
      </View>

      <Animated.ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}
        onScroll={onScroll} scrollEventThrottle={16}>
        <ProductGallery product={item} selectedImage={variant?.imageUrl} onTryOn={tryOn} />
        <View style={s.intro}>
          <View style={s.priceRow}>
            <View style={s.pricing}>
              {hasRange && <Text style={s.from}>Từ</Text>}
              <RollingText style={s.price} numberOfLines={1} adjustsFontSizeToFit>{vnd(cost.amount)}</RollingText>
              {discountPct > 0 && <Text style={s.saving}>−{discountPct}%</Text>}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={comparing ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'}
              accessibilityState={{selected: comparing}} onPress={() => comparison.toggle(item)}
              style={({pressed}) => [s.action, comparing && s.on, pressed && styles.pressed]}>
              <Ionicons name="git-compare-outline" size={20} color={comparing ? colors.blue : '#405470'} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Bỏ lưu sản phẩm' : 'Lưu sản phẩm'}
              accessibilityState={{selected: saved}} onPress={toggleSave}
              style={({pressed}) => [s.action, saved && s.saved, pressed && styles.pressed]}>
              <Pulse active={!!saved} burst><Ionicons name={saved ? 'heart' : 'heart-outline'} size={22} color={saved ? colors.red : '#405470'} /></Pulse>
            </Pressable>
          </View>
          {(cost.original != null || !!cost.badge) && <View style={styles.row}>
            {cost.original != null && <Text style={styles.originalPrice}>{vnd(cost.original)}</Text>}
            {!!cost.badge && <Text style={s.campaign}>{cost.badge}</Text>}
          </View>}
          {displayTitle.length > 95 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={displayTitle} accessibilityState={{ expanded: titleOpen }}
              onPress={() => setTitleOpen(v => !v)} style={s.titleRow}>
              <Text style={[s.name, styles.flex]} numberOfLines={titleOpen ? undefined : 3}>{displayTitle}</Text>
              <Ionicons name={titleOpen ? 'chevron-up' : 'chevron-down'} size={17} color="#526782" />
            </Pressable>
          ) : <Text accessibilityRole="header" style={s.name}>{displayTitle}</Text>}
          <View style={s.trust}>
            <Pressable accessibilityRole="button" accessibilityLabel="Xem đánh giá sản phẩm" onPress={() => jump(reviewsOffset.get())}
              style={({pressed}) => [s.rating, pressed && styles.pressed]}>
              <Ionicons name="star" size={16} color="#F59A0A" />
              {!!rating?.reviewCount && <Text style={s.ratingNum}>{(rating.trustWeightedRating ?? rating.avgRating).toFixed(2).replace('.', ',')}</Text>}
              <Text style={s.meta}>{rating?.reviewCount ? '(' + rating.reviewCount + ' đánh giá)' : 'Chưa có đánh giá'}</Text>
              <Ionicons name="chevron-forward" color="#718198" size={13} />
            </Pressable>
            {!!rating?.reviewCount && typeof rating.trustScorePercent === 'number' &&
              <View style={s.trustPill}>
                <Ionicons name="shield-checkmark" color="#156B5B" size={14} />
                <Text style={s.trustText}>Tin cậy {Math.round(rating.trustScorePercent)}%</Text>
              </View>}
          </View>
          <Notice error={shareError} />
          {hasStock && <ProductOptions product={item} variant={variant} open={() => openSheet('variant')} preview={preview} />}
          {comparison.items.length > 0 && (
            <Pressable accessibilityRole="button" onPress={() => router.push('/compare')} style={s.compareRow}>
              <Ionicons name="git-compare-outline" color={colors.blueDeep} size={17}/>
              <Text style={[s.link, styles.flex]}>Bàn cân AI · {comparison.items.length}/3 mẫu</Text>
              <Ionicons name="chevron-forward" color={colors.blueDeep} size={17}/>
            </Pressable>
          )}
        </View>

        <View style={s.block}>
          <Pressable accessibilityRole="button" accessibilityLabel={'Hỏi MIXI AI. ' + info} onPress={ask}
            style={({ pressed }) => [s.assistant, pressed && styles.pressed]}>
            <GradientFill horizontal colors={['#E6F1FF','#F3F7FF','#EBF1FF']} />
            <Mixi size={51}/>
            <View style={styles.flex}>
              <Text style={s.assistantTitle}>{info}</Text>
              <Text style={s.assistantNote}>Hỏi trợ lý MIXI AI</Text>
            </View>
            <View style={s.arrow}><Ionicons name="arrow-forward" size={18} color={colors.blueDeep} /></View>
          </Pressable>
          <View style={s.row}>
            <Ionicons name="cube-outline" size={21} color="#008471" />
            <View style={styles.flex}>
              <Text style={s.smallTitle}>Vận chuyển</Text>
              <Text style={s.body}>Phí và ngày giao dự kiến sẽ hiện khi bạn chọn địa chỉ nhận hàng.</Text>
            </View>
          </View>
          {!!policy && <Pressable accessibilityRole="button" accessibilityState={{expanded: policyOpen}}
            accessibilityLabel="Chính sách của shop" onPress={() => setPolicyOpen(v => !v)} style={[s.row, s.border]}>
            <Ionicons name="shield-checkmark-outline" size={21} color={colors.blueDeep} />
            <View style={styles.flex}>
              <Text style={s.smallTitle}>Chính sách của shop</Text>
              <Text style={s.body} numberOfLines={policyOpen ? undefined : 1}>{policy}</Text>
            </View>
            <Ionicons name={policyOpen ? 'chevron-up' : 'chevron-down'} size={17} color="#60718C" />
          </Pressable>}
        </View>

        {!!shop?.vouchers?.length && <View style={s.vouchers}>
          <ShopVoucherPreview shop={shop} returnTo={'/products/' + segment(id)} />
        </View>}
        <View style={s.shop}>
          <Pressable accessibilityRole="button" accessibilityLabel={'Xem shop ' + item.shopName}
            onPress={openShop} style={({pressed}) => [s.shopTop, pressed && styles.pressed]}>
            {shop ? <ShopAvatar shop={shop} size={46} /> : <Ionicons name="storefront-outline" color={colors.blue} size={36}/>}
            <View style={styles.flex}>
              <Text style={s.shopName} numberOfLines={2}>{item.shopName}</Text>
              <View style={s.shopByline}>
                {!!badge && <Text style={s.shopBadge}>{badge}</Text>}
                <Text style={s.meta} numberOfLines={1}>{shop ? shop.products.length + ' sản phẩm' : brand}</Text>
              </View>
            </View>
            <Text style={s.shopButton}>Xem shop</Text>
          </Pressable>
          {!!stats?.totalReviews && <View style={s.stats}>
            {[[stats.avgTrustRating > 0 ? stats.avgTrustRating.toFixed(1) + '/5' : '—', 'Điểm shop'],
              [stats.totalReviews.toLocaleString('vi-VN'),'Đánh giá'], [stats.replyRatePercent + '%','Phản hồi']].map(([value,label],i) => (
              <View key={label} style={[s.stat, i > 0 && s.statLine]}>
                <Text style={s.statValue}>{value}</Text><Text style={s.statLabel}>{label}</Text>
              </View>
            ))}
          </View>}
        </View>

        <View onLayout={e => { detailY.set(e.nativeEvent.layout.y); }}>
          <ProductEditorialDetails item={item} selectedVariant={variant} />
        </View>
        <View onLayout={e => { reviewsOffset.set(e.nativeEvent.layout.y); }}>
          <Reviews key={id} shop={shop ?? undefined} category={item.category} productId={id} initial={item.reviewSummary} onPageChange={offset => jump(reviewsOffset.get() + offset)} />
        </View>
      </Animated.ScrollView>

      {notice && <FeedbackToast key={notice.id} top={insets.top + 56} message={notice.message} onClose={() => setNotice(undefined)} />}
      {notice?.added && !!flyingImage &&
        <CartFlight key={'flight-' + notice.id} layer={layer} source={source} target={target} image={flyingImage} />}
      <View style={[s.bottom, { paddingBottom: Math.max(insets.bottom, 9) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Hỏi AI về sản phẩm này" onPress={ask}
          style={({pressed}) => [s.chat, pressed && styles.pressed]}>
          <Ionicons name="chatbubbles-outline" size={22} color={colors.blueDeep} />
          <Text style={s.chatLabel}>Hỏi AI</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Thêm vào giỏ hàng" disabled={!hasStock}
          onPress={() => openSheet('cart')} style={({pressed}) => [s.cart, !hasStock && styles.dim, pressed && styles.pressed]}>
          <View ref={source} collapsable={false}><Ionicons name="cart-outline" size={20} color={colors.blueDeep} /></View>
          <Text style={s.link}>Thêm giỏ</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Mua ngay" disabled={!hasStock}
          onPress={() => openSheet('buy')} style={({pressed}) => [s.buy, !hasStock && styles.dim, pressed && styles.pressed]}>
          <GradientFill horizontal colors={['#246CFB','#1B4DDD']} />
          <Text style={s.buyLabel}>{hasStock ? 'Mua ngay' : 'Tạm hết hàng'}</Text>
          {hasStock && <Text numberOfLines={1} adjustsFontSizeToFit style={s.buyPrice}>{hasRange ? 'Từ ' : ''}{vnd(cost.amount * quantity)}</Text>}
        </Pressable>
      </View>
      {sheet && <ProductPicker product={item} selection={sheet} close={closeSheet} confirm={finish}
        pending={add.isPending} error={add.error} />}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F1F4F9' },
  scroll: { paddingBottom: 16 },
  header: { position: 'absolute', zIndex: 5, top: 0, left: 0, right: 0, paddingHorizontal: 13, paddingBottom: 8,
    flexDirection: 'row', gap: 8, alignItems: 'center' },
  solid: { backgroundColor: '#FFFFFF', paddingHorizontal: 6, paddingBottom: 0, gap: 2, borderBottomWidth: 1, borderColor: '#E4ECF6' },
  floating: { width: 39, height: 39, borderRadius: 20, backgroundColor: '#0A1A36A6', alignItems: 'center', justifyContent: 'center' },
  topIcon: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  tabs: { flex: 1, flexDirection: 'row', justifyContent: 'space-evenly' },
  tab: { alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: 46 },
  tabName: { fontSize: 13, color: '#52647E', fontWeight: '500' },
  selected: { color: colors.blueDeep, fontWeight: '700' },
  underline: { position: 'absolute', bottom: 0, height: 3, width: 29, backgroundColor: colors.blue, borderRadius: 4 },
  badge: { position: 'absolute', top: 0, right: -2, fontSize: 10, fontWeight: '700', backgroundColor: colors.red, color: 'white',
    borderRadius: 10, minWidth: 17, textAlign: 'center', paddingHorizontal: 4, paddingVertical: 2 },
  intro: { backgroundColor: colors.paper, borderTopLeftRadius: 21, borderTopRightRadius: 21, paddingHorizontal: 16,
    paddingTop: 14, marginTop: -15, marginBottom: 9 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pricing: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  price: { color: '#1455DE', fontWeight: '800', fontSize: 26, letterSpacing: -.8, flexShrink: 1, fontVariant: ['tabular-nums'] },
  from: { color: colors.blueDeep, fontWeight: '600', fontSize: 14 },
  saving: { color: '#C63327', backgroundColor: '#FFEBE7', borderRadius: 6, fontSize: 12, fontWeight: '700', padding: 4 },
  campaign: { fontSize: 12, fontWeight: '700', color: '#BF4B16', flexShrink: 1 },
  action: { width: 39, height: 39, borderRadius: 20, backgroundColor: '#F2F5FA', justifyContent: 'center', alignItems: 'center' },
  saved: { backgroundColor: '#FFF0F3' },
  on: { backgroundColor: '#E2EEFF' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 5 },
  name: { fontSize: 16.5, fontWeight: '600', lineHeight: 23, letterSpacing: -.15, color: '#11223D', marginTop: 7 },
  trust: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 12, rowGap: 4, paddingVertical: 10 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 29 },
  ratingNum: { fontSize: 14, fontWeight: '700', color: '#172742' },
  meta: { fontSize: 13, color: '#53657F' },
  trustPill: { alignItems: 'center', flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7, backgroundColor: '#E7F8F2' },
  trustText: { color: '#126554', fontSize: 11.5, fontWeight: '600' },
  block: { backgroundColor: colors.paper, paddingHorizontal: 16, paddingTop: 13, marginBottom: 9 },
  assistant: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 15, overflow: 'hidden', paddingLeft: 7, paddingRight: 13, paddingVertical: 7 },
  assistantTitle: { fontSize: 14, color: '#143A78', fontWeight: '700', lineHeight: 20 },
  assistantNote: { fontSize: 12, lineHeight: 18, color: '#3261AB' },
  arrow: { width: 32, height: 32, backgroundColor: 'white', borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingVertical: 13 },
  smallTitle: { color: '#1B304F', fontWeight: '600', fontSize: 14, lineHeight: 20 },
  body: { fontSize: 13, color: '#566780', lineHeight: 19, marginTop: 3 },
  border: { borderTopWidth: 1, borderColor: '#EEF2F7' },
  compareRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 8, borderTopWidth: 1, borderColor: '#EFF2F7' },
  link: { fontSize: 13, color: colors.blueDeep, fontWeight: '700' },
  vouchers: { paddingHorizontal: 12, marginBottom: 9 },
  shop: { backgroundColor: colors.paper, padding: 16, gap: 14, marginBottom: 9 },
  shopTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shopByline: { flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 },
  shopName: { color: colors.navy, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  shopButton: { overflow: 'hidden', borderWidth: 1, borderColor: '#B8D1FB', paddingHorizontal: 11, paddingVertical: 9, borderRadius: 11,
    color: colors.blueDeep, fontSize: 13, fontWeight: '600', backgroundColor: '#F7FAFF' },
  shopBadge: { color: '#1C58C5', fontWeight: '700', fontSize: 12 },
  stats: { flexDirection: 'row', backgroundColor: '#F5F8FC', borderRadius: 14, paddingVertical: 12 },
  stat: { alignItems: 'center', flex: 1, gap: 3 },
  statValue: { color: '#173F88', fontWeight: '700', fontSize: 15 },
  statLabel: { color: '#53657A', fontSize: 12 },
  statLine: { borderLeftColor: '#DEE6F2', borderLeftWidth: 1 },
  bottom: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 12, paddingTop: 10, backgroundColor: '#FFFFFF',
    borderTopWidth: 1, borderColor: '#E7EDF6', boxShadow: '0 -5px 16px #0C30620A' },
  chat: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
  chatLabel: { fontSize: 11, color: '#2F4D80', fontWeight: '500' },
  cart: { flex: .85, gap: 5, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center',
    minHeight: 50, backgroundColor: '#EAF2FF', borderRadius: 14, paddingHorizontal: 5, paddingVertical: 6 },
  buy: { flex: 1.18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.blue,
    borderRadius: 14, minHeight: 50, paddingHorizontal: 7, paddingVertical: 5 },
  buyLabel: { color: 'white', fontSize: 15, fontWeight: '700' },
  buyPrice: { color: '#F2F7FF', fontSize: 12.5, fontWeight: '500' },
});
