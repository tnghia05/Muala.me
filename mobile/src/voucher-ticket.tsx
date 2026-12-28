import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MotionPress as Pressable, Pulse } from './motion';
import { vnd, type Category, type DealVoucher } from './api';
import { colors, styles } from './ui';

const categories: Record<Category, string> = { FASHION: 'Thời trang', LIPSTICK: 'Son môi', SKINCARE: 'Chăm sóc da' };

function voucherDate(raw?: string | null) {
  if (!raw || !Number.isFinite(Date.parse(raw))) return;
  return new Date(raw).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

export function VoucherTicket({ offer, shop, saved, best, selected, reason, action, onSelect }: {
  offer: DealVoucher; shop?: boolean; saved?: boolean; best?: boolean; selected?: boolean; reason?: string;
  action?: ReactNode; onSelect?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const expiry = voucherDate(offer.endsAt || offer.expiresAt);
  const start = voucherDate(offer.startsAt);
  const percent = offer.discountType === 'PERCENT';
  const benefit = percent ? offer.discountValue + '%' : vnd(offer.discountValue);
  const cap = percent && offer.maxDiscount ? ' tối đa ' + vnd(offer.maxDiscount) : '';
  const minimum = offer.minOrderValue ? 'Đơn từ ' + vnd(offer.minOrderValue) : 'Không yêu cầu đơn tối thiểu';
  const accent = shop ? '#087E73' : colors.blueDeep;
  return <View style={[s.ticket, selected && { borderColor: accent }]}>
    <View style={s.main}>
      <Pressable accessibilityRole={onSelect ? 'radio' : undefined} accessibilityState={onSelect ? { checked: !!selected, disabled: !!reason } : undefined}
        accessibilityLabel={onSelect ? [offer.code, 'Giảm ' + benefit + cap, minimum, reason].filter(Boolean).join(', ') : undefined}
        disabled={!onSelect || !!reason} onPress={onSelect} style={({ pressed }) => [s.touch, pressed && styles.pressed]}>
        <View style={[s.stub, { backgroundColor: accent }, !!reason && s.dim]}>
          <View style={s.perforation} pointerEvents="none">
            {Array.from({ length: 12 }, (_, i) => <View key={i} style={s.notch} />)}
          </View>
          <Ionicons name={shop ? 'storefront-outline' : 'bag-handle-outline'} size={28} color={colors.paper} />
          <Text style={s.brand}>{shop ? 'Shop' : 'MIXI'}</Text>
        </View>
        <View style={s.copy}>
          {best && <Text style={[s.tag, { backgroundColor: accent }]}>Giảm nhiều nhất</Text>}
          <Text style={[s.title, !!reason && s.muted]}>Giảm {benefit}{cap}</Text>
          <Text style={s.minimum}>{minimum}</Text>
          <Text style={s.code}>{offer.code}{saved ? ' · Đã lưu' : ''}</Text>
          <View style={s.info}>
            {!!expiry && <Text style={s.date}>HSD {expiry}</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel={'Điều kiện ' + offer.code}
              accessibilityState={{ expanded }} hitSlop={5} onPress={() => setExpanded(!expanded)}>
              <Text style={s.link}>{expanded ? 'Thu gọn' : 'Điều kiện'}</Text>
            </Pressable>
          </View>
        </View>
        {!!onSelect && <Pulse active={!!selected}><Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={23} color={selected ? accent : '#B8C1CD'} /></Pulse>}
      </Pressable>
      {action}
    </View>
    {!!reason && <Text style={s.reason}>{reason}</Text>}
    {expanded && <View style={s.details}>
      <Text style={styles.label}>{offer.title}</Text>
      {(!!start || !!expiry) && <Text style={s.detail}>{[start && 'Từ ' + start, expiry && 'Đến ' + expiry].filter(Boolean).join(' · ')}</Text>}
      <Text style={s.detail}>{minimum}{shop ? ' tại shop này' : ' sau khi trừ voucher shop'}</Text>
      {!!offer.applicableCategories?.length &&
        <Text style={s.detail}>{offer.applicableCategories.map((category) => categories[category] ?? category).join(', ')}</Text>}
      {offer.remainingUses != null && <Text style={s.detail}>Còn {offer.remainingUses} lượt sử dụng</Text>}
    </View>}
  </View>;
}

const s = StyleSheet.create({
  ticket: { overflow: 'hidden', borderRadius: 7, borderColor: '#E1E6EF', backgroundColor: colors.paper, borderWidth: 1 },
  main: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 9 },
  touch: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 9, minHeight: 110 },
  stub: { width: '27%', maxWidth: 100, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 4, paddingLeft: 3 },
  dim: { opacity: .48 },
  perforation: { position: 'absolute', top: 5, left: -3, gap: 7 },
  notch: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.paper },
  brand: { color: colors.paper, fontSize: 13, fontWeight: '700' },
  copy: { flex: 1, paddingVertical: 10, gap: 3 },
  title: { color: colors.ink, fontWeight: '600', fontSize: 14, lineHeight: 19 },
  muted: { color: colors.muted },
  minimum: { color: '#414754', fontSize: 12, lineHeight: 16 },
  code: { fontWeight: '600', fontSize: 11.5, color: '#475569' },
  tag: { fontSize: 10, fontWeight: '600', color: colors.paper, paddingVertical: 2, paddingHorizontal: 5, borderRadius: 3, alignSelf: 'flex-start', overflow: 'hidden' },
  info: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6, rowGap: 2, marginTop: 3 },
  date: { color: colors.muted, fontSize: 11 },
  link: { fontSize: 11.5, fontWeight: '500', color: colors.blue },
  reason: { color: '#6B4F19', fontSize: 12, lineHeight: 17, backgroundColor: '#FFFAEB', paddingHorizontal: 12, paddingVertical: 9 },
  details: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, gap: 5, padding: 12 },
  detail: { fontSize: 12, color: '#555F70', lineHeight: 17 },
});
