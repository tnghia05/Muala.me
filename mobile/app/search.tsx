import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable } from '../src/motion';
import { Skeleton } from '../src/skeleton';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, FlatList, Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, segment, coverPhoto, productPrice, vnd, type Product } from '../src/api';
import { catalogFilters, defaultShortcuts, type CategoryShortcut } from '../src/catalog-navigation';
import { searchCatalog, type SimilarProduct } from '../src/discovery';
import { searchCatalogByImage } from '../src/visual-search';
import { ImageSearchSheet } from '../src/image-search-sheet';
import { useBuyer, useLocalList } from '../src/session';
import { browseResults, filterCount, matchName, orders, shopChoices, type BrowseFilter, type BrowseOrder } from '../src/browse';
import { BrowseFilters } from '../src/browse-filters';
import { CompareBar, useAllProducts, useBrowseActions } from '../src/browse-tools';
import { ShopAvatar } from '../src/shop-display';
import { badgeLabels } from '../src/shop-catalog';
import type { Shop } from '../src/offers';
import { type Icon, Button, colors, Empty, Notice, ProductCard, styles } from '../src/ui';

const hotKeywords = [
  'Áo khoác gió', 'Son bóng Maybelline', 'Áo giữ nhiệt', 'Kem chống nắng',
  'Áo polo nam', 'Serum dưỡng ẩm', 'Váy công sở', 'Quần jeans nam',
];

