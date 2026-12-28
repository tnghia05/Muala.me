import { MotionPress as Pressable } from './motion';
import { SheetModal, SheetPanel } from './motion-sheet';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeName } from './browse';
import { aspectLabels, skuLabel, sortLabels, starLevels, trustLabels, type Filters, type reviewStats } from './review-model';
import { colors, styles } from './ui';

type Stats = ReturnType<typeof reviewStats>;
type Sheet = 'sort' | 'sku';
type Sort = keyof typeof sortLabels;
const blue = '#174FCB';

function Options({ sheet, stats, filters, change, close }: {
  sheet: Sheet; stats: Stats; filters: Filters; change: (patch: Filters) => void; close: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const [word, setWord] = useState('');
  const sort = sheet === 'sort';
  const rows = sort
    ? Object.entries(sortLabels).map(([key, label]) => ({ key, label }))
    : [{ key: '', label: 'Tất cả phân loại' }, ...stats.skus.filter(([key]) => normalizeName(key).includes(normalizeName(word)))
        .map(([key, count]) => ({ key, label: skuLabel(key) + ' (' + count + ')' }))];
  return <SheetModal visible transparent onRequestClose={close}>
    <View style={s.overlay}>
      <Pressable onPress={close} accessibilityLabel="Đóng" style={StyleSheet.absoluteFill} />
      <SheetPanel style={[s.sheet, { paddingBottom: Math.max(16, bottom + 8) }]}>
        <View style={s.row}>
          <Text style={[s.heading, styles.flex]}>{sort ? 'Sắp xếp đánh giá' : 'Phân loại đã mua'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng lựa chọn" onPress={close} style={s.close}>
            <Ionicons name="close" size={24} color={colors.navy} />
          </Pressable>
        </View>
        {!sort && stats.skus.length > 8 && <TextInput value={word} onChangeText={setWord} autoCorrect={false}
          style={[s.input, s.field]} placeholder="Tìm phân loại" placeholderTextColor="#65738C" />}
        <ScrollView keyboardShouldPersistTaps="handled">
          {rows.map(({ key, label }) => {
            const active = sort ? key === (filters.sort ?? 'newest') : key === (filters.sku ?? '');
            return <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: active }}
              onPress={() => { change(sort ? { sort: key as Sort } : { sku: key || undefined }); close(); }}
              style={({ pressed }) => [s.option, pressed && styles.pressed]}>
              <Text style={[styles.flex, s.text, active && s.activeText]}>{label}</Text>
              <Ionicons name={active ? 'checkmark-circle' : 'ellipse-outline'} size={21} color={active ? blue : '#BAC7DD'} />
            </Pressable>;
          })}
          {!sort && rows.length === 1 && <Text style={s.count}>Không tìm thấy phân loại phù hợp</Text>}
        </ScrollView>
      </SheetPanel>
    </View>
  </SheetModal>;
}

