import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { memo, useRef, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { coverPhoto, productPrice, vnd, type Product } from './api';
import { hasStock, score } from './browse';
import { GradientFill } from './gradient';
import { MotionPress, Pulse, useReducedMotion } from './motion';
import { variantPreview } from './product-options';
import { colors, styles, type Icon } from './ui';

const accents = ['#1165F4', '#2544D6'];
const tabIcons: Record<string, Icon> = { all: 'sparkles', discount: 'flame', rating: 'star' };

export function HomeFeedTabs({ tabs, current, select, filter }: {
  tabs: { key: string; label: string }[];
  current: string;
  select: (key: string) => void;
  filter: () => void;
}) {
  const reduced = useReducedMotion();
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef(0);
  const centers = useRef(new Map<string, number>());

  return <View style={s.strip}>
    <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}
      onLayout={e => { viewport.current = e.nativeEvent.layout.width; }}>
      {tabs.map(({ key, label }) => {
        const active = key === current;
        const icon = tabIcons[key];
        return <MotionPress key={key} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active }}
          onLayout={e => {
            const { x, width } = e.nativeEvent.layout;
            centers.current.set(key, x + width / 2);
          }}
          onPress={() => {
            const center = centers.current.get(key);
            if (center != null) strip.current?.scrollTo({ x: Math.max(0, center - viewport.current / 2), animated: !reduced });
            select(key);
          }}
          style={s.tab}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,
            { opacity: active ? 1 : 0, transitionProperty: 'opacity', transitionDuration: reduced ? 0 : 155 }]}>
            <GradientFill horizontal colors={accents} />
          </Animated.View>
          {icon && <Ionicons name={icon} size={15}
            color={active ? '#FFE17B' : key === 'discount' ? '#EF5726' : key === 'rating' ? '#EB950B' : colors.blue} />}
          <Text style={[s.label, active && s.active]}>{label}</Text>
        </MotionPress>;
      })}
    </ScrollView>
    <MotionPress accessibilityRole="button" accessibilityLabel="Lọc sản phẩm" hitSlop={4} style={s.filter} onPress={filter}>
      <Ionicons name="options-outline" size={17} color={colors.blueDeep} />
      <Text style={[s.label, s.filterText]}>Lọc</Text>
    </MotionPress>
  </View>;
}

function Signals({ product }: { product: Product }) {
  const summary = product.reviewSummary;
  const rating = score(product);
  if (summary?.reviewCount) {
    return <View style={s.signals}>
      {rating > 0 && <View style={s.rating}>
        <Ionicons name="star" size={12} color="#ED9600" />
        <Text style={s.score}>{rating.toFixed(1).replace('.', ',')}</Text>
      </View>}
      <Text style={s.note}>({summary.reviewCount})</Text>
      {summary.trustScorePercent != null && <View style={s.trust}>
        <Ionicons name="shield-checkmark" size={12} color="#04765F" />
        <Text style={s.trustText}>{Math.round(summary.trustScorePercent)}%</Text>
      </View>}
    </View>;
  }
  const { swatches, label } = variantPreview(product.variants);
  return <View style={s.signals}>
    {swatches.length ? <View style={s.palette}>
      {swatches.map(color => <View key={color} style={[s.swatch, { backgroundColor: color }]} />)}
    </View> : <Ionicons name="layers-outline" size={13} color="#6476A0" />}
    <Text style={s.note}>{label}</Text>
  </View>;
}

type Action = (product: Product) => void;

