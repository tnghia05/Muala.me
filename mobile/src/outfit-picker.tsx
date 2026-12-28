import { Ionicons } from '@expo/vector-icons';
import { useQueries } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, coverPhoto, productPrice, segment, vnd, type Product, type ItemKey } from './api';
import { matchesSize, selectedItems } from './ai-shopping';
import { canChoose, chooseOption, optionAxes, optionSwatch, optionText, resolveVariant, titleFor, type Picks } from './product-options';
import { MotionPress as Pressable } from './motion';
import { SheetModal, SheetPanel } from './motion-sheet';
import { Button, colors, Loading, Notice, styles } from './ui';

export function OutfitPicker({ items, suggestions, close, add, complete }: {
  items: Product[]; suggestions: Record<string, string>; close: () => void;
  add: (key: ItemKey) => Promise<unknown>; complete: (message: string) => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const [picks, setPicks] = useState<Record<string, Picks>>({});
  const [done, setDone] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const queries = useQueries({ queries: items.map(item => ({
    queryKey: ['product', item.id], refetchOnMount: 'always' as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => api<Product>('/catalog/products/' + segment(item.id), { signal }),
  })) });
  const products = queries.flatMap(q => q.data && !done[q.data.id] ? [q.data] : []);
  const selected: Record<string, string> = {};
  for (const product of products) {
    const variant = resolveVariant(product.variants, optionAxes(product.variants), picks[product.id] ?? {});
    if (variant) selected[product.id] = variant.id;
  }
  const chosen = selectedItems(products, selected);
  const ready = chosen.length > 0 && chosen.length + Object.keys(done).length === items.length
    && !queries.some(q => q.isError || q.isFetching);
  const total = chosen.reduce((sum, item) => sum + item.amount, 0);
  async function confirm() {
    if (!ready || busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    const added = { ...done };
    try {
      for (const { product, variant } of chosen) {
        await add({ productId: product.id, variantId: variant.id, quantity: 1 });
        added[product.id] = titleFor(variant);
        setDone({ ...added });
      }
      complete('Đã thêm vào giỏ · ' + Object.values(added).join(' / '));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa thêm được món này. Hãy kiểm tra lại giỏ hàng.');
      for (const [i, item] of items.entries()) if (!added[item.id]) void queries[i].refetch();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return <SheetModal locked={saving} onRequestClose={close}>
    <View style={s.overlay}>
      <Pressable style={StyleSheet.absoluteFill} disabled={saving} accessibilityLabel="Đóng" onPress={close} />
      <SheetPanel style={[s.sheet, { paddingBottom: Math.max(bottom, 14) }]}>
        <View style={styles.between}>
          <Text style={s.title}>Chọn phân loại</Text>
          <Pressable hitSlop={12} disabled={saving} accessibilityLabel="Đóng" onPress={close}><Ionicons name="close" size={23} color={colors.navy} /></Pressable>
        </View>
        <Text style={s.note}>Dấu ✦ gợi ý cỡ theo số đo. Bạn chọn màu và cỡ của từng món trước khi thêm vào giỏ.</Text>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
          {queries.map((q, i) => {
            if (done[items[i].id]) return <Text key={items[i].id} style={s.done}>Đã thêm · {done[items[i].id]}</Text>;
            if (q.isError) return <Notice key={items[i].id} error={q.error} retry={() => void q.refetch()} />;
            if (!q.data) return <Loading key={items[i].id} />;
            const p = q.data;
            const values = picks[p.id] ?? {};
            const axes = optionAxes(p.variants);
            const selected = chosen.find(v => v.product.id === p.id);
            return <View key={p.id} style={s.group}>
              <View style={styles.row}>
                <Image style={s.photo} source={selected?.variant.imageUrl || coverPhoto(p)} contentFit="cover" />
                <View style={styles.flex}>
                  <Text style={s.name}>{p.name}</Text>
                  <Text style={s.price}>{selected ? vnd(selected.amount) + '  ·  Còn ' + selected.variant.stock :
                    p.variants.some(v => v.stock > 0) ? 'Chưa chọn đủ phân loại' : 'Đã hết hàng'}</Text>
                </View>
              </View>
              {axes.map(axis => <View key={axis.key} style={{ gap: 7 }}>
                <Text style={s.label}>{axis.title}</Text>
                <View style={styles.wrap}>{axis.values.map(value => {
                  const label = optionText(axis, value, p.variants);
                  const chosenValue = values[axis.key] === value;
                  const disabled = !canChoose(p.variants, axes, values, axis.key, value);
                  const swatch = axis.title === 'Màu sắc' && optionSwatch(label);
                  const suggested = !disabled && p.variants.some(v => v.attributes?.[axis.key] === value &&
                    /^(size|kích cỡ)$/i.test(axis.key) && matchesSize(v, suggestions[p.id] ?? ''));
                  return <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: chosenValue, disabled }}
                    disabled={disabled || saving} style={[s.option, chosenValue && s.selected, disabled && s.disabled]}
                    onPress={() => setPicks(prev => ({ ...prev, [p.id]: chooseOption(p.variants, axes, prev[p.id] ?? {}, axis.key, value) }))}>
                    {!!swatch && <View style={[s.dot, { backgroundColor: swatch }]} />}
                    {suggested && <Ionicons name="sparkles" size={13} color="#2556CE" />}
                    <Text style={[s.text, chosenValue && s.chosen]}>{label}</Text>
                    {chosenValue && <Ionicons name="checkmark-circle" size={15} color={colors.blueDeep} />}
                  </Pressable>;
                })}</View>
              </View>)}
            </View>;
          })}
        </ScrollView>
        {!!error && <Text style={{color: colors.red}}>{error}</Text>}
        <Button title={ready ? 'Thêm vào giỏ · ' + vnd(total) : 'Chọn đủ phân loại để tiếp tục'}
          icon="bag-add-outline" busy={saving} disabled={!ready || saving} onPress={() => void confirm()} />
      </SheetPanel>
    </View>
  </SheetModal>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#08193299', justifyContent: 'flex-end' },
  sheet: { backgroundColor: 'white', padding: 18, gap: 14, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '91%' },
  title: { fontSize: 19, fontWeight: '800', color: colors.navy },
  note: { padding: 12, color: '#1B499F', backgroundColor: '#EDF4FF', fontSize: 13, lineHeight: 19, borderRadius: 12 },
  group: { gap: 14, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#DDE6FA' },
  photo: { width: 74, height: 82, borderRadius: 12, backgroundColor: colors.mist },
  name: { color: colors.navy, fontWeight: '600', fontSize: 14, lineHeight: 20 },
  price: { color: colors.blueDeep, marginTop: 4, fontWeight: '700', fontSize: 13 },
  done: { color: '#06775B', fontWeight: '700' },
  label: { fontWeight: '700', color: colors.navy, fontSize: 14 },
  option: { minHeight: 42, paddingHorizontal: 11, paddingVertical: 6, gap: 6, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#DFE7F7', borderRadius: 12, maxWidth: '100%' },
  selected: { backgroundColor: '#EBF2FF', borderColor: colors.blueDeep },
  disabled: { opacity: .35 },
  dot: { width: 15, height: 15, borderRadius: 8, borderWidth: 1, borderColor: '#CEDEF4' },
  text: { fontSize: 13, color: colors.navy, flexShrink: 1 }, chosen: { color: colors.blueDeep, fontWeight: '700' },
});
