import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable } from './motion';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { memo, useState } from 'react';
import { FlatList, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { coverPhoto, productPrice, segment, vnd, type Product } from './api';
import { GradientFill } from './gradient';
import { campaignImage, type Shop } from './offers';
import { PurchaseSheet } from './purchase-ui';
import { badgeLabels, shopRating, type ShopSlide } from './shop-catalog';
import { Button, colors, Notice, styles } from './ui';

export function ShopAvatar({ shop, size = 55 }: { shop: Shop; size?: number }) {
  const [failed, setFailed] = useState(false);
  const logo = campaignImage(shop.logoUrl);
  return <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    {logo && !failed ? <Image source={logo} onError={() => setFailed(true)} style={StyleSheet.absoluteFill}
      contentFit="cover" cachePolicy="memory-disk" recyclingKey={shop.shopId} />
      : <Text style={s.initial}>{shop.shopName.trim().slice(0, 1).toUpperCase()}</Text>}
  </View>;
}

export function ShopDetails({ shop, onClose }: { shop: Shop; onClose: () => void }) {
  const [error, setError] = useState<unknown>();
  const stats = shop.shopStats;
  const badge = badgeLabels[shop.badge ?? 'NONE'];
  const story = shop.storefrontLayout?.blocks?.find((b) => b.enabled !== false && b.type === 'BRAND_STORY');
  const storyImage = campaignImage(story?.storyImageUrl);
  const about = story?.storyBody || shop.description;
  const metrics = [
    ['Sản phẩm', shop.products.length.toLocaleString('vi-VN')],
    ['Đánh giá', stats?.totalReviews ? (stats.avgTrustRating > 0 ? stats.avgTrustRating.toFixed(2) + '/5 · ' : '') + stats.totalReviews.toLocaleString('vi-VN') + ' lượt' : 'Chưa có đánh giá'],
    ...(stats?.totalReviews ? [
      ['Độ tin cậy của đánh giá', stats.avgTrustScorePercent + '%'],
      ['Tỷ lệ phản hồi đánh giá', stats.replyRatePercent + '%'],
    ] : []),
  ];
  return <PurchaseSheet title="Chi tiết Shop" onClose={onClose}>
    <View style={styles.row}>
      <ShopAvatar shop={shop} />
      <View style={styles.flex}>
        <Text style={styles.sectionTitle}>{shop.shopName}</Text>
        {!!badge && <Text style={s.badgeCopy}>{badge}</Text>}
      </View>
    </View>
    {metrics.map(([label, value]) => <View key={label} style={s.metric}>
      <Text style={[styles.text, styles.flex]}>{label}</Text>
      <Text style={styles.label}>{value}</Text>
    </View>)}
    {!!about && <>
      <Text style={s.heading}>{story?.title || 'Giới thiệu Shop'}</Text>
      {storyImage && <Image source={storyImage} style={s.story} contentFit="cover" cachePolicy="memory-disk" />}
      <Text style={styles.text}>{about}</Text>
    </>}
    {!!shop.policyAndPromotions && <>
      <Text style={s.heading}>Chính sách và ưu đãi</Text>
      <Text style={styles.text}>{shop.policyAndPromotions}</Text>
    </>}
    <Notice error={error} />
    <Button title="Chia sẻ Shop" icon="share-social-outline" tone="quiet"
      onPress={() => void Share.share({ message: shop.shopName + ' https://muala.me/shops/' + segment(shop.shopSlug || shop.shopId) }).catch(setError)} />
  </PurchaseSheet>;
}

export function ShopBanner({ slides, onOpen }: { slides: ShopSlide[]; onOpen: (slide: ShopSlide) => void }) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const page = width - 16;
  return <View style={s.banner}>
    <FlatList horizontal pagingEnabled showsHorizontalScrollIndicator={false}
      data={slides} keyExtractor={(item, i) => item.imageUrl + i}
      onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / page))}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" accessibilityLabel={item.headline || 'Xem sản phẩm'}
          onPress={() => onOpen(item)} style={({ pressed }) => [{ width: page, height: Math.min(210, page * .44), justifyContent: 'flex-end' }, pressed && styles.pressed]}>
          <Image source={campaignImage(item.imageUrl)} style={StyleSheet.absoluteFill} cachePolicy="memory-disk" contentFit="cover" />
          <GradientFill colors={[{ offset: '0%', color: '#081530', opacity: .01 }, { offset: '100%', color: '#081530', opacity: .84 }]} />
          <View style={s.caption}>
            <Text numberOfLines={2} style={s.headline}>{item.headline || 'Khám phá bộ sưu tập'}</Text>
            <View style={s.arrow}><Ionicons name="arrow-forward" size={17} color={colors.paper} /></View>
          </View>
        </Pressable>
      )} />
    {slides.length > 1 && <View style={s.dots} pointerEvents="none">
      {slides.map((_, i) => <View key={i} style={[s.dot, i === index && s.current]} />)}
    </View>}
  </View>;
}

