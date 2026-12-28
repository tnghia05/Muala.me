import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable, Pulse, useReducedMotion } from './motion';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { memo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hasStock, score } from './browse';
import type { BrowseActions } from './browse-tools';
import { coverPhoto, productPrice, vnd, type Product } from './api';

export const colors = {
  navy: '#0F172A',
  ink: '#222222',
  blue: '#2563EB',
  blueDeep: '#1D4ED8',
  blueDark: '#163EB5',
  sky: '#DBEAFE',
  mist: '#EEF4FF',
  canvas: '#F5F5F5',
  paper: '#FFFFFF',
  muted: '#757575',
  line: '#EAECEF',
  orange: '#F59E0B',
  teal: '#00A88F',
  green: '#059669',
  red: '#E11D48',
  lime: '#DBEAFE',
  navyText: '#DBEAFE',
  mint: '#ECFDF5',
  blush: '#FFF1F2',
  amber: '#FEF3C7',
  amberInk: '#92400E',
};

export type Icon = keyof typeof Ionicons.glyphMap;

export function Page({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={styles.page} edges={['left', 'right']}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>{children}</ScrollView> : children}
    </SafeAreaView>
  );
}

export function ScreenTitle({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: Icon }) {
  return <View style={[styles.screenTitle, icon && styles.titlePanel]}>
    {icon && <View style={styles.titleSymbol}><Ionicons name={icon} size={21} color={colors.blueDeep} /></View>}
    <View style={[styles.flex, styles.titleCopy]}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {description && <Text style={styles.muted}>{description}</Text>}
    </View>
    {action}
  </View>;
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function SectionLabel({ icon, title }: { icon: Icon; title: string }) {
  return <View style={styles.row}>
    <View style={styles.sectionSymbol}><Ionicons name={icon} size={17} color={colors.blueDeep} /></View>
    <Text accessibilityRole="header" style={[styles.sectionTitle, styles.flex]}>{title}</Text>
  </View>;
}

export function Button({ title, onPress, icon, tone = 'main', disabled, busy }: {
  title: string; onPress: () => void; icon?: Icon; tone?: 'main' | 'quiet' | 'danger'; disabled?: boolean; busy?: boolean;
}) {
  const foreground = tone === 'main' ? colors.paper : tone === 'danger' ? colors.red : colors.blueDeep;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled || busy), busy }}
    disabled={disabled || busy} onPress={onPress}
    style={({ pressed }) => [styles.button, tone === 'main' ? styles.primary : tone === 'danger' ? styles.danger : styles.secondary,
      (disabled || busy) && styles.dim, pressed && styles.pressed]}>
    {busy ? <ActivityIndicator color={foreground} /> : icon && <Ionicons name={icon} size={17} color={foreground} />}
    <Text style={[styles.buttonText, { color: foreground }]}>{title}</Text>
  </Pressable>;
}

export function IconButton({ icon, label, onPress, badgeCount = 0 }: {
  icon: Icon; label: string; onPress: () => void; badgeCount?: number;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={badgeCount ? label + ', ' + badgeCount + ' sản phẩm' : label} onPress={onPress}
    style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
    <Ionicons name={icon} size={20} color={colors.blueDeep} />
    {badgeCount > 0 && <Text style={styles.iconBadge}>{badgeCount > 99 ? '99+' : badgeCount}</Text>}
  </Pressable>;
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(active) }}
    onPress={onPress} style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}>
    <Text style={[styles.chipText, active && styles.chipSelected]}>{label}</Text>
  </Pressable>;
}

export function Field({ label, onFocus, onBlur, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return <View style={styles.field}><Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted}
      {...props}
      onFocus={(event) => { setFocused(true); onFocus?.(event); }}
      onBlur={(event) => { setFocused(false); onBlur?.(event); }}
      style={[styles.input, props.multiline && styles.multiline, focused && styles.inputFocused, props.style]} />
  </View>;
}