export function ReviewFilters({ stats, filters: f, update, reset }: {
  stats: Stats; filters: Filters; update: (next: Filters) => void; reset: () => void;
}) {
  const [sheet, setSheet] = useState<Sheet>();
  const [search, setSearch] = useState(false);
  const [more, setMore] = useState(false);
  const change = (patch: Filters) => update({ ...f, ...patch });
  const clearPoint = { point: undefined, aspect: undefined, tone: undefined, ...(f.point ? { query: undefined } : {}) };
  const active = f.star || f.point || f.aspect || f.sku || f.query || (f.trust && f.trust !== 'all') || (f.sort && f.sort !== 'newest');
  const searching = search || !!f.query;
  const refined = !!(f.star || f.sku);
  const clear = () => { Keyboard.dismiss(); setSearch(false); setMore(false); reset(); };
  return <View style={s.filters}>
    <View style={s.row}>
      <Text style={[s.heading, styles.flex]}>{stats.topics.length ? 'Khách nhắc nhiều' : 'Lọc đánh giá'}</Text>
      {!!active && <Pressable accessibilityRole="button" onPress={clear} hitSlop={6} style={s.reset}>
        <Ionicons name="refresh" color={blue} size={16} /><Text style={s.activeText}>Xóa bộ lọc</Text>
      </Pressable>}
    </View>
    {!!stats.topics.length && <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
      {stats.topics.map(({ key, total, positive, negative }) => {
        const selected = f.aspect === key && !f.point;
        return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={(aspectLabels[key] ?? key) + ', ' + total + ' nhận xét'}
          onPress={() => change({ ...clearPoint, aspect: selected ? undefined : key })}
          style={[s.chip, selected && s.active]}>
          <View style={[s.dot, { backgroundColor: positive >= negative ? '#00AD84' : '#F19A18' }]} />
          <Text style={[s.label, selected && s.activeText]}>{aspectLabels[key] ?? key}</Text>
          <Text style={s.count}>{total}</Text>
        </Pressable>;
      })}
    </ScrollView>}
    {!!(f.point || f.aspect) && <Pressable accessibilityRole="button" accessibilityLabel="Bỏ lọc chủ đề" onPress={() => change(clearPoint)} style={s.evidence}>
      <Ionicons name={f.point ? 'sparkles' : 'pricetag-outline'} size={16} color={blue} />
      <Text style={[s.activeText, styles.flex]}>{f.point || aspectLabels[f.aspect!] || f.aspect}</Text>
      <Ionicons name="close-circle" size={19} color={blue} />
    </Pressable>}
    <View style={s.segment}>
      {(Object.keys(trustLabels) as (keyof typeof trustLabels)[]).map(key => {
        const selected = (f.trust ?? 'all') === key;
        return <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={trustLabels[key]}
          onPress={() => change({ trust: key })} style={[s.tab, key === 'verified' && { flex: 1.45 }, selected && s.current]}>
          <Text style={[s.tabText, selected && s.activeText]}>{trustLabels[key]} ({stats.counts[key]})</Text>
        </Pressable>;
      })}
    </View>
    <View style={s.tools}>
      <Pressable accessibilityRole="button" accessibilityLabel="Sắp xếp đánh giá"
        onPress={() => { Keyboard.dismiss(); setSheet('sort'); }} style={s.sort}>
        <Ionicons name="swap-vertical" size={16} color={blue} />
        <Text style={s.label}>{sortLabels[f.sort ?? 'newest']}</Text>
        <Ionicons name="chevron-down" size={13} color="#445575" />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Tìm đánh giá" accessibilityState={{ expanded: searching }}
        onPress={() => {
          if (searching) {
            Keyboard.dismiss();
            change({ query: '' });
          }
          setSearch(!searching);
        }} style={[s.tool, searching && s.chosen]}>
        <Ionicons name={searching ? 'close' : 'search-outline'} size={18} color={searching ? blue : '#344968'} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Bộ lọc đánh giá" accessibilityState={{ expanded: more }}
        onPress={() => { Keyboard.dismiss(); setMore(!more); }} style={[s.tool, (more || refined) && s.chosen]}>
        <Ionicons name="options-outline" size={18} color={more || refined ? blue : '#344968'} />
        <Text style={more || refined ? s.activeText : s.label}>Bộ lọc{refined ? ' · ' + (Number(!!f.star) + Number(!!f.sku)) : ''}</Text>
      </Pressable>
    </View>
    {searching && <View style={s.field}>
      <Ionicons name="search" size={18} color="#566884" />
      <TextInput style={[styles.flex, s.input]} autoCorrect={false} autoFocus={search} returnKeyType="search"
        accessibilityLabel="Tìm trong đánh giá" placeholder="Tìm trong đánh giá" placeholderTextColor="#65738C"
        value={f.query ?? ''} onChangeText={query => change({ query })} />
      {!!f.query && <Pressable accessibilityRole="button" accessibilityLabel="Xóa từ khóa" hitSlop={8}
        onPress={() => change({ query: '' })}>
        <Ionicons name="close-circle" size={19} color="#62728C" />
      </Pressable>}
    </View>}
    {more && <>
      <View style={s.row}>
        {starLevels.map(star => {
          const selected = f.star === star;
          return <Pressable key={star} accessibilityRole="button" accessibilityLabel={'Lọc ' + star + ' sao'} accessibilityState={{ selected }}
            onPress={() => change({ star: selected ? undefined : star })} style={[s.chip, s.star, selected && s.active]}>
            <Text style={[s.label, selected && s.activeText]}>{star}</Text><Ionicons name="star" color="#F69B08" size={13} />
          </Pressable>;
        })}
      </View>
      {!!stats.skus.length && <Pressable accessibilityRole="button" accessibilityLabel="Chọn phân loại đánh giá"
        onPress={() => { Keyboard.dismiss(); setSheet('sku'); }} style={[s.field, !!f.sku && s.active]}>
        <Ionicons name="pricetags-outline" size={15} color={f.sku ? blue : '#55647A'} />
        <Text style={[styles.flex, s.label, !!f.sku && s.activeText]}>{f.sku ? skuLabel(f.sku) : 'Tất cả phân loại (' + stats.skus.length + ')'}</Text>
        <Ionicons name="chevron-down" size={14} color={colors.navy} />
      </Pressable>}
    </>}
    {!more && refined && <Pressable accessibilityRole="button" style={s.evidence} onPress={() => change({ star: undefined, sku: undefined })}>
      <Text style={[s.activeText, styles.flex]}>{[f.star && f.star + ' sao', f.sku && skuLabel(f.sku)].filter(Boolean).join(' · ')}</Text>
      <Ionicons name="close-circle" size={18} color={blue} />
    </Pressable>}
    {!!sheet && <Options sheet={sheet} stats={stats} filters={f} change={change} close={() => setSheet(undefined)} />}
  </View>;
}