export const ShopProduct = memo(function ShopProduct({ item, small = false }: { item: Product; small?: boolean }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const uri = coverPhoto(item);
  const { amount, original, badge } = productPrice(item);
  const discount = original && original > amount ? Math.round(100 * (1 - amount / original)) : 0;
  const soldOut = !item.variants.some((v) => v.stock > 0);
  const count = item.reviewSummary?.reviewCount ?? 0;
  return <Pressable accessibilityRole="button" accessibilityLabel={[item.name, vnd(amount), soldOut && 'Hết hàng'].filter(Boolean).join(', ')}
    style={({ pressed }) => [s.product, small ? { width: Math.min(164, width * .36) } : styles.flex, pressed && styles.pressed]}
    onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.id } })}>
    <View style={s.photo}>
      <Ionicons name="image-outline" size={22} color={colors.muted} />
      {uri && <Image source={uri} recyclingKey={item.id} contentFit="cover" cachePolicy="memory-disk" style={StyleSheet.absoluteFill} />}
      {soldOut ? <Text style={s.soldOut}>Hết hàng</Text> : discount > 0 && <Text style={s.deal}>−{discount}%</Text>}
    </View>
    <View style={s.description}>
      <Text numberOfLines={2} style={[s.productName, small && s.smallName]}>{item.name}</Text>
      <View style={s.priceLine}>
        <Text numberOfLines={1} style={[s.price, small && s.smallPrice]}>{vnd(amount)}</Text>
        {!small && !!original && <Text style={s.original}>{vnd(original)}</Text>}
      </View>
      {!!badge && !small && <Text style={s.campaign} numberOfLines={1}>{badge}</Text>}
      {!small && <View style={s.reviewLine}>
        {count > 0 && <View style={s.star}>
          <Ionicons name="star" size={10} color="#E59600" /><Text style={s.score}>{shopRating(item).toFixed(1)}</Text>
        </View>}
        <Text style={s.reviews}>{count ? count.toLocaleString('vi-VN') + ' đánh giá' : 'Chưa có đánh giá'}</Text>
      </View>}
    </View>
  </Pressable>;
});

export function ShopCollection({ title, products, onOpen }: { title: string; products: Product[]; onOpen: () => void }) {
  if (!products.length) return null;
  return <View style={s.collection}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Xem tất cả · ' + title} onPress={onOpen}
      style={({ pressed }) => [s.sectionHead, pressed && styles.pressed]}>
      <Text numberOfLines={2} style={[s.heading, styles.flex]}>{title}</Text>
      <Text style={s.link}>Xem tất cả</Text>
      <Ionicons name="chevron-forward" size={14} color={colors.blueDeep} />
    </Pressable>
    <ScrollView horizontal contentContainerStyle={s.rail} showsHorizontalScrollIndicator={false}>
      {products.map((p) => <ShopProduct small item={p} key={p.id} />)}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  avatar: { backgroundColor: colors.paper, overflow: 'hidden', borderColor: colors.paper, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 24, fontWeight: '800', color: colors.blueDeep },
  badgeCopy: { color: colors.blueDeep, fontSize: 12, fontWeight: '600', marginTop: 4 },
  metric: { flexDirection: 'row', alignItems: 'center', paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, gap: 8 },
  story: { width: '100%', aspectRatio: 2, borderRadius: 8 },
  banner: { marginHorizontal: 8, marginTop: 8, borderRadius: 10, overflow: 'hidden', backgroundColor: '#1A345D' },
  caption: { paddingHorizontal: 14, paddingBottom: 19, flexDirection: 'row', alignItems: 'center', gap: 12 },
  headline: { color: colors.paper, fontSize: 17, lineHeight: 22, fontWeight: '700', flex: 1 },
  arrow: { borderRadius: 16, borderWidth: 1, borderColor: '#FFFFFFB0', width: 31, height: 31, alignItems: 'center', justifyContent: 'center' },
  dots: { position: 'absolute', left: 15, bottom: 8, flexDirection: 'row', gap: 4 },
  dot: { borderRadius: 2, backgroundColor: '#FFFFFF80', height: 4, width: 4 },
  current: { width: 15, backgroundColor: colors.paper },
  heading: { color: colors.ink, fontSize: 14.5, fontWeight: '600', lineHeight: 20 },
  collection: { backgroundColor: colors.paper, borderRadius: 10, marginHorizontal: 8, marginTop: 8, overflow: 'hidden' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, paddingVertical: 12, gap: 4, minHeight: 46 },
  link: { fontSize: 12, color: colors.blueDeep },
  rail: { paddingHorizontal: 10, gap: 8, paddingBottom: 5 },
  product: { borderRadius: 7, overflow: 'hidden', backgroundColor: colors.paper },
  photo: { aspectRatio: 1, width: '100%', backgroundColor: '#F1F5FC', alignItems: 'center', justifyContent: 'center', borderRadius: 6, overflow: 'hidden' },
  soldOut: { position: 'absolute', color: colors.paper, backgroundColor: '#15233FBF', fontSize: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15 },
  deal: { position: 'absolute', top: 0, right: 0, paddingHorizontal: 6, paddingVertical: 3, borderBottomLeftRadius: 6,
    color: colors.blueDeep, backgroundColor: '#EDF6FFF5', fontSize: 12, fontWeight: '600' },
  description: { paddingVertical: 7, paddingHorizontal: 7, gap: 5 },
  productName: { color: colors.ink, fontSize: 13, lineHeight: 17, minHeight: 34 },
  smallName: { fontSize: 12.5, lineHeight: 16, minHeight: 32 },
  priceLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 4 },
  price: { fontSize: 15.5, color: colors.blueDeep, fontWeight: '700', fontVariant: ['tabular-nums'] },
  smallPrice: { fontSize: 14 },
  original: { textDecorationLine: 'line-through', color: colors.muted, fontSize: 11 },
  campaign: { alignSelf: 'flex-start', fontSize: 10.5, color: colors.blueDeep, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, backgroundColor: colors.mist },
  reviewLine: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 18 },
  star: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#FFF8E6', borderRadius: 3, paddingHorizontal: 4, paddingVertical: 1.5 },
  score: { fontSize: 11, color: '#664008', fontWeight: '600' },
  reviews: { color: '#5F6671', fontSize: 11, flexShrink: 1 },
});
