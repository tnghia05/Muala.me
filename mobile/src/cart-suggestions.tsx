import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable } from './motion';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { coverPhoto, productPrice, vnd, type CartItem } from './api';
import { catalogFilters } from './catalog-navigation';
import { searchCatalog } from './discovery';
import { colors, styles } from './ui';

const filters = catalogFilters('');

export function CartSuggestions({ items }: { items: CartItem[] }) {
  const router = useRouter();
  const catalog = useQuery({
    queryKey: ['catalog', filters],
    queryFn: ({ signal }) => searchCatalog(filters, signal),
    staleTime: 90_000,
  });
  const products = useMemo(() => {
    const inCart = new Set(items.map((item) => item.productId));
    const categories = new Set(items.map((item) => item.category));
    return (catalog.data ?? [])
      .filter((p) => !inCart.has(p.id) && p.variants.some((v) => v.stock > 0) && coverPhoto(p))
      .sort((a, b) => Number(categories.has(b.category)) - Number(categories.has(a.category))
        || (b.reviewSummary?.reviewCount ?? 0) - (a.reviewSummary?.reviewCount ?? 0))
      .slice(0, 4);
  }, [items, catalog.data]);

  if (!products.length) return null;
  return <View>
    <View style={s.heading}>
      <View style={s.rule} />
      <Ionicons name="sparkles" color={colors.blue} size={15} />
      <Text style={s.headingText} accessibilityRole="header">Có thể bạn cũng thích</Text>
      <View style={s.rule} />
    </View>
    <View style={s.grid}>
      {products.map((product) => {
        const price = productPrice(product);
        const rating = product.reviewSummary;
        return <Pressable key={product.id} accessibilityRole="button"
          accessibilityLabel={product.name + ', ' + vnd(price.amount)}
          onPress={() => router.push({ pathname: '/products/[id]', params: { id: product.id } })}
          style={({ pressed }) => [s.tile, pressed && styles.pressed]}>
          <Image source={coverPhoto(product)} style={s.image} cachePolicy="memory-disk" contentFit="cover" recyclingKey={product.id} />
          {price.original != null && price.original > price.amount &&
            <Text style={s.discount}>−{Math.round((1 - price.amount / price.original) * 100)}%</Text>}
          <View style={s.copy}>
            <Text style={s.name} numberOfLines={2}>{product.name}</Text>
            <View style={styles.between}>
              <Text style={s.price} numberOfLines={1}>{vnd(price.amount)}</Text>
              {!!rating?.reviewCount && <View style={s.rating}>
                <Ionicons name="star" size={11} color={colors.orange} />
                <Text style={s.ratingText}>{rating.avgRating.toFixed(1)}</Text>
              </View>}
            </View>
          </View>
        </Pressable>;
      })}
    </View>
  </View>;
}

const s = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 13, paddingHorizontal: 32 },
  headingText: { color: colors.blueDeep, fontSize: 14, fontWeight: '600' },
  rule: { height: StyleSheet.hairlineWidth, flex: 1, marginHorizontal: 4, backgroundColor: '#AFC9FA' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  tile: { width: '49%', backgroundColor: colors.paper, overflow: 'hidden', borderRadius: 8 },
  image: { width: '100%', aspectRatio: 1, backgroundColor: colors.mist },
  discount: { position: 'absolute', right: 0, top: 0, borderBottomLeftRadius: 5, paddingHorizontal: 6,
    paddingVertical: 3, backgroundColor: colors.mist, color: colors.blueDeep, fontSize: 11, fontWeight: '700' },
  copy: { padding: 8, gap: 5 },
  name: { fontSize: 12.5, lineHeight: 17, minHeight: 34, color: colors.ink },
  price: { fontSize: 14, color: colors.blueDeep, fontWeight: '700', flexShrink: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ratingText: { color: '#545F70', fontSize: 11 },
});
