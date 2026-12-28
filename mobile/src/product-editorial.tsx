import { MotionPress as Pressable } from './motion';
import { SheetModal, SheetPanel } from './motion-sheet';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Category, Product, Variant } from './api';
import { colors, IconButton, styles } from './ui';

const categoryLabels: Record<Category, string> = {
  FASHION: 'Thời trang',
  LIPSTICK: 'Son môi',
  SKINCARE: 'Chăm sóc da',
};

interface SpecRow {
  label: string;
  value: string;
}

interface ParsedSection {
  title?: string;
  items: Array<
    | { kind: 'para'; text: string }
    | { kind: 'bullet'; lead?: string; text: string }
    | { kind: 'step'; num: string; text: string }
    | { kind: 'note'; text: string }
  >;
}

function cleanLine(raw: string): string {
  return raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}

function normalizeHeading(raw: string): string {
  let cleaned = cleanLine(raw)
    .replace(/^[•·▪▸►❆✿❖✦★☆🎯🔥⚡✅✔📌📍💎✨\-\d.)\s]+/u, '')
    .replace(/[:?：]+$/, '')
    .trim();
  if (!cleaned) return '';
  const letters = cleaned.replace(/[^A-Za-zÀ-ỹ]/g, '');
  const upper = letters.replace(/[^A-ZÀ-Ỹ]/g, '');
  if (letters.length >= 6 && upper.length / letters.length >= 0.8) {
    cleaned = cleaned.toLocaleLowerCase('vi-VN');
    cleaned = cleaned.charAt(0).toLocaleUpperCase('vi-VN') + cleaned.slice(1);
    cleaned = cleaned.replace(/\b(uv|spf|pa|ha|b5|b3|aha|bha|xl|mlbb|yody|coolmate|teelab|torano|mixi)\b/gi, (m) => m.toUpperCase());
  }
  return cleaned;
}

function isHeadingLine(line: string): boolean {
  if (!line || line.length > 72) return false;
  if (/^https?:\/\//i.test(line) || /^#/.test(line)) return false;
  if (/^(bước\s*\d+|lưu ý|tips?|chú ý|mẹo)\s*[:：]/i.test(line)) return false;
  if (/^[-–—+*]\s+/.test(line)) return false;
  if (/^[📍📌🔥⚡✨•❆❖✦]\s*/u.test(line)) {
    const body = line.replace(/^[📍📌🔥⚡✨•❆❖✦\s]+/u, '').trim();
    if (body.length <= 56 && (body.endsWith(':') || body.endsWith('?') || !body.includes(': '))) return true;
  }
  const trimmed = line.replace(/^[•·▪▸►❆✿❖✦\s]+/u, '').trim();
  if (trimmed.endsWith(':') && trimmed.length <= 44 && !trimmed.includes('.')) return true;
  const letters = trimmed.replace(/[^A-Za-zÀ-ỹ]/g, '');
  const upper = letters.replace(/[^A-ZÀ-Ỹ]/g, '');
  return letters.length >= 6 && trimmed.length <= 58 && upper.length / letters.length >= 0.85;
}

function parseEditorialDescription(raw?: string): ParsedSection[] {
  if (!raw?.trim()) return [];
  const lines = raw.split(/\r?\n/).map(cleanLine).filter(Boolean);
  const sections: ParsedSection[] = [];
  let current: ParsedSection = { items: [] };

  const pushCurrent = () => {
    if (current.title || current.items.length > 0) sections.push(current);
  };

  for (const line of lines) {
    if (/^[-=_*•·]{4,}$/.test(line) || /^#[A-Za-zÀ-ỹ0-9_]+/.test(line)) continue;

    // Inline key: value with pin emoji like "📍 Chất liệu: 100% polyester"
    const pinKv = line.match(/^[📍📌✅✔⚡🔥•·▪▸►]\s*([^:：]{2,30})[:：]\s*(.+)$/u);
    if (pinKv) {
      const lead = normalizeHeading(pinKv[1]);
      const val = pinKv[2].trim();
      if (lead && val) {
        current.items.push({ kind: 'bullet', lead, text: val });
        continue;
      }
    }

    const stepMatch = line.match(/^(?:bước|step)\s*(\d+)\s*[:：.\-–]?\s*(.+)$/i);
    if (stepMatch) {
      current.items.push({ kind: 'step', num: stepMatch[1].padStart(2, '0'), text: stepMatch[2].trim() });
      continue;
    }

    if (/^(lưu ý|chú ý|tips?|mẹo|nhắc bạn)\s*[:：]/i.test(line)) {
      current.items.push({ kind: 'note', text: line.replace(/^(lưu ý|chú ý|tips?|mẹo|nhắc bạn)\s*[:：]\s*/i, '').trim() });
      continue;
    }

    if (isHeadingLine(line)) {
      const title = normalizeHeading(line);
      if (title && title !== current.title) {
        pushCurrent();
        current = { title, items: [] };
        continue;
      }
    }

    const bulletMatch = line.match(/^[-–—+*•·▪▸►✅✔🔥]\s*(.+)$/u);
    if (bulletMatch) {
      const body = bulletMatch[1].trim();
      const kv = body.match(/^([^:：]{2,32})[:：]\s+(.+)$/);
      if (kv) current.items.push({ kind: 'bullet', lead: kv[1].trim(), text: kv[2].trim() });
      else current.items.push({ kind: 'bullet', text: body });
      continue;
    }

    current.items.push({ kind: 'para', text: line });
  }

  pushCurrent();
  return sections;
}

function buildSpecRows(item: Product, selectedVariant?: Variant): SpecRow[] {
  const rows: SpecRow[] = [];
  const seen = new Set<string>();
  const add = (label?: string, value?: string | number | null) => {
    const cleanLabel = label?.trim();
    const cleanVal = value == null ? '' : String(value).trim();
    if (!cleanLabel || !cleanVal) return;
    const key = cleanLabel.toLocaleLowerCase('vi-VN');
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ label: cleanLabel, value: cleanVal });
  };

  if (item.categoryPath?.length) {
    add('Danh mục', ['MIXI', ...item.categoryPath].join(' › '));
  } else {
    add('Danh mục', ['MIXI', categoryLabels[item.category], item.subCategory].filter(Boolean).join(' › '));
  }

  const totalStock = selectedVariant
    ? selectedVariant.stock
    : item.variants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
  add('Kho hàng', `${totalStock} sản phẩm`);
  add('Thương hiệu', item.brand);

  for (const spec of item.specifications ?? []) {
    add(spec.name, spec.value);
  }

  if (item.weightGrams && item.weightGrams > 0) {
    add('Khối lượng đóng gói', `${item.weightGrams} g`);
  }
  add('Gửi từ', item.shopName);
  return rows;
}