export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { q, mode, department, filter, order: initialOrder, deals } = useLocalSearchParams<{
    q?: string; mode?: string; department?: string; filter?: string; order?: string; deals?: string;
  }>();
  const { accountId } = useBuyer();
  const history = useLocalList('search-history', accountId, 8);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const visualAbort = useRef<AbortController | null>(null);
  const [imagePicker, setImagePicker] = useState(false);

  const [draft, setDraft] = useState(q ?? '');
  const [submitted, setSubmitted] = useState(q ?? '');
  const [searchPhoto, setSearchPhoto] = useState<ImagePickerAsset | null>(null);
  const [sampleId, setSampleId] = useState<string>();

  const categoryTree = useQuery({
    queryKey: ['catalog-categories'],
    queryFn: ({ signal }) => api<CategoryShortcut[]>('/catalog/categories', { signal }),
    staleTime: 5 * 60_000,
  });
  const shortcuts = categoryTree.data?.length ? categoryTree.data : defaultShortcuts;

  const [browse, setBrowse] = useState(mode === 'browse' || mode === 'saved');
  const [value, setValue] = useState<BrowseFilter>({ department, saved: mode === 'saved', deals: deals === '1' });
  const [sheet, setSheet] = useState<number | undefined>(filter === '1' ? 0 : filter === 'category' ? 2 : filter === 'shops' ? 3 : undefined);
  const [order, setOrder] = useState<BrowseOrder>(initialOrder === 'rating' ? 'rating' : 'available');
  const results = useRef<FlatList<SimilarProduct>>(null);
  const actions = useBrowseActions('/search?q=' + segment(submitted));
  const hasQuery = Boolean(browse || submitted.trim() || searchPhoto);
  const editing = draft !== submitted && !!draft.trim();
  const keyword = useDeferredValue(draft.trim());
  const all = useAllProducts(imagePicker || (!searchPhoto && (!submitted || editing)));
  const filters = catalogFilters(submitted);
  const catalog = useQuery({
    queryKey: ['search-catalog', filters],
    enabled: !!submitted && !searchPhoto,
    queryFn: ({ signal }) => searchCatalog(filters, signal),
  });
  const suggestions = useMemo(() => {
    if (!editing || !keyword) return { shops: [], products: [] };
    const products = all.data ?? [];
    const byName = products.filter((p) => matchName(p.name, keyword) || matchName(p.shopName, keyword));
    const matches = shopChoices(byName.map((product) => ({ product })));
    return {
      shops: matches.length === 1 ? matches : matches.filter((s) => matchName(s.name, keyword)).slice(0, 3),
      products: byName.slice(0, 6),
    };
  }, [all.data, keyword, editing]);

  const visual = useMutation({
    mutationFn: ({ photo, signal }: { photo: ImagePickerAsset; signal: AbortSignal }) =>
      searchCatalogByImage(photo, undefined, signal),
  });

  function runVisual(photo: ImagePickerAsset) {
    visualAbort.current?.abort();
    const ctrl = new AbortController();
    visualAbort.current = ctrl;
    setDraft(''); setSubmitted(''); setBrowse(false);
    apply({}, 'relevant');
    setSearchPhoto(photo);
    visual.mutate({ photo, signal: ctrl.signal });
  }

  function openImagePicker() {
    Keyboard.dismiss();
    setImagePicker(true);
  }

  useEffect(() => {
    if (mode === 'visual') {
      openImagePicker();
    }
    const timer = !mode && !q ? setTimeout(() => inputRef.current?.focus(), 120) : undefined;
    return () => { clearTimeout(timer); visualAbort.current?.abort(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  function submitKeyword(word = draft) {
    const clean = word.trim();
    setBrowse(!clean);
    apply({}, 'available');
    Keyboard.dismiss();
    visualAbort.current?.abort();
    setSearchPhoto(null);
    setSampleId(undefined);
    visual.reset();
    setDraft(clean);
    setSubmitted(clean);
    if (clean && history.ready) history.update(clean, false);
  }

  const rawItems: SimilarProduct[] = useMemo(() => {
    if (searchPhoto) return visual.data ?? [];
    const products = submitted ? catalog.data : all.data;
    return (products ?? []).map((product) => ({ product }));
  }, [catalog.data, all.data, submitted, searchPhoto, visual.data]);
  const sortedItems = useMemo(() => browseResults(rawItems, value, order, shortcuts, actions.saved.items),
    [rawItems, value, order, shortcuts, actions.saved.items]);
  const shops = useMemo(() => shopChoices(rawItems), [rawItems]);
  const featured = shops.find((s) => s.id === value.shop) ??
    (submitted ? shops.find((s) => matchName(s.name, submitted)) ?? (shops.length === 1 ? shops[0] : undefined) : undefined);
  const spotlight = useQuery({
    queryKey: ['shop', featured?.id], enabled: !!featured,
    queryFn: ({ signal }) => api<Shop>('/catalog/shops/' + segment(featured!.id), { signal }),
  });
  const shop = spotlight.data;
  const state = searchPhoto ? visual : submitted ? catalog : all;
  const activeCount = filterCount(value);
  const photo = !!searchPhoto;

  function resetQuery() {
    visualAbort.current?.abort();
    setSearchPhoto(null);
    setSampleId(undefined);
    visual.reset();
    setDraft('');
    setSubmitted('');
    setBrowse(false);
    setValue({});
    setOrder('available');
  }
  function apply(next: BrowseFilter, nextOrder = order) {
    Keyboard.dismiss();
    setValue(next);
    setOrder(nextOrder);
    setSheet(undefined);
    results.current?.scrollToOffset({ offset: 0, animated: false });
  }
  function quick(label: string, active: boolean, onPress: () => void, icon?: Icon) {
    return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }}
      style={[s.filterPill, active && s.filterPillActive]} onPress={onPress}>
      {icon && <Ionicons name={icon} size={14} color={active ? colors.blueDeep : '#555D69'} />}
      <Text style={[s.filterText, active && s.filterTextActive]}>{label}</Text>
    </Pressable>;
  }
  return (<View style={s.page}>
    <StatusBar style="dark" />
    <View style={[s.topBar, { paddingTop: Math.max(insets.top, 8) + 6 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => {
        if (editing) { Keyboard.dismiss(); setDraft(submitted); }
        else if (router.canGoBack()) router.back();
        else router.replace('/');
      }} hitSlop={8}><Ionicons name="arrow-back" size={23} color={colors.blueDeep} /></Pressable>
      <View style={s.inputBox}>
        <Pressable onPress={openImagePicker} hitSlop={6} accessibilityRole="button" accessibilityLabel="Tìm bằng ảnh">
          <Ionicons name="camera-outline" size={20} color={colors.blueDeep} />
        </Pressable>
        <TextInput ref={inputRef} value={draft} onChangeText={(text) => text ? setDraft(text) : resetQuery()} onSubmitEditing={() => submitKeyword()}
          accessibilityLabel="Tìm sản phẩm hoặc gian hàng" placeholder={photo ? 'Tìm bằng ảnh' : 'Tìm sản phẩm hoặc shop'}
          placeholderTextColor={colors.muted} returnKeyType="search" autoCorrect={false} style={s.input} />
        {(!!draft || hasQuery) && <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm"
          onPress={() => { resetQuery(); inputRef.current?.focus(); }} hitSlop={5}>
          <Ionicons name="close-circle" size={17} color={colors.muted} />
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="Tìm kiếm" onPress={() => submitKeyword()} style={s.searchBtn}>
          <Ionicons name="search" size={17} color="white" />
        </Pressable>
      </View>
      {hasQuery && !editing && <Pressable accessibilityRole="button" accessibilityLabel="Sắp xếp"
        onPress={() => setSheet(0)} hitSlop={7}>
        <Ionicons name="swap-vertical" size={23} color={colors.blueDeep} />
      </Pressable>}
    </View>
    {editing ? <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: 'white' }}>
      <Pressable style={s.suggestion} onPress={() => submitKeyword()}>
        <Ionicons name="search-outline" size={19} color={colors.blueDeep} />
        <Text style={[s.sectionTitle, styles.flex]} numberOfLines={1}>Tìm “{draft.trim()}”</Text>
        <Ionicons name="arrow-forward" size={17} color={colors.blueDeep} />
      </Pressable>
      {suggestions.shops.map((entry) => <Pressable key={entry.id} style={s.suggestion} accessibilityRole="button"
        onPress={() => router.push({ pathname: '/shops/[id]', params: { id: entry.id } })}>
        <Ionicons name="storefront-outline" size={18} color={colors.blueDeep} />
        <Text style={[styles.text, styles.flex]}>{entry.name}</Text><Text style={styles.muted}>Xem shop</Text>
      </Pressable>)}
      {suggestions.products.map((p) => <Pressable key={p.id} style={s.suggestion} accessibilityRole="button"
        onPress={() => router.push({ pathname: '/products/[id]', params: { id: p.id } })}>
        <Image source={coverPhoto(p)} style={s.thumb} contentFit="cover" />
        <Text style={[styles.text, styles.flex]} numberOfLines={2}>{p.name}</Text>
        <Ionicons name="arrow-up-outline" size={15} color={colors.muted} style={{ transform: [{ rotate: '45deg' }] }} />
      </Pressable>)}
    </ScrollView> : !hasQuery ? (
        <ScrollView contentContainerStyle={s.preBody} keyboardShouldPersistTaps="handled">
          <View style={s.sectionCard}>
            <Pressable accessibilityRole="button" onPress={() => submitKeyword('')} style={styles.between}>
              <Text style={s.sectionTitle}>Danh mục</Text><Text style={s.link}>Xem tất cả ›</Text>
            </Pressable>
            <View style={s.chipWrap}>
              {shortcuts.map((d) => <Pressable key={d.slug} style={s.histChip} onPress={() => {
                submitKeyword(''); setValue({ department: d.slug });
              }}>
                <Ionicons name={d.aiCategory === 'FASHION' ? 'shirt-outline' : 'flower-outline'} size={15} color={colors.blueDeep} />
                <Text style={s.histChipText}>{d.name}</Text>
              </Pressable>)}
            </View>
          </View>

          {history.items.length > 0 && (
            <View style={s.sectionCard}>
              <View style={styles.between}>
                <Text style={s.sectionTitle}>Lịch sử tìm kiếm</Text>
                <Pressable onPress={() => Alert.alert('Xóa lịch sử tìm kiếm?', 'Các từ khóa trên thiết bị này sẽ bị xóa.', [
                  { text: 'Giữ lại', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: history.clear },
                ])}>
                  <Text style={styles.muted}>Xóa</Text>
                </Pressable>
              </View>
              <View style={s.chipWrap}>
                {history.items.map((item) => (
                  <Pressable key={item} onPress={() => submitKeyword(item)} style={s.histChip}>
                    <Text style={s.histChipText}>{item}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          <View style={s.sectionCard}>
            <Text style={s.sectionTitle}>Từ khóa gợi ý</Text>
            <View style={s.chipWrap}>
              {hotKeywords.map((kw) => (
                <Pressable key={kw} onPress={() => submitKeyword(kw)} style={s.histChip}>
                  <Ionicons name="flame-outline" size={13} color={colors.blueDeep} />
                  <Text style={s.histChipText}>{kw}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Pressable onPress={openImagePicker} style={({ pressed }) => [s.visualBanner, pressed && styles.pressed]}>
            <View style={s.visualIcon}><Ionicons name="camera" size={20} color={colors.paper} /></View>
            <View style={styles.flex}>
              <Text style={s.visualTitle}>Tìm sản phẩm tương tự bằng ảnh AI</Text>
              <Text style={styles.muted}>Tải ảnh mẫu thời trang hoặc mỹ phẩm để tìm ngay trên MIXI</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.blueDeep} />
          </Pressable>

          <View style={s.sectionCard}>
            <Text style={s.sectionTitle}>Gợi ý nổi bật cho bạn</Text>
            <View style={s.suggestGrid}>
              {(all.data ?? []).slice(0, 4).map((p: Product) => {
                const img = coverPhoto(p);
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => router.push({ pathname: '/products/[id]', params: { id: p.id } })}
                    style={s.suggestTile}
                  >
                    <View style={s.suggestImgBox}>
                      {img ? <Image source={img} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                        : <Ionicons name="image-outline" size={24} color={colors.muted} />}
                    </View>
                    <Text numberOfLines={1} style={s.suggestName}>{p.name}</Text>
                    <Text style={s.suggestPrice}>{vnd(productPrice(p).amount)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.flex}>
          <View style={s.filterBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow} keyboardShouldPersistTaps="handled">
              {quick('Còn hàng', !!value.stock, () => apply({ ...value, stock: !value.stock }), 'cube-outline')}
              {quick('Gian hàng', !!value.shop, () => setSheet(3), 'storefront-outline')}
              {quick('Đã lưu', !!value.saved, () => apply({ ...value, saved: !value.saved }), 'heart-outline')}
              {quick('Giá', order === 'asc' || order === 'desc', () => apply(value, order === 'asc' ? 'desc' : 'asc'),
                order === 'asc' ? 'arrow-up' : order === 'desc' ? 'arrow-down' : 'swap-vertical')}
              {quick('Đang giảm', !!value.deals, () => apply({ ...value, deals: !value.deals }))}
              {quick('Danh mục', !!value.department, () => setSheet(2), 'grid-outline')}
              {quick('Đánh giá cao', order === 'rating', () => apply(value, order === 'rating' ? photo ? 'relevant' : 'available' : 'rating'), 'star-outline')}
            </ScrollView>
            <Pressable style={s.filterOpen} onPress={() => setSheet(0)} accessibilityRole="button" accessibilityLabel="Bộ lọc">
              <Ionicons name="options-outline" size={18} color={colors.blueDeep} />
              <Text style={s.link}>Lọc{activeCount ? ' ' + activeCount : ''}</Text>
            </Pressable>
          </View>
          <FlatList ref={results} data={sortedItems} keyExtractor={({ product }) => product.id} numColumns={2}
            columnWrapperStyle={s.gridCol} contentContainerStyle={[s.resultsBody, { paddingBottom: insets.bottom + 14 }]}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={6} windowSize={7}
            ListHeaderComponent={<View style={{ gap: 8, marginBottom: 8 }}>
              {searchPhoto && <View style={s.photoQueryBar}>
                <Image source={searchPhoto.uri} style={s.photoThumb} contentFit="cover" />
                <View style={styles.flex}><Text style={s.sectionTitle}>Tìm bằng ảnh AI</Text>
                  {visual.isPending ? <Text style={styles.muted}>Đang tìm mẫu tương tự…</Text> :
                    sampleId ? <Pressable accessibilityRole="link" hitSlop={7} onPress={() =>
                      router.push({pathname: '/products/[id]', params: { id: sampleId }})}>
                      <Text style={s.link}>Xem sản phẩm gốc →</Text>
                    </Pressable> : <Text style={styles.muted}>{visual.isError ? 'Chưa tìm được kết quả' : 'Gợi ý theo hình ảnh'}</Text>}
                </View>
                <Button title="Bỏ ảnh" tone="quiet" onPress={resetQuery} />
              </View>}
              {!!shop && <Pressable style={s.spotlightCard} accessibilityRole="button" onPress={() =>
                router.push({ pathname: '/shops/[id]', params: { id: shop.shopSlug || shop.shopId } })}>
                <ShopAvatar shop={shop} size={44} />
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={s.spotlightName}>{shop.shopName}</Text>
                  <View style={s.shopStats}>
                    {!!badgeLabels[shop.badge ?? 'NONE'] && <Text style={s.badge}>{badgeLabels[shop.badge ?? 'NONE']}</Text>}
                    {!!shop.shopStats?.totalReviews && shop.shopStats.avgTrustRating > 0 && <Text style={s.stat}>★ {shop.shopStats.avgTrustRating.toFixed(1)}</Text>}
                    <Text style={s.stat}>{shop.products.length} sản phẩm</Text>
                  </View>
                </View>
                <Text style={s.link}>Xem Shop</Text>
                <Ionicons name="chevron-forward" size={14} color={colors.blueDeep} />
              </Pressable>}
              {!state.isPending && !state.error && <View style={s.resultsHead}>
                <Text style={s.total}>{sortedItems.length} sản phẩm</Text>
                <Text style={s.stat} numberOfLines={1}>{orders[order]}</Text>
                {!!(activeCount || order !== (photo ? 'relevant' : 'available')) && <Pressable accessibilityRole="button"
                  hitSlop={6} onPress={() => apply({}, photo ? 'relevant' : 'available')}><Text style={s.link}>Xóa bộ lọc</Text></Pressable>}
              </View>}
              <Notice error={state.error} retry={() => searchPhoto ? runVisual(searchPhoto) : void (submitted ? catalog : all).refetch()} />
            </View>}
            renderItem={({ item }) => <ProductCard product={item.product} actions={actions} dense
              matchLabel={typeof item.similarityPercent === 'number' ? Math.round(item.similarityPercent) + '% khớp' : undefined} />}
            ListEmptyComponent={state.isPending ? <Skeleton kind="grid" /> : state.error ? undefined :
              <Empty icon="search-outline" title="Không có sản phẩm phù hợp"
                detail={activeCount ? 'Bỏ bớt điều kiện để xem thêm kết quả.' : 'Thử tên sản phẩm khác hoặc tìm bằng ảnh.'}
                action={<Button title={activeCount ? 'Bỏ tất cả bộ lọc' : 'Tìm từ khóa khác'} tone="quiet"
                  onPress={() => activeCount ? apply({}, photo ? 'relevant' : 'available') : resetQuery()} />} />}
          />
          <CompareBar selection={actions.compare} bottom={insets.bottom} />
          {sheet != null && <BrowseFilters value={value} order={order} items={rawItems} departments={shortcuts} initial={sheet}
            saved={actions.saved.items} photo={photo} onClose={() => setSheet(undefined)} onApply={apply} />}
        </View>
      )}
      {imagePicker && <ImageSearchSheet samples={all.data ?? []} close={() => setImagePicker(false)}
        onSearch={(image, id) => { setSampleId(id); setImagePicker(false); runVisual(image); }} />}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: colors.paper,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  inputBox: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.blueDeep,
    backgroundColor: colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 10,
    paddingRight: 4,
    gap: 8,
  },
  input: { flex: 1, color: colors.navy, fontSize: 14, paddingVertical: 0 },
  searchBtn: {
    backgroundColor: colors.blueDeep,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preBody: { padding: 12, gap: 10, paddingBottom: 24 },
  sectionCard: { backgroundColor: colors.paper, borderRadius: 12, padding: 12, gap: 10 },
  sectionTitle: { color: colors.navy, fontSize: 14.5, fontWeight: '700' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  histChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.canvas,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  histChipText: { color: colors.ink, fontSize: 12.5, fontWeight: '500' },
  visualBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.mist,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 12,
  },
  visualIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.blueDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualTitle: { color: colors.navy, fontSize: 13.5, fontWeight: '700' },
  suggestGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggestTile: { width: '48.5%', backgroundColor: colors.canvas, borderRadius: 10, padding: 8, gap: 4 },
  suggestImgBox: { width: '100%', aspectRatio: 1, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  suggestName: { color: colors.ink, fontSize: 12.5, fontWeight: '600' },
  suggestPrice: { color: colors.blueDeep, fontSize: 13, fontWeight: '800' },
  filterBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.paper, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  filterRow: { paddingHorizontal: 8, paddingVertical: 7, gap: 6 },
  filterPill: { paddingHorizontal: 9, minHeight: 34, borderRadius: 6, backgroundColor: colors.canvas, flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: 'transparent' },
  filterPillActive: { backgroundColor: colors.mist, borderColor: colors.blueDeep },
  filterText: { color: colors.ink, fontSize: 12.5 },
  filterTextActive: { color: colors.blueDeep, fontWeight: '600' },
  filterOpen: { borderLeftWidth: 1, borderColor: colors.line, minWidth: 50, alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  resultsBody: { padding: 6 },
  gridCol: { gap: 6, marginBottom: 6 },
  photoQueryBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.paper, padding: 10, borderRadius: 10 },
  photoThumb: { width: 48, height: 48, borderRadius: 8 },
  suggestion: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 14, minHeight: 50, paddingVertical: 8, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  thumb: { width: 42, height: 42, backgroundColor: colors.mist, borderRadius: 6 },
  spotlightCard: { backgroundColor: colors.paper, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 12, gap: 5, alignItems: 'center', flexDirection: 'row' },
  spotlightName: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  badge: { color: colors.blueDeep, fontSize: 10, fontWeight: '600', backgroundColor: colors.mist, borderRadius: 3, paddingVertical: 2, paddingHorizontal: 4 },
  shopStats: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' },
  link: { color: colors.blueDeep, fontSize: 12, fontWeight: '500' },
  stat: { fontSize: 11.5, color: '#5B6471', flexShrink: 1 },
  resultsHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 5, minHeight: 24 },
  total: { color: colors.ink, fontSize: 13, fontWeight: '600', flex: 1 },
});
