import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { MotionPress as Pressable } from './motion';
import { Ionicons } from '@expo/vector-icons';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { api, coverPhoto, segment, type Product } from './api';
import { comparisonProblem } from './browse';
import { catalogFilters } from './catalog-navigation';
import { searchCatalog } from './discovery';
import { useBuyerAction, useLocalList } from './session';
import { colors, confirmHaptic, styles } from './ui';

export function useAllProducts(enabled = true) {
  const filters = catalogFilters('');
  return useQuery({
    queryKey: ['catalog', filters], enabled,
    queryFn: ({ signal }) => searchCatalog(filters, signal),
    staleTime: 60_000,
  });
}

// Cards keep the same callback identity while reads always use the latest account and selections.
function useCardAction(action: (product: Product) => void) {
  const current = useRef(action);
  useLayoutEffect(() => { current.current = action; }, [action]);
  return useCallback((product: Product) => current.current(product), []);
}

export function useComparison(initialIds?: string[]) {
  const { accountId } = useBuyerAction();
  const saved = useLocalList('compare', accountId, 3);
  // A comparison started in chat must not overwrite the buyer's saved selection.
  const [temporary, setTemporary] = useState(() => initialIds?.length ? [...new Set(initialIds)].slice(0, 3) : null);
  const list = temporary ? {
    ...saved, items: temporary, ready: true, clear: () => setTemporary([]),
    update: (id: string) => setTemporary(items => !items || items.includes(id)
      ? items?.filter(x => x !== id) ?? [] : [...items, id].slice(0, 3)),
  } : saved;
  const selections = useQueries({
    queries: list.items.map((id) => ({
      queryKey: ['product', id],
      queryFn: ({ signal }: { signal: AbortSignal }) => api<Product>('/catalog/products/' + segment(id), { signal }),
      staleTime: 60_000,
    })),
  });
  const selected = selections.map((q) => q.data);
  function toggle(item: Product) {
    if (!list.ready) return;
    const problem = comparisonProblem(selected, item);
    if (problem) return Alert.alert('Bàn cân AI', problem);
    list.update(item.id, true, true);
    confirmHaptic();
  }
  const toggleItem = useCardAction(toggle);
  return { ...list, selected, toggle: toggleItem, selections };
}
export function useBrowseActions(returnTo: string) {
  const buyer = useBuyerAction();
  const saved = useLocalList('favorites', buyer.accountId);
  const compare = useComparison();
  function toggleSave(p: Product) {
    if (!buyer.requireToken(returnTo) || !saved.ready) return;
    saved.update(p.id);
    confirmHaptic();
  }
  const toggleItem = useCardAction(toggleSave);
  return { saved, compare, toggleSave: toggleItem };
}
export type BrowseActions = ReturnType<typeof useBrowseActions>;

export function CompareBar({ selection, bottom = 0 }: {
  selection: ReturnType<typeof useComparison>; bottom?: number;
}) {
  const router = useRouter();
  if (!selection.items.length) return null;
  return <View style={[b.bar, { paddingBottom: bottom + 8 }]}>
    <View style={b.thumbs}>
      {[0, 1, 2].map((i) => {
        const id = selection.items[i];
        const item = selection.selected[i];
        return id ? <Pressable key={id} style={b.photo} accessibilityRole="button"
          accessibilityLabel={'Bỏ mẫu ' + (item?.name ?? (i + 1))} onPress={() => selection.update(id)}>
          {item && <Image source={coverPhoto(item)} style={b.img} contentFit="cover" cachePolicy="memory-disk" />}
          <View style={b.close}><Ionicons name="close" color="white" size={11} /></View>
        </Pressable> : <Pressable key={i} style={b.plus} onPress={() => router.push('/compare')}
          accessibilityRole="button" accessibilityLabel="Chọn thêm mẫu">
          <Ionicons name="add" size={17} color={colors.blueDeep} />
        </Pressable>;
      })}
    </View>
    <Pressable accessibilityRole="button" style={({ pressed }) => [b.open, pressed && styles.pressed]}
      onPress={() => router.push('/compare')}>
      <Ionicons name="git-compare-outline" size={16} color="white" />
      <Text style={b.title}>{selection.items.length === 1 ? 'Chọn thêm mẫu' : 'So sánh ' + selection.items.length + ' mẫu'}</Text>
    </Pressable>
  </View>;
}

const b = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: 'white',
    paddingHorizontal: 12, paddingTop: 9, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, elevation: 6 },
  thumbs: { flexDirection: 'row', gap: 8 },
  photo: { width: 39, height: 39, borderRadius: 7, backgroundColor: colors.mist },
  img: { width: '100%', height: '100%', borderRadius: 7 },
  plus: { width: 39, height: 39, borderRadius: 7, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderStyle: 'dashed', borderColor: '#9ABBFD', backgroundColor: '#F6F9FF' },
  close: { position: 'absolute', top: -4, right: -4, width: 16, height: 16, borderRadius: 9, backgroundColor: '#21365B', alignItems: 'center', justifyContent: 'center' },
  open: { flex: 1, backgroundColor: colors.blueDeep, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 41, borderRadius: 8 },
  title: { color: 'white', fontSize: 13, fontWeight: '600', flexShrink: 1 },
});