export function ProductEditorialDetails({ item, selectedVariant }: { item: Product; selectedVariant?: Variant }) {
  const insets = useSafeAreaInsets();
  const [specsOpen, setSpecsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const specs = useMemo(() => buildSpecRows(item, selectedVariant), [item, selectedVariant]);
  const sections = useMemo(() => parseEditorialDescription(item.description), [item.description]);
  const highlightSpecs = useMemo(() => {
    const priority = ['Thương hiệu', 'Xuất xứ', 'Chất liệu', 'Kho hàng', 'Kiểu dáng', 'Phong cách', 'Loại da phù hợp'];
    const filtered = specs.filter((s) => s.label !== 'Danh mục');
    const ranked = [...filtered].sort((a, b) => {
      const ia = priority.indexOf(a.label);
      const ib = priority.indexOf(b.label);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return ranked.slice(0, 4);
  }, [specs]);

  // Count rendered items to decide if collapse button is needed
  const totalContentItems = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.items.length + (sec.title ? 1 : 0), 0),
    [sections],
  );
  const canCollapse = totalContentItems > 5;
  const visibleSections = useMemo(() => {
    if (expanded || !canCollapse) return sections;
    const sliced: ParsedSection[] = [];
    let count = 0;
    for (const sec of sections) {
      if (count >= 5) break;
      const take = Math.max(1, 5 - count);
      sliced.push({ title: sec.title, items: sec.items.slice(0, take) });
      count += Math.min(sec.items.length, take) + (sec.title ? 1 : 0);
    }
    return sliced;
  }, [canCollapse, expanded, sections]);

  return (
    <View style={s.wrapper}>
      <View style={s.block}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Xem toàn bộ chi tiết sản phẩm"
          onPress={() => setSpecsOpen(true)}
          style={({ pressed }) => [s.specHeaderRow, pressed && styles.pressed]}
        >
          <Text style={s.blockHeading}>Chi tiết sản phẩm</Text>
          <View style={s.specPreviewRight}>
            <Text style={s.specPreviewText}>Xem tất cả</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.blueDeep} />
          </View>
        </Pressable>

        {highlightSpecs.length > 0 && (
          <View style={s.quickList}>
            {highlightSpecs.map((row, idx) => (
              <View key={row.label} style={[s.quickRow, idx === 0 && s.quickRowFirst]}>
                <Text style={s.quickLabel}>{row.label}</Text>
                <Text style={s.quickValue} numberOfLines={2}>{row.value}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={s.block}>
        <View style={s.descHeaderRow}>
          <Text style={s.blockHeading}>Mô tả sản phẩm</Text>
          {!!item.brand && (
            <View style={s.brandChip}>
              <Ionicons name="pricetag-outline" size={12} color={colors.blueDeep} />
              <Text style={s.brandChipText} numberOfLines={1}>{item.brand}</Text>
            </View>
          )}
        </View>

        {visibleSections.length > 0 ? (
          <View style={s.editorialBody}>
            {visibleSections.map((section, sIdx) => (
              <View key={(section.title ?? 'sec') + sIdx} style={s.editorialSection}>
                {!!section.title && (
                  <View style={s.sectionHeader}>
                    <View style={s.sectionAccent} />
                    <Text style={s.sectionTitle}>{section.title}</Text>
                  </View>
                )}
                {section.items.map((entry, idx) => {
                  if (entry.kind === 'step') {
                    return (
                      <View key={idx} style={s.stepRow}>
                        <View style={s.stepBadge}>
                          <Text style={s.stepNum}>{entry.num}</Text>
                        </View>
                        <Text style={s.bodyText}>{entry.text}</Text>
                      </View>
                    );
                  }
                  if (entry.kind === 'note') {
                    return (
                      <View key={idx} style={s.noteBox}>
                        <Ionicons name="information-circle" size={16} color={colors.blueDeep} />
                        <Text style={s.noteText}>{entry.text}</Text>
                      </View>
                    );
                  }
                  if (entry.kind === 'bullet') {
                    return (
                      <View key={idx} style={s.bulletRow}>
                        <View style={s.bulletDot} />
                        <Text style={s.bodyText}>
                          {entry.lead ? <Text style={s.bulletLead}>{entry.lead}: </Text> : null}
                          {entry.text}
                        </Text>
                      </View>
                    );
                  }
                  return <Text key={idx} style={s.bodyText}>{entry.text}</Text>;
                })}
              </View>
            ))}
          </View>
        ) : (
          <Text style={s.emptyText}>Thông tin mô tả đang được gian hàng cập nhật.</Text>
        )}

        {canCollapse && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setExpanded((prev) => !prev)}
            style={({ pressed }) => [s.expandBtn, pressed && styles.pressed]}
          >
            <Text style={s.expandText}>{expanded ? 'Thu gọn' : 'Xem thêm'}</Text>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.blueDeep} />
          </Pressable>
        )}
      </View>

      {/* Full Specifications Bottom Sheet Modal (Shopee style) */}
      <SheetModal visible={specsOpen} transparent onRequestClose={() => setSpecsOpen(false)}>
        <View style={s.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSpecsOpen(false)} />
          <SheetPanel style={[s.modalSheet, { paddingBottom: Math.max(20, insets.bottom) }]}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>Chi tiết sản phẩm</Text>
              <IconButton icon="close" label="Đóng" onPress={() => setSpecsOpen(false)} />
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.specTable}>
              {specs.map((row, index) => (
                <View key={row.label} style={[s.specTableRow, index % 2 === 1 && s.specTableRowAlt]}>
                  <Text style={s.specTableLabel}>{row.label}</Text>
                  <Text style={s.specTableValue}>{row.value}</Text>
                </View>
              ))}
            </ScrollView>
          </SheetPanel>
        </View>
      </SheetModal>
    </View>
  );
}

const s = StyleSheet.create({
  wrapper: { gap: 9, marginBottom: 9 },
  block: { backgroundColor: colors.paper, paddingHorizontal: 16, paddingVertical: 16, gap: 12 },
  specHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  blockHeading: { color: colors.navy, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  specPreviewRight: { flexDirection: 'row', alignItems: 'center', gap: 3, flex: 1, justifyContent: 'flex-end' },
  specPreviewText: { color: colors.blueDeep, fontSize: 13, fontWeight: '500' },
  quickList: { backgroundColor: '#F5F8FC', borderRadius: 14, paddingHorizontal: 13 },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D9E3F2',
  },
  quickRowFirst: { borderTopWidth: 0 },
  quickLabel: { width: '36%', color: '#526785', fontSize: 13, fontWeight: '400' },
  quickValue: { flex: 1, color: '#1B3152', fontSize: 13, fontWeight: '600', lineHeight: 19 },
  descHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brandChip: {
    maxWidth: '46%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.mist,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 4,
  },
  brandChipText: { flexShrink: 1, color: colors.blueDeep, fontSize: 11, fontWeight: '600' },
  editorialBody: { gap: 10 },
  editorialSection: { gap: 6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 2 },
  sectionAccent: { width: 2.5, height: 13, borderRadius: 2, backgroundColor: colors.blue },
  sectionTitle: { color: colors.ink, fontSize: 13.5, fontWeight: '600', flex: 1 },
  bodyText: { color: '#334762', fontSize: 14, lineHeight: 22, flex: 1 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingLeft: 2 },
  bulletDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.blue, marginTop: 8 },
  bulletLead: { color: colors.ink, fontWeight: '600' },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.mist,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNum: { color: colors.blueDeep, fontSize: 10.5, fontWeight: '700' },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F8FAFF',
    borderRadius: 8,
    padding: 10,
    borderLeftWidth: 2.5,
    borderLeftColor: colors.blue,
  },
  noteText: { color: colors.ink, fontSize: 12.5, lineHeight: 18.5, flex: 1 },
  emptyText: { color: colors.muted, fontSize: 13 },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  expandText: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0F172A66' },
  modalSheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '78%',
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line, alignSelf: 'center' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: colors.navy, fontSize: 17, fontWeight: '700' },
  specTable: { paddingBottom: 16 },
  specTableRow: {
    flexDirection: 'row',
    paddingVertical: 11,
    paddingHorizontal: 10,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  specTableRowAlt: { backgroundColor: colors.canvas },
  specTableLabel: { width: '38%', color: colors.muted, fontSize: 13, fontWeight: '500' },
  specTableValue: { flex: 1, color: colors.navy, fontSize: 13, fontWeight: '600' },
});