export const HomeProductCard = memo(function HomeProductCard({ product, saved, compared, save, compare, pick }: {
  product: Product; saved: boolean; compared: boolean; save: Action; compare: Action; pick: Action;
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const photo = coverPhoto(product);
  const price = productPrice(product);
  const available = hasStock(product);
  const discount = price.original ? Math.round(100 * (1 - price.amount / price.original)) : 0;
  const rating = score(product);
  const summary = product.reviewSummary;
  const warning = summary?.skuShield?.status === 'WARNING' ? summary.skuShield.title || 'Lưu ý khi mua' : '';
  const label = [product.name, vnd(price.amount), !available && 'Hết hàng',
    rating > 0 && rating.toFixed(1) + ' sao', summary?.reviewCount ? summary.reviewCount + ' đánh giá' : 'Chưa có đánh giá',
    summary?.trustScorePercent != null && 'Tin cậy ' + Math.round(summary.trustScorePercent) + '%',
    warning].filter(Boolean).join(', ');

  return <View style={[s.tile, compared && s.selected]}>
    <View style={styles.flex}>
      <MotionPress accessibilityRole="button" accessibilityLabel={label} depth={.986} style={styles.flex}
        onPress={() => router.push({ pathname: '/products/[id]', params: { id: product.id } })}>
        <View style={s.media}>
          <Ionicons name="image-outline" size={26} color="#B6C7E5" />
          {photo && <Image source={photo} recyclingKey={product.id} style={StyleSheet.absoluteFill}
            contentFit="cover" cachePolicy="memory-disk" transition={reduced ? 0 : 165} />}
          {!available ? <View style={s.veil}><Text style={s.out}>Hết hàng</Text></View>
            : discount > 0 && <View style={s.discount}>
              <Ionicons name="flash" color="#FFEF99" size={12} />
              <Text style={s.discountText}>−{discount}%</Text>
            </View>}
        </View>
        <View style={s.copy}>
          <Text style={s.title} numberOfLines={2}>{product.name}</Text>
          {!!warning && <View style={s.warningRow}>
            <Ionicons name="alert-circle" size={13} color="#AC5E0D" />
            <Text numberOfLines={1} style={s.warn}>{warning}</Text>
          </View>}
          <View style={available && s.reserveCart}>
            <View style={s.prices}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.74} style={s.price}>{vnd(price.amount)}</Text>
              {price.original != null && <Text style={s.was}>{vnd(price.original)}</Text>}
            </View>
            <Signals product={product} />
          </View>
        </View>
      </MotionPress>
      <MotionPress accessibilityRole="button" accessibilityLabel={(saved ? 'Bỏ lưu ' : 'Lưu ') + product.name}
        hitSlop={7} accessibilityState={{ selected: saved }} onPress={() => save(product)} style={[s.heart, saved && s.liked]}>
        <Pulse active={saved} burst>
          <Ionicons name={saved ? 'heart' : 'heart-outline'} size={19} color={saved ? colors.red : '#21365B'} />
        </Pulse>
      </MotionPress>
      {available && <MotionPress accessibilityRole="button" accessibilityLabel={'Chọn phân loại để thêm vào giỏ ' + product.name}
        hitSlop={5} style={s.cart} onPress={() => pick(product)}>
        <GradientFill colors={accents} />
        <Ionicons name="cart-outline" size={21} color="white" />
        <View style={s.plus}><Ionicons name="add" size={11} color="#1B3B9A" /></View>
      </MotionPress>}
    </View>
    <View style={s.storeBar}>
      <MotionPress accessibilityRole="button" accessibilityLabel={'Gian hàng ' + product.shopName} style={s.store}
        onPress={() => router.push({ pathname: '/shops/[id]', params: { id: product.shopSlug || product.shopId } })}>
        <Ionicons name="storefront" size={13} color="#5172BB" />
        <Text numberOfLines={1} style={s.shopName}>{product.shopName}</Text>
      </MotionPress>
      <View style={s.divider} />
      <MotionPress accessibilityRole="button" accessibilityLabel={(compared ? 'Bỏ so sánh ' : 'So sánh ') + product.name}
        accessibilityState={{ selected: compared }} hitSlop={4} style={s.compare} onPress={() => compare(product)}>
        <Pulse active={compared}>
          <Ionicons name={compared ? 'checkmark-circle' : 'git-compare-outline'} size={compared ? 20 : 17} color={colors.blueDeep} />
        </Pulse>
      </MotionPress>
    </View>
  </View>;
});