const s = StyleSheet.create({
  filters: { gap: 9, paddingTop: 8, borderTopColor: '#E6ECF6', borderTopWidth: 1 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sort: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40 },
  tool: { minHeight: 40, minWidth: 40, paddingHorizontal: 11, borderRadius: 12, backgroundColor: '#F2F5FA',
    flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' },
  chosen: { backgroundColor: '#E6EFFF' },
  heading: { fontWeight: '700', color: colors.navy, fontSize: 16 },
  reset: { alignItems: 'center', gap: 4, flexDirection: 'row', minHeight: 38 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 38 },
  chips: { gap: 7 },
  chip: { minHeight: 39, paddingHorizontal: 11, gap: 5, borderRadius: 22, borderColor: '#DDE5F2', borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  star: { flex: 1, paddingHorizontal: 0, borderRadius: 10 },
  dot: { width: 7, height: 7, borderRadius: 5 },
  label: { fontWeight: '600', fontSize: 13, color: '#2B3B57', flexShrink: 1 },
  count: { fontSize: 12, color: '#5E6C83' },
  active: { borderColor: '#719AFB', backgroundColor: '#EFF5FF' },
  activeText: { fontSize: 13, fontWeight: '700', color: blue },
  evidence: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#EDF4FF', borderRadius: 10, padding: 11 },
  segment: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#E6ECF6' },
  tab: { flex: 1, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42,
    borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  current: { borderBottomColor: colors.blue },
  tabText: { color: '#445269', fontWeight: '600', fontSize: 12.5, textAlign: 'center' },
  field: { flexDirection: 'row', gap: 7, borderRadius: 11, backgroundColor: '#F9FBFF', minHeight: 44,
    alignItems: 'center', borderColor: '#DFE7F2', borderWidth: 1, paddingHorizontal: 11 },
  input: { color: colors.navy, fontSize: 14, paddingVertical: 8, paddingHorizontal: 0, minHeight: 42 },
  overlay: { flex: 1, backgroundColor: 'rgba(11,24,49,.36)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFF', maxHeight: '75%', paddingTop: 10, paddingHorizontal: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 8 },
  option: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 54, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#E5EBF3' },
  text: { fontSize: 14, color: colors.navy, lineHeight: 21 },
  close: { justifyContent: 'center', alignItems: 'center', width: 44, height: 44 },
});
