import { MotionPress as Pressable, Reveal } from '../src/motion';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { StudioArt } from '../src/ai-studio';
import { GradientFill } from '../src/gradient';
import { commonRadarAxes, hasReviewEvidence, sizeLabel } from '../src/ai-shopping';
import { api, coverPhoto, productPrice, vnd, type Product } from '../src/api';
import { matchesComparisonType, score } from '../src/browse';
import { useAllProducts, useComparison } from '../src/browse-tools';
import { CompareRadar, series } from '../src/compare-radar';
import { matchesCatalogKeyword } from '../src/discovery';
import { ShoppingText } from '../src/shopping-text';
import { Button, colors, Empty, Loading, Notice, SectionLabel, styles } from '../src/ui';

interface ComparedProduct extends Product {
  minPrice: number;
  maxPrice: number;
  totalStock: number;
  variantCount: number;
  radarScores: Record<string, number>;
}
interface Compare {
  products: ComparedProduct[];
  radarAxes: string[];
  radarAxisLabels: Record<string, string>;
  aiVerdict: string;
  aiHighlights: string[];
}

export default function CompareScreen() {
  const params = useLocalSearchParams<{ q?: string; focusId?: string; ids?: string }>();
  return <CompareBoard key={JSON.stringify([params.ids, params.q, params.focusId])} {...params} />;
}