const s = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8, paddingVertical: 2 },
  tabs: { gap: 6, paddingLeft: 8, paddingRight: 3 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 12, backgroundColor: 'white',
    minHeight: 37, paddingHorizontal: 12, overflow: 'hidden' },
  label: { fontSize: 12.5, fontWeight: '600', color: '#435271' },
  active: { color: 'white', fontWeight: '700' },
  filter: { minHeight: 37, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 10,
    backgroundColor: 'white', borderWidth: 1, borderColor: '#C9D9FF', borderRadius: 12 },
  filterText: { color: colors.blueDeep, fontWeight: '700' },
  tile: { flex: 1, minWidth: 0, maxWidth: '49%', backgroundColor: 'white', borderRadius: 15, overflow: 'hidden',
    borderWidth: 1, borderColor: '#DCE7FC', boxShadow: '0 3px 9px #1638790A' },
  selected: { borderColor: colors.blue, outlineColor: colors.blue, outlineWidth: 1, outlineOffset: -2 },
  media: { aspectRatio: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    backgroundColor: '#F4F7FC', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#EDF1FA' },
  veil: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: '#17234D30' },
  out: { backgroundColor: '#122450DB', borderRadius: 20, color: 'white', fontSize: 12, paddingVertical: 6, paddingHorizontal: 12, fontWeight: '700' },
  discount: { position: 'absolute', left: 0, bottom: 7, flexDirection: 'row', alignItems: 'center', paddingLeft: 5, paddingRight: 8,
    backgroundColor: '#DE3150', borderTopRightRadius: 8, borderBottomRightRadius: 8, paddingVertical: 4 },
  discountText: { color: 'white', fontSize: 11, fontWeight: '800' },
  heart: { position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 17, alignItems: 'center',
    justifyContent: 'center', backgroundColor: '#FFFFFFF5', boxShadow: '0 2px 7px #142C6C29', borderWidth: 1, borderColor: '#EDF2FF' },
  liked: { backgroundColor: '#FFF2F6', borderColor: '#FFD8E2' },
  copy: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 9, gap: 5, flexGrow: 1, justifyContent: 'space-between' },
  title: { color: '#152344', fontSize: 13, fontWeight: '600', lineHeight: 18, minHeight: 36 },
  reserveCart: { paddingRight: 39 },
  prices: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  price: { color: '#134CE1', fontSize: 17, fontWeight: '800', letterSpacing: -.45, flexShrink: 1 },
  was: { color: '#65738F', fontSize: 10.5, textDecorationLine: 'line-through' },
  signals: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, minHeight: 17, flexWrap: 'wrap' },
  palette: { flexDirection: 'row', alignItems: 'center', paddingLeft: 4 },
  swatch: { width: 13, height: 13, marginLeft: -4, borderRadius: 7, borderWidth: 1.3, borderColor: 'white', outlineWidth: .5, outlineColor: '#1B315B26' },
  note: { fontSize: 10.8, color: '#536485', fontWeight: '500', flexShrink: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  score: { fontWeight: '700', fontSize: 11.5, color: '#764300' },
  trust: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 5, backgroundColor: '#E1F9F0', paddingHorizontal: 4, paddingVertical: 1.5 },
  trustText: { fontSize: 10, fontWeight: '700', color: '#04765F' },
  warningRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  warn: { fontSize: 10.5, flexShrink: 1, fontWeight: '600', color: '#924B07' },
  cart: { position: 'absolute', bottom: 13, right: 9, width: 34, height: 34, alignItems: 'center', justifyContent: 'center',
    borderRadius: 11, overflow: 'hidden', boxShadow: '0 3px 7px #134CE12B' },
  plus: { position: 'absolute', top: 3, right: 3, width: 12, height: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 6, backgroundColor: '#FFE276' },
  storeBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F6F9FF', borderTopColor: '#E8EFFF', borderTopWidth: StyleSheet.hairlineWidth },
  store: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 37, paddingHorizontal: 9 },
  shopName: { flexShrink: 1, fontSize: 11, fontWeight: '500', color: '#475A7C' },
  divider: { width: 1, height: 15, backgroundColor: '#DCE6FA' },
  compare: { width: 39, height: 37, alignItems: 'center', justifyContent: 'center' },
});