export function Notice({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return <View accessibilityLiveRegion="polite" style={styles.notice}>
    <Text style={styles.error}>{error instanceof Error ? error.message : String(error)}</Text>
    {retry && <Button title="Thử lại" onPress={retry} tone="quiet" />}
  </View>;
}

export function Empty({ title, detail, icon = 'bag-handle-outline', action }: {
  title: string; detail?: string; icon?: Icon; action?: ReactNode;
}) {
  return <View style={styles.empty}>
    <View style={styles.emptyIcon}><Ionicons name={icon} color={colors.blue} size={26} /></View>
    <Text style={styles.sectionTitle}>{title}</Text>
    {detail && <Text style={[styles.muted, styles.center]}>{detail}</Text>}
    {action}
  </View>;
}

export function Loading() {
  return <View style={styles.empty} accessibilityLabel="Đang tải"><ActivityIndicator color={colors.blue} size="large" /></View>;
}

export function PriceLabel({ amount, original, badge }: { amount: number; original?: number | null; badge?: string | null }) {
  return <View style={styles.priceGroup}>
    <View style={styles.priceRow}>
      <Text style={styles.price}>{vnd(amount)}</Text>
      {original != null && <Text accessibilityLabel={'Giá thường ' + vnd(original)} style={styles.originalPrice}>{vnd(original)}</Text>}
    </View>
    {!!badge && <Text style={styles.dealBadge}>{badge}</Text>}
  </View>;
}

type CardProps = { product: Product; matchLabel?: string; dense?: boolean; inShop?: boolean };

// Keep whole favourite/comparison lists out of memoized image cards.
export function ProductCard({ actions, ...cardProps }: CardProps & { actions?: BrowseActions }) {
  const id = cardProps.product.id;
  return <ProductTile {...cardProps} saved={actions?.saved.items.includes(id)} compared={actions?.compare.items.includes(id)}
    onSave={actions?.toggleSave} onCompare={actions?.compare.toggle} />;
}

const ProductTile = memo(function ProductTile({ product, matchLabel, dense = false, saved, compared, onSave, onCompare, inShop }: CardProps & {
  saved?: boolean; compared?: boolean; onSave?: (product: Product) => void; onCompare?: (product: Product) => void;
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const image = coverPhoto(product);
  const cost = productPrice(product);
  const discount = cost.original && cost.original > cost.amount ? Math.round(100 * (1 - cost.amount / cost.original)) : 0;
  const summary = product.reviewSummary;
  const rating = score(product);
  const available = hasStock(product);
  const warning = summary?.skuShield?.status === 'WARNING';
  const name = product.name;
  return <View style={[styles.productCard, dense && styles.productCardDense, !!onSave && card.grid, compared && card.selected]}>
    <Pressable accessibilityRole="button" accessibilityLabel={[name, matchLabel, vnd(cost.amount),
      !available && 'Hết hàng', rating > 0 && rating.toFixed(1) + ' sao'].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/products/[id]', params: { id: product.id } })}
      style={({ pressed }) => [styles.flex, pressed && styles.pressed]}>
      <View style={[styles.productImageHolder, dense && styles.productImageSquare]}>
        <Ionicons name="image-outline" size={26} color="#CBD5E1" />
        {image && <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover"
          cachePolicy="memory-disk" transition={reduced ? 0 : 165} recyclingKey={product.id} />}
        {!available ? <Text style={card.out}>Hết hàng</Text> : discount > 0 &&
          <Text style={card.discount}>−{discount}%</Text>}
        {!!matchLabel && <Text style={styles.matchLabel}>{matchLabel}</Text>}
      </View>
      <View style={styles.productMeta}>
        <Text style={styles.productName} numberOfLines={2}>{name}</Text>
        <View style={card.price}>
          <Text style={styles.cardPrice} numberOfLines={1}>{vnd(cost.amount)}</Text>
          {!!cost.original && <Text style={card.was}>{vnd(cost.original)}</Text>}
        </View>
        <View style={card.signal}>
          {rating > 0 && <View style={card.star}><Ionicons name="star" size={10} color="#EF9C00" />
            <Text style={card.score}>{rating.toFixed(1)}</Text>
          </View>}
          <Text numberOfLines={1} style={card.count}>{summary?.reviewCount ? summary.reviewCount + ' đánh giá' : 'Chưa có đánh giá'}</Text>
        </View>
        {!!summary?.reviewCount && (summary.trustScorePercent != null || warning) && <View style={styles.cardTagRow}>
          {summary.trustScorePercent != null && <View style={styles.trustTag}>
            <Ionicons name="shield-checkmark" size={11} color={colors.blueDeep} />
            <Text style={card.trust}>Tin cậy {Math.round(summary.trustScorePercent)}%</Text>
          </View>}
          {warning && <Text style={card.warn}>Lưu ý</Text>}
        </View>}
      </View>
    </Pressable>
    {!!onSave && <Pressable accessibilityRole="button" accessibilityLabel={(saved ? 'Bỏ lưu ' : 'Lưu ') + name}
      accessibilityState={{ selected: !!saved }} onPress={() => onSave(product)} style={card.heart}>
      <Pulse active={!!saved} burst><Ionicons name={saved ? 'heart' : 'heart-outline'} color={saved ? colors.red : '#27374D'} size={18} /></Pulse>
    </Pressable>}
    <View style={card.foot}>
      {!inShop && <Pressable style={card.shop} accessibilityRole="button" accessibilityLabel={'Gian hàng ' + product.shopName}
        onPress={() => router.push({ pathname: '/shops/[id]', params: { id: product.shopSlug || product.shopId } })}>
        <Ionicons name="storefront-outline" size={12} color={colors.muted} />
        <Text style={card.shopName} numberOfLines={1}>{product.shopName}</Text>
      </Pressable>}
      {!!onCompare && <Pressable accessibilityRole="button" accessibilityLabel={(compared ? 'Bỏ so sánh ' : 'So sánh ') + name}
        accessibilityState={{ selected: !!compared }} onPress={() => onCompare(product)}
        style={[card.compare, inShop && card.shopCompare, compared && card.chosen]}>
        <Ionicons name={compared ? 'checkmark' : 'git-compare-outline'} size={17} color={compared ? 'white' : colors.blueDeep} />
        {!!inShop && <Text style={{ color: compared ? 'white' : colors.blueDeep, fontSize: 12, fontWeight: '600' }}>
          {compared ? 'Đã chọn' : 'So sánh'}
        </Text>}
      </Pressable>}
    </View>
  </View>;
});

const card = StyleSheet.create({
  grid: { maxWidth: '49.1%' },
  selected: { outlineColor: colors.blue, outlineWidth: 1.5, outlineOffset: -1 },
  out: { position: 'absolute', paddingHorizontal: 14, paddingVertical: 6, fontSize: 12, color: 'white', backgroundColor: '#172642B8', borderRadius: 16 },
  discount: { position: 'absolute', left: 0, top: 0, backgroundColor: '#E8F1FF', paddingVertical: 3, paddingHorizontal: 6,
    fontSize: 11, fontWeight: '700', color: colors.blueDeep, borderBottomRightRadius: 6 },
  price: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'baseline' },
  was: { fontSize: 10.5, color: colors.muted, textDecorationLine: 'line-through' },
  signal: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 18 },
  star: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 3, backgroundColor: '#FFF7DB', paddingHorizontal: 4, paddingVertical: 1 },
  score: { fontSize: 10.5, fontWeight: '600', color: '#805109' },
  count: { fontSize: 11, color: '#545D6A', flexShrink: 1 },
  trust: { fontSize: 10, color: colors.blueDeep, fontWeight: '500' },
  warn: { fontSize: 10, borderRadius: 3, paddingHorizontal: 5, paddingVertical: 1, color: '#984B08', backgroundColor: '#FFF1DB' },
  heart: { position: 'absolute', top: 5, right: 5, backgroundColor: '#FFFFFFED', width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  foot: { paddingHorizontal: 7, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 5 },
  shop: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 37 },
  shopName: { fontSize: 11, flex: 1, color: '#555F70' },
  compare: { width: 30, height: 28, borderRadius: 6, backgroundColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  shopCompare: { flex: 1, flexDirection: 'row', gap: 5, marginVertical: 6, height: 34 },
  chosen: { backgroundColor: colors.blueDeep },
});

export function confirmHaptic() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 28, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  screenTitle: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 3 },
  title: { color: colors.navy, fontSize: 23, lineHeight: 29, fontWeight: '700', letterSpacing: -.4 },
  titleCopy: { gap: 3 },
  titlePanel: { borderRadius: 16, padding: 13, backgroundColor: colors.mist },
  titleSymbol: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
  sectionSymbol: { width: 31, height: 31, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mist },
  sectionTitle: { color: colors.navy, fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -.12 },
  text: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  center: { textAlign: 'center' },
  label: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  price: { color: colors.blueDeep, fontWeight: '700', fontSize: 16, fontVariant: ['tabular-nums'] },
  priceGroup: { gap: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 },
  originalPrice: { color: colors.muted, fontSize: 12, textDecorationLine: 'line-through' },
  dealBadge: { alignSelf: 'flex-start', color: colors.blueDeep, backgroundColor: colors.sky, borderRadius: 4,
    overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 2, fontSize: 10, fontWeight: '800' },
  productCard: { flex: 1, minWidth: 0, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.paper },
  productCardDense: { borderRadius: 6 },
  productImageHolder: { height: 164, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9', overflow: 'hidden' },
  productImageSquare: { height: 'auto', aspectRatio: 1, alignSelf: 'stretch' },
  matchLabel: { position: 'absolute', bottom: 6, left: 6, borderRadius: 4, backgroundColor: colors.blueDeep,
    color: colors.paper, overflow: 'hidden', fontSize: 9.5, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 2.5 },
  productMeta: { paddingHorizontal: 7, paddingTop: 7, paddingBottom: 8, gap: 4 },
  productName: { color: colors.ink, fontWeight: '400', minHeight: 33, fontSize: 12.5, lineHeight: 16.5 },
  cardTagRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  trustTag: { flexDirection: 'row', alignItems: 'center', gap: 2.5, backgroundColor: colors.mist, paddingHorizontal: 4.5, paddingVertical: 1.5, borderRadius: 2.5 },
  cardPrice: { color: colors.blueDeep, fontWeight: '700', fontSize: 14.5, fontVariant: ['tabular-nums'] },
  card: { padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper, gap: 10 },
  button: { minHeight: 46, paddingHorizontal: 13, paddingVertical: 7, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  primary: { backgroundColor: colors.blue },
  secondary: { backgroundColor: colors.mist },
  danger: { backgroundColor: colors.blush },
  buttonText: { fontWeight: '700', fontSize: 13, lineHeight: 18, textAlign: 'center', flexShrink: 1 },
  iconButton: { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mist },
  iconBadge: { position: 'absolute', right: 2, top: 2, minWidth: 17, textAlign: 'center', paddingHorizontal: 3,
    color: colors.paper, backgroundColor: colors.red, overflow: 'hidden', borderRadius: 9, fontSize: 10, fontWeight: '900' },
  chip: { minHeight: 44, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: colors.paper },
  chipActive: { backgroundColor: colors.mist, borderColor: colors.blue },
  chipText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  chipSelected: { color: colors.blueDeep, fontWeight: '700' },
  dim: { opacity: .55 },
  pressed: { opacity: .83 },
  field: { gap: 6 },
  input: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.canvas, color: colors.ink, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15 },
  inputFocused: { borderColor: colors.blue, backgroundColor: colors.paper },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  notice: { padding: 12, gap: 8, borderRadius: 13, backgroundColor: colors.blush },
  error: { color: colors.red, lineHeight: 19, fontWeight: '600' },
  success: { color: colors.green, fontWeight: '700' },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 28, gap: 11 },
  emptyIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
});