function CompareBoard({ q, focusId, ids }: { q?: string; focusId?: string; ids?: string }) {
  const insets = useSafeAreaInsets();
  const picks = useComparison(ids?.split(',').filter(Boolean));
  const router = useRouter();
  const catalog = useAllProducts();
  const [keyword, setKeyword] = useState(q?.slice(0, 120) ?? '');
  const [picking, setPicking] = useState(Boolean(focusId));
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(8);
  const category = picks.selected.find(Boolean)?.category;
  const choices = useMemo(() => {
    const term = keyword.trim();
    const filtered = (catalog.data ?? []).filter(product =>
      (!category || category === product.category) && !picks.items.includes(product.id)
      && (!term || (focusId && term === q
        ? product.id === focusId || matchesComparisonType(product, term)
        : matchesCatalogKeyword(product, term))));
    const first = filtered.findIndex(p => p.id === focusId);
    if (first > 0) filtered.unshift(...filtered.splice(first, 1));
    return filtered;
  }, [catalog.data, category, focusId, keyword, picks.items, q]);
  const invalid = picks.selected.some((item) => item && item.category !== category);
  const enabled = picks.items.length >= 2 && picks.selected.every(Boolean) && !invalid;
  const query = useQuery({
    queryKey: ['compare-result', picks.items],
    enabled,
    queryFn: ({ signal }) => api<Compare>('/catalog/compare', { data: { productIds: picks.items }, signal, timeoutMs: 40_000 }),
    retry: false, staleTime: 120_000, refetchOnWindowFocus: false,
  });
  const comparison = enabled ? query.data : undefined;
  const ordered = picks.items.map(id => comparison?.products.find(p => p.id === id));
  const result = comparison && ordered.every((p): p is ComparedProduct => !!p)
    ? { ...comparison, products: ordered } : undefined;
  const radarAxes = result ? commonRadarAxes(result.radarAxes, result.products) : [];
  const hasReviews = result?.products.some(p => p.reviewSummary?.reviewCount);
  const fashionPair = enabled && picks.selected.every(p => p?.category === 'FASHION');
  const showPicker = picks.items.length < 2 || (picking && picks.items.length < 3);
  const slots = [0, 1, 2];
  const open = (id: string) => router.push({ pathname: '/products/[id]', params: { id } });
  function remove(id: string) {
    picks.update(id);
    setKeyword('');
    setPicking(false);
  }

  return <View style={s.screen}>
    <StatusBar style="light" />
    <View style={[s.head, { paddingTop: Math.max(insets.top, 6) }]}>
      <StudioArt />
      <Pressable accessibilityLabel="Quay lại" style={s.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
        <Ionicons name="arrow-back" size={23} color="white" />
      </Pressable>
      <Text style={s.title}>Bàn cân AI</Text>
      <View style={s.counter}><Ionicons name="git-compare" size={16} color="#CEEEFF"/><Text style={s.countText}>{picks.items.length} / 3</Text></View>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.scroll, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
    <View style={s.panel}>
      <GradientFill colors={['#EDF4FF', '#FFFFFF']} />
      <View style={styles.between}>
        <Text style={s.heading}>{enabled ? 'Mẫu đang so sánh' : 'Chọn mẫu để so sánh'}</Text>
        {picks.items.length > 0 && <Pressable accessibilityRole="button" hitSlop={9} onPress={() => {
          picks.clear(); setKeyword(''); setPicking(false);
        }}><Text style={s.link}>Bỏ tất cả</Text></Pressable>}
      </View>
      <View style={s.row}>
        {slots.map((index) => {
          const id = picks.items[index];
          const product = picks.selected[index];
          const query = picks.selections[index];
          const letter = 'ABC'[index];
          if (!id) return <Pressable style={s.slot} key={index} accessibilityRole="button" accessibilityLabel={'Thêm mẫu ' + letter}
            onPress={() => { setPicking(true); setKeyword(''); }}>
            <View style={s.placeholder}>
              <View style={s.plus}><Ionicons name="add" size={22} color={colors.blueDeep} /></View>
              <Text style={s.add}>Thêm {letter}</Text>
            </View>
          </Pressable>;
          return <View style={s.slot} key={id}>
            <Pressable onPress={() => open(id)} accessibilityRole="button">
              <View style={s.photo}>
                {product && <Image source={coverPhoto(product)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />}
                <Text style={[s.letter, { backgroundColor: series[index] }]}>{letter}</Text>
              </View>
              <Text style={s.name} numberOfLines={2}>{product?.name ?? (query?.isError ? 'Không tải được mẫu' : 'Đang tải…')}</Text>
              {product && <Text style={s.price}>{vnd(productPrice(product).amount)}</Text>}
            </Pressable>
            <Pressable style={s.remove} hitSlop={10} accessibilityRole="button" accessibilityLabel={'Bỏ mẫu ' + letter}
              onPress={() => remove(id)}><Ionicons name="close" size={16} color="white" /></Pressable>
            {query?.isError && <Pressable onPress={() => void query.refetch()}><Text style={s.link}>Thử lại</Text></Pressable>}
          </View>;
        })}
      </View>
      {!enabled && <Text style={s.help}>{invalid ? 'Các mẫu khác ngành hàng. Hãy bỏ mẫu không cùng ngành.' : 'Chọn 2–3 sản phẩm cùng ngành để xem giá, đánh giá và gợi ý phù hợp.'}</Text>}
    </View>

    {showPicker && <View style={s.panel}>
      <View style={styles.between}>
        <View style={styles.flex}><SectionLabel icon="add-circle-outline" title={category ? 'Chọn thêm cùng ngành' : 'Chọn nhanh sản phẩm'} /></View>
        {enabled && <Pressable onPress={() => setPicking(false)}><Text style={s.link}>Đóng</Text></Pressable>}
      </View>
      <View style={s.search}>
        <Ionicons name="search-outline" size={17} color={colors.muted} />
        <TextInput placeholder="Tên sản phẩm, thương hiệu, shop" value={keyword} accessibilityLabel="Tìm mẫu so sánh"
          onChangeText={(text) => { setKeyword(text); setLimit(8); }} style={s.input} autoCorrect={false} />
        {!!keyword && <Pressable onPress={() => setKeyword('')}><Ionicons name="close-circle" size={18} color={colors.muted} /></Pressable>}
      </View>
      {!picks.ready || catalog.isPending ? <Loading /> : catalog.isError ? <Notice error={catalog.error} retry={() => void catalog.refetch()} /> :
        !choices.length ? <Empty icon="search-outline" title="Không có mẫu phù hợp" detail="Thử từ khóa khác hoặc bỏ mẫu đã chọn để đổi ngành." /> :
          choices.slice(0, limit).map((item) => <Pressable key={item.id} style={s.option} accessibilityRole="button"
            accessibilityLabel={'Chọn ' + item.name} onPress={() => {
              picks.toggle(item);
              if (picks.items.length >= 1) { setPicking(false); setKeyword(''); }
            }}>
            <Image source={coverPhoto(item)} style={s.thumb} cachePolicy="memory-disk" contentFit="cover" />
            <View style={styles.flex}>
              <Text numberOfLines={2} style={s.optionName}>{item.name}</Text>
              <Text style={s.price}>{vnd(productPrice(item).amount)}</Text>
            </View>
            <Ionicons name="add-circle-outline" size={22} color={colors.blueDeep} />
          </Pressable>)}
      {choices.length > limit && <Button title="Xem thêm mẫu" tone="quiet" onPress={() => setLimit(limit + 8)} />}
    </View>}

    {enabled && query.isPending && <View style={s.panel}><Loading /><Text style={s.help}>Đang đối chiếu các mẫu đã chọn…</Text></View>}
    {enabled && <Notice error={query.error} retry={() => void query.refetch()} />}
    {comparison && !result && <Notice error="Chưa nhận đủ mẫu để đối chiếu." retry={() => void query.refetch()} />}
    {result && <>
      <Verdict key={picks.items.join(',')} data={result} products={picks.selected.filter((p): p is Product => !!p)} />
      <View style={s.panel}>
        <SectionLabel icon="stats-chart-outline" title="Thông số đối chiếu" />
        <View style={s.metrics}>
          {hasReviews ? <>
            <Metric label="Điểm sau điều chỉnh" values={result.products.map(p => p.reviewSummary?.reviewCount ? score(p).toFixed(2) + '/5' : '—')} />
            <Metric label="Lượt đánh giá" values={result.products.map(p => String(p.reviewSummary?.reviewCount ?? 0))} />
            <Metric label="Độ tin cậy" values={result.products.map(p => p.reviewSummary?.reviewCount && p.reviewSummary.trustScorePercent != null ? p.reviewSummary.trustScorePercent + '%' : '—')} />
          </> : <>
            <Metric label="Phân loại" values={result.products.map(p => String(p.variantCount))} />
            <Metric label="Tồn kho" values={result.products.map(p => p.totalStock > 0 ? p.totalStock + ' món' : 'Hết hàng')} />
          </>}
          {expanded && <>
            <Metric label="Khoảng giá niêm yết" values={result.products.map(p => vnd(p.minPrice) + (p.maxPrice > p.minPrice ? ' – ' + vnd(p.maxPrice) : ''))} />
            {hasReviews && <>
              <Metric label="Phân loại" values={result.products.map(p => String(p.variantCount))} />
              <Metric label="Tồn kho" values={result.products.map(p => p.totalStock > 0 ? p.totalStock + ' món' : 'Hết hàng')} />
            </>}
            {radarAxes.map(axis => <Metric key={axis} label={result.radarAxisLabels?.[axis] ?? axis}
              values={result.products.map(p => p.radarScores[axis] + '/100')} />)}
          </>}
        </View>
        {radarAxes.length > 0 && <CompareRadar key={picks.items.join(',')} data={{ ...result, radarAxes }} />}
        <Pressable onPress={() => setExpanded(!expanded)} accessibilityRole="button" accessibilityState={{expanded}} style={s.expand}>
          <Text style={s.link}>{expanded ? 'Thu gọn' : 'Xem thêm thông số'}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color={colors.blueDeep} />
        </Pressable>
      </View>
      {result.products.map((p, i) => p.reviewSummary?.skuShield?.status === 'WARNING' &&
        <View key={p.id} style={s.warning}>
          <Text style={s.warningTitle}>Mẫu {'ABC'[i]} · {p.reviewSummary.skuShield.title || 'Lưu ý khi mua'}</Text>
          <Text style={s.help}>{p.reviewSummary.skuShield.message}</Text>
        </View>)}
      <View style={s.panel}>
        <Text style={s.heading}>Chọn mẫu để xem chi tiết</Text>
        {result.products.map((p, i) => <Pressable key={p.id} style={s.option} accessibilityRole="button" onPress={() => open(p.id)}>
          <Text style={[s.key, { backgroundColor: series[i] }]}>{'ABC'[i]}</Text>
          <Text style={[styles.flex, s.optionName]} numberOfLines={2}>{p.name}</Text>
          <Ionicons name="chevron-forward" size={17} color={colors.blueDeep} />
        </Pressable>)}
      </View>
    </>}
    </ScrollView>
    {fashionPair && <View style={[s.dock,{paddingBottom: Math.max(insets.bottom, 12)}]}>
      <Pressable style={s.try} accessibilityRole="button" onPress={() => router.push({
        pathname: '/try-on', params: { ids: picks.items.slice(0, 2).join(','), mode: 'COMPARE_AB' },
      })}>
        <GradientFill horizontal colors={['#114FD2', '#3947E7', '#6E32CA']} />
        <Ionicons name="shirt" color="white" size={19}/>
        <Text style={s.cta}>Thử mẫu A và B trên cùng người mẫu</Text>
        <Ionicons name="arrow-forward" color="white" size={18}/>
      </Pressable>
    </View>}
  </View>;
}

function Verdict({ data, products }: { data: Compare; products: Product[] }) {
  const router = useRouter();
  const pricing = products.map(p => p.variants.some(v => v.stock > 0) ? productPrice(p).amount : 0);
  const min = Math.min(...pricing.filter(v => v > 0));
  const max = Math.max(...pricing);
  const missing = data.products.flatMap((p,i) => p.reviewSummary?.reviewCount ? [] : ['ABC'[i]]);
  const best = pricing.indexOf(min);
  const notes = !hasReviewEvidence(data.products) || data.products.some((p, i) => p.minPrice !== pricing[i]) ? '' : data.aiVerdict;
  const mentionsGap = notes && /tiết kiệm|chênh|rẻ hơn/i.test(notes)
    && notes.replace(/[.,\s]/g, '').includes(String(max - min));
  return <Reveal style={s.panel} enabled distance={7}>
    <GradientFill colors={['#E8EFFF', '#FFFFFF', '#FFFFFF']} />
    <View style={styles.row}>
      <View style={s.magic}><Ionicons name="sparkles" size={17} color="white" /></View>
      <Text style={s.heading}>{notes ? 'Gợi ý từ MIXI AI' : 'Giá và phân loại còn hàng'}</Text>
    </View>
    {max > min && <Text style={s.saving}>Mẫu {'ABC'[best]} có giá thấp nhất{!mentionsGap && ' · Chênh ' + vnd(max - min)}</Text>}
    {!!notes && <ShoppingText value={notes} />}
    {products.map((p,i) => {
      const sizes = [...new Set(p.variants.filter(v => v.stock > 0).map(sizeLabel).filter(Boolean))];
      return <Pressable key={p.id} accessibilityRole="button" style={s.priceRow} onPress={() => router.push({pathname:'/products/[id]', params:{ id: p.id }})}>
        <Text style={[s.key, { backgroundColor: series[i] }]}>{'ABC'[i]}</Text>
        <View style={[styles.flex, {gap: 6}]}>
          <View style={styles.between}>
            <Text numberOfLines={1} style={[styles.flex, s.miniName]}>{p.name}</Text>
            <Text style={s.price}>{pricing[i] ? vnd(pricing[i]) : 'Hết hàng'}</Text>
          </View>
          <View style={s.track}><View style={{height: 6, borderRadius: 4, width: (max ? pricing[i] / max * 100 : 0) + '%' as `${number}%`, backgroundColor: series[i]}} /></View>
          {!!sizes.length && <Text style={s.sizes} numberOfLines={2}>Cỡ còn hàng · {sizes.join(' · ')}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={14} color="#7586A6" />
      </Pressable>;
    })}
    {!!missing.length && <View style={s.emptyNote}>
      <Ionicons name="information-circle-outline" size={18} color="#485E88" />
      <Text style={[s.help, styles.flex]}>{missing.length === products.length ? 'Chưa có đánh giá để so sánh chất lượng.' :
        'Mẫu ' + missing.join(', ') + ' chưa có đánh giá. Chưa đủ dữ liệu để vẽ biểu đồ chung.'}</Text>
    </View>}
  </Reveal>;
}

function Metric({ label, values }: { label: string; values: string[] }) {
  return <View style={s.metric}>
    <Text style={s.caption}>{label}</Text>
    <View style={s.row}>
      {values.map((value, idx) => <Text key={idx} style={[s.value, { color: series[idx] }]}>
        {'ABC'[idx]} · {value}
      </Text>)}
    </View>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#EFF4FC' },
  head: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden', paddingHorizontal: 12, paddingBottom: 10, gap: 8 },
  back: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, color: 'white', letterSpacing: -.4, fontWeight: '800', flex: 1 },
  counter: { paddingVertical: 7, paddingHorizontal: 13, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#15286299', marginRight: 6 },
  countText: { fontSize: 14, color: 'white', fontWeight: '700' },
  scroll: { padding: 11, gap: 12 },
  panel: { backgroundColor: 'white', borderRadius: 19, padding: 14, gap: 13, overflow: 'hidden', boxShadow: '0 3px 10px #153F780C' },
  dock: { backgroundColor: 'white', paddingTop: 10, paddingHorizontal: 13, boxShadow: '0 -3px 14px #18336F0C' },
  try: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 10, paddingVertical: 15, overflow: 'hidden', borderRadius: 15 },
  cta: { color: 'white', fontWeight: '700', fontSize: 14, flexShrink: 1 },
  plus: { width: 35, height: 35, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2EEFF' },
  heading: { fontSize: 15.5, fontWeight: '700', color: colors.navy },
  link: { color: colors.blueDeep, fontWeight: '600', fontSize: 13 },
  row: { flexDirection: 'row', gap: 8 },
  slot: { flex: 1, minWidth: 0 },
  photo: { aspectRatio: 1, backgroundColor: colors.mist, borderRadius: 14, overflow: 'hidden' },
  placeholder: { aspectRatio: 1, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: '#A0BCF8',
    alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#F6F9FF' },
  letter: { position: 'absolute', top: 0, left: 0, color: 'white', paddingHorizontal: 6, paddingVertical: 3,
    borderBottomRightRadius: 6, fontWeight: '700', fontSize: 11 },
  add: { fontSize: 12, color: colors.blueDeep, fontWeight: '600' },
  remove: { position: 'absolute', top: 2, right: 2, borderRadius: 15, backgroundColor: '#14233EC9', width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 11.5, lineHeight: 15, marginTop: 5, minHeight: 30, color: colors.navy },
  price: { fontSize: 13, fontWeight: '700', color: colors.blueDeep, marginTop: 3, fontVariant: ['tabular-nums'] },
  help: { fontSize: 13, lineHeight: 19, color: '#546074' },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 7, borderRadius: 8, backgroundColor: '#F1F5FA' },
  input: { fontSize: 13, color: colors.navy, minHeight: 46, flex: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingBottom: 10 },
  thumb: { width: 64, height: 68, borderRadius: 12, backgroundColor: colors.mist },
  optionName: { fontSize: 13, lineHeight: 18, color: colors.ink },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 },
  magic: { width: 30, height: 30, backgroundColor: '#3557CE', alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  saving: { color: '#086957', backgroundColor: '#DCF7EE', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, fontSize: 13, fontWeight: '700' },
  track: { height: 6, backgroundColor: '#EEF2FA', borderRadius: 4 },
  sizes: { fontSize: 12, color: '#4A6084', lineHeight: 17 },
  miniName: { fontSize: 13, fontWeight: '600', color: colors.navy, paddingRight: 6 },
  emptyNote: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#F2F6FD', padding: 10, borderRadius: 12 },
  metrics: { borderRadius: 8, overflow: 'hidden', backgroundColor: '#F7F9FC' },
  metric: { paddingVertical: 9, paddingHorizontal: 7, gap: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#E1E6EF' },
  caption: { textAlign: 'center', color: '#465168', fontSize: 12 },
  value: { flex: 1, fontSize: 12, fontWeight: '700', textAlign: 'center', lineHeight: 17, fontVariant: ['tabular-nums'] },
  expand: { minHeight: 44, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 },
  warning: { backgroundColor: '#FFFAEF', borderRadius: 10, padding: 12, gap: 5 },
  warningTitle: { fontWeight: '600', color: '#87440E', fontSize: 13.5 },
  key: { fontSize: 12, color: 'white', textAlign: 'center', lineHeight: 25, width: 25, fontWeight: '700', borderRadius: 6 },
});
