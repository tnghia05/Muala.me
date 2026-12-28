import { MotionPress as Pressable } from './motion';
import { SheetModal, SheetPanel } from './motion-sheet';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { browseResults, departmentMatch, matchName, orders, shopChoices, type BrowseFilter, type BrowseOrder } from './browse';
import type { CategoryShortcut } from './catalog-navigation';
import type { SimilarProduct } from './discovery';
import { Button, colors, IconButton, styles } from './ui';

const ranges = [['Dưới 100k', undefined, 99999], ['100–300k', 100000, 300000], ['Trên 300k', 300001, undefined]] as const;
const menus = ['Sắp xếp', 'Khoảng giá', 'Danh mục', 'Gian hàng', 'Đánh giá', 'Tùy chọn'];
const toggles = [['stock', 'Còn hàng'], ['deals', 'Đang giảm giá'], ['saved', 'Đã lưu']] as const;

export function BrowseFilters({ value, order, items, departments, saved, onApply, onClose, photo, initial = 0 }: {
  value: BrowseFilter; order: BrowseOrder; items: SimilarProduct[]; departments: CategoryShortcut[]; saved: string[];
  onApply: (next: BrowseFilter, sort: BrowseOrder) => void; onClose: () => void; photo: boolean; initial?: number;
}) {
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState(initial);
  const [draft, edit] = useState(value);
  const [sort, setSort] = useState(order);
  const [query, setQuery] = useState('');
  const shops = useMemo(() => shopChoices(items), [items]);
  const invalid = draft.min != null && draft.max != null && draft.min > draft.max;
  const count = useMemo(() => browseResults(items, draft, 'relevant', departments, saved).length,
    [items, draft, departments, saved]);
  const current = departments.find((d) => d.slug === draft.department);
  const subs = useMemo(() => [...new Set(items.flatMap(({ product }) =>
    current && departmentMatch(product, current) && product.subCategory ? [product.subCategory] : []))].sort((a, b) => a.localeCompare(b, 'vi')),
    [items, current]);
  const filled = [sort !== (photo ? 'relevant' : 'available'), draft.min != null || draft.max != null, draft.department, draft.shop,
    draft.stars, draft.stock || draft.deals || draft.saved];
  function pill(label: string, active: boolean, onPress: () => void) {
    return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: active }}
      style={[s.pill, active && s.active]} onPress={onPress}>
      <Text style={[s.text, active && s.bold]}>{label}</Text>
      {active && <Ionicons name="checkmark" size={14} color={colors.blueDeep} />}
    </Pressable>;
  }
  return <SheetModal visible transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable accessibilityLabel="Đóng tùy chọn" style={styles.flex} onPress={onClose} />
      <SheetPanel style={[s.modal, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={s.header}>
          <View style={{ width: 42 }} />
          <Text style={s.heading}>Tùy chọn tìm kiếm</Text>
          <IconButton label="Đóng bộ lọc" icon="close-outline" onPress={onClose} />
        </View>
        <View style={s.split}>
          <ScrollView style={s.menu} keyboardShouldPersistTaps="handled">
            {menus.map((label, i) => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: menu === i }}
              onPress={() => setMenu(i)} style={[s.item, menu === i && s.here]}>
              <Text style={[s.text, menu === i && s.bold]}>{label}</Text>
              {!!filled[i] && <View style={s.dot} />}
            </Pressable>)}
          </ScrollView>
          <ScrollView key={menu} style={styles.flex} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
            <Text style={s.title}>{menus[menu]}</Text>
            {menu === 0 && (Object.keys(orders) as BrowseOrder[]).filter((key) => photo ? key !== 'newest' : key !== 'relevant')
              .map((key) => pill(orders[key], key === sort, () => setSort(key)))}
            {menu === 1 && <>
              <Text style={styles.muted}>Giá bán (₫)</Text>
              <View style={s.prices}>
                {(['min', 'max'] as const).map((key) => <TextInput key={key} keyboardType="number-pad"
                  accessibilityLabel={key === 'min' ? 'Giá tối thiểu' : 'Giá tối đa'} placeholder={key === 'min' ? 'Tối thiểu' : 'Tối đa'}
                  style={[s.input, styles.flex]} value={draft[key]?.toLocaleString('vi-VN') ?? ''}
                  onChangeText={(value) => {
                    const digits = value.replace(/\D/g, '').slice(0, 10);
                    edit({ ...draft, [key]: digits ? Number(digits) : undefined });
                  }} />)}
              </View>
              {ranges.map(([label, min, max]) => {
                const selected = draft.min === min && draft.max === max;
                return pill(label, selected, () => edit({ ...draft, min: selected ? undefined : min, max: selected ? undefined : max }));
              })}
            </>}
            {menu === 2 && <>
              {pill('Tất cả danh mục', !current, () => edit({ ...draft, department: undefined, sub: undefined }))}
              {departments.map((d) => pill(d.name, current === d, () => edit({ ...draft, department: d.slug, sub: undefined })))}
              {!!subs.length && <Text style={s.title}>Loại sản phẩm</Text>}
              {subs.map((sub) => pill(sub, draft.sub === sub, () => edit({ ...draft, sub: draft.sub === sub ? undefined : sub })))}
            </>}
            {menu === 3 && <>
              <TextInput value={query} onChangeText={setQuery} placeholder="Tìm tên Shop" style={s.input} autoCorrect={false} />
              {pill('Tất cả gian hàng', !draft.shop, () => edit({ ...draft, shop: undefined }))}
              {shops.filter((shop) => !query.trim() || matchName(shop.name, query)).map((shop) =>
                pill(shop.name + ' (' + shop.count + ')', draft.shop === shop.id, () => edit({ ...draft, shop: shop.id })))}
            </>}
            {menu === 4 && <>
              {pill('Tất cả mức sao', !draft.stars, () => edit({ ...draft, stars: undefined }))}
              {[4.5, 4, 3, 2, 1].map((stars) => pill('Từ ' + stars + ' ★', draft.stars === stars, () => edit({ ...draft, stars })))}
            </>}
            {menu === 5 && toggles.map(([key, label]) => pill(label, !!draft[key], () => edit({ ...draft, [key]: !draft[key] })))}
          </ScrollView>
        </View>
        {invalid && <Text style={s.error}>Giá tối thiểu phải nhỏ hơn hoặc bằng giá tối đa.</Text>}
        <View style={s.buttons}>
          <View style={{ flex: 1 }}><Button tone="quiet" title="Thiết lập lại" onPress={() => {
            edit({}); setQuery(''); setSort(photo ? 'relevant' : 'available');
          }} /></View>
          <View style={{ flex: 1.45 }}><Button title={'Xem ' + count + ' sản phẩm'} disabled={invalid}
            onPress={() => onApply(draft, sort)} /></View>
        </View>
      </SheetPanel>
    </KeyboardAvoidingView>
  </SheetModal>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#06163266' },
  modal: { height: '84%', borderTopLeftRadius: 19, borderTopRightRadius: 19, backgroundColor: colors.paper, overflow: 'hidden' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 57, paddingHorizontal: 9, borderBottomWidth: 1, borderColor: colors.line },
  heading: { fontSize: 16, color: colors.ink, fontWeight: '700' },
  split: { flex: 1, flexDirection: 'row' },
  menu: { width: '31%', flexGrow: 0, backgroundColor: '#F5F7FA' },
  item: { paddingVertical: 17, paddingHorizontal: 8, borderLeftWidth: 3, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', gap: 4 },
  here: { backgroundColor: colors.paper, borderColor: colors.blueDeep },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.blue },
  body: { gap: 9, paddingHorizontal: 13, paddingVertical: 14 },
  title: { fontWeight: '600', color: colors.ink, fontSize: 14.5, marginVertical: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, justifyContent: 'space-between', minHeight: 40,
    backgroundColor: colors.canvas, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: 'transparent', borderRadius: 7 },
  active: { backgroundColor: colors.mist, borderColor: colors.blue },
  text: { fontSize: 13, color: '#404B5C', flexShrink: 1 },
  bold: { fontWeight: '600', color: colors.blueDeep },
  input: { paddingHorizontal: 9, paddingVertical: 8, fontSize: 13, minHeight: 42, borderRadius: 7, borderWidth: 1, borderColor: '#CAD2E1', color: colors.navy },
  prices: { flexDirection: 'row', gap: 7 },
  error: { padding: 10, color: colors.red, fontSize: 12 },
  buttons: { padding: 10, borderTopWidth: 1, borderColor: colors.line, flexDirection: 'row', gap: 9 },
});
