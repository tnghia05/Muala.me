import { SheetModal, SheetPanel } from './motion-sheet';
import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable } from './motion';
import { Image } from 'expo-image';
import { useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { vnd, type Address, type DealVoucher, type Order } from './api';
import { AddressFields, blankAddress, validAddress } from './address';
import { VoucherTicket } from './voucher-ticket';
import { findVoucher, normalizeVoucherCode, type VoucherDecision } from './checkout-flow';
import { Button, colors, IconButton, Notice, styles } from './ui';

export function OrderBreakdown({ order }: { order: Pick<Order, 'goodsSubtotal' | 'shippingFee' | 'voucherDiscount' | 'platformVoucherDiscount'> }) {
  const rows = [
    { label: 'Tiền hàng', value: order.goodsSubtotal },
    { label: 'Phí vận chuyển', value: order.shippingFee },
    { label: 'Voucher của shop', value: order.voucherDiscount ? -order.voucherDiscount : undefined },
    { label: 'Voucher toàn sàn', value: order.platformVoucherDiscount ? -order.platformVoucherDiscount : undefined },
  ].filter(({ value }) => typeof value === 'number');
  if (!rows.length) return null;
  return <View style={purchase.breakdown}>
    {rows.map(({ label, value = 0 }) => <View key={label} style={styles.between}>
      <Text style={[styles.muted, styles.flex]}>{label}</Text>
      <Text style={value < 0 ? styles.success : styles.label}>{vnd(value)}</Text>
    </View>)}
  </View>;
}

export function PaymentBrandLogo() {
  // VNPay artwork from RinNguyens/vnlogos at 51474c6, with the upstream MIT notice beside the asset.
  return <Image
    source={require('../assets/vnlogos/vnpay.png')}
    style={purchase.brand}
    contentFit="contain"
    accessibilityLabel="VNPay"
  />;
}

export function PurchaseChoice({ title, detail, selected, onPress, disabled, leading, trailing }: {
  title: string; detail?: string; selected: boolean; onPress: () => void;
  disabled?: boolean; leading?: ReactNode; trailing?: ReactNode;
}) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: Boolean(disabled) }}
    onPress={onPress} disabled={disabled}
    style={({ pressed }) => [purchase.choice, selected && purchase.choiceSelected, pressed && styles.pressed, disabled && styles.dim]}>
    {leading}
    <View style={styles.flex}>
      <Text style={styles.label}>{title}</Text>
      {!!detail && <Text style={styles.muted}>{detail}</Text>}
    </View>
    {trailing}
    <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={19} color={selected ? colors.blue : colors.muted} />
  </Pressable>;
}

function useSheetInsets() {
  const insets = useSafeAreaInsets();
  // Android resizes the modal for the keyboard. The activity's new bottom
  // inset includes the IME, so applying that inset again can hide the form.
  const initialBottom = useRef(insets.bottom);
  return { top: insets.top, bottom: Platform.OS === 'android' ? initialBottom.current : insets.bottom };
}

export function PurchaseSheet({ title, onClose, children, tall = false }: {
  title: string; onClose: () => void; children: ReactNode; tall?: boolean;
}) {
  const insets = useSheetInsets();
  return <SheetModal visible transparent onRequestClose={onClose}>
    <KeyboardAvoidingView style={purchase.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetPanel style={[purchase.sheet, tall && purchase.tall, { paddingBottom: Math.max(14, insets.bottom) }]}>
        <View style={purchase.handle} />
        <View style={styles.between}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, styles.flex]}>{title}</Text>
          <IconButton icon="close-outline" label="Đóng" onPress={onClose} />
        </View>
        <ScrollView style={tall && styles.flex} keyboardShouldPersistTaps="handled" removeClippedSubviews={false}
          contentContainerStyle={purchase.sheetContent}>
          {children}
        </ScrollView>
      </SheetPanel>
    </KeyboardAvoidingView>
  </SheetModal>;
}

export function AddressSheet({ addresses, current, name, onChoose, onClose }: {
  addresses: Address[]; current?: Address; name?: string; onChoose: (value: Address) => void; onClose: () => void;
}) {
  const [manual, setManual] = useState(!addresses.some(validAddress) || Boolean(current && !addresses.includes(current)));
  const [draft, setDraft] = useState(current ?? { ...blankAddress, recipientName: name ?? '' });
  return <PurchaseSheet title="Chọn địa chỉ nhận hàng" onClose={onClose} tall={manual}>
    {!manual && addresses.filter(validAddress).map((address, index) => (
      <PurchaseChoice key={index}
        title={address.recipientName + (address.isDefault ? ' · Mặc định' : '')}
        detail={address.phone + '\n' + address.addressLine}
        selected={current === address} onPress={() => onChoose(address)}
        leading={<Ionicons name="location-outline" size={19} color={colors.blueDeep} />} />
    ))}
    {!manual && <Button title="Nhập địa chỉ khác" icon="add-outline" tone="quiet" onPress={() => {
      setDraft({ ...blankAddress, recipientName: name ?? '' });
      setManual(true);
    }} />}
    {manual && <>
      <AddressFields value={draft} onChange={setDraft} />
      <Button title="Dùng địa chỉ này" icon="checkmark-outline" disabled={!validAddress(draft)} onPress={() => onChoose(draft)} />
      {addresses.some(validAddress) && <Button title="Chọn từ sổ địa chỉ" tone="quiet" onPress={() => setManual(false)} />}
    </>}
  </PurchaseSheet>;
}

export function VoucherSheet({ shopName, offers, active, saved, evaluate, hasSelection, onApply, onClose }: {
  shopName?: string; offers: DealVoucher[]; active?: string; saved?: string[]; hasSelection: boolean;
  evaluate: (offer?: DealVoucher) => VoucherDecision;
  onApply: (code?: string) => void; onClose: () => void;
}) {
  const insets = useSheetInsets();
  const [input, setInput] = useState('');
  const [choice, setChoice] = useState(active || undefined);
  const [error, setError] = useState<string>();
  const savedCodes = new Set(saved?.map(normalizeVoucherCode));
  const rows = offers.map((offer) => {
    const code = normalizeVoucherCode(offer.code);
    return { offer, code, saved: savedCodes.has(code), decision: evaluate(offer) };
  }).sort((a, b) => b.decision.discount - a.decision.discount || Number(b.saved) - Number(a.saved));
  const eligible = rows.filter((row) => row.decision.discount > 0);
  const unavailable = rows.filter((row) => !row.decision.discount);
  const current = eligible.find((row) => row.code === choice);
  const title = shopName ? 'Voucher ' + shopName : 'Chọn MIXI Voucher';
  const hint = 'Chọn sản phẩm trong giỏ hàng để áp dụng voucher.';
  const typed = normalizeVoucherCode(input);

  function confirm(code?: string) {
    if (!code) { onApply(); return; }
    const decision = evaluate(findVoucher(offers, code));
    if (!hasSelection || !decision.discount) {
      setError(hasSelection ? decision.reason : hint);
      return;
    }
    onApply(code);
  }

  function ticket({ offer, code, saved, decision }: typeof rows[number]) {
    return <VoucherTicket key={code} offer={offer} shop={!!shopName} saved={saved}
      best={eligible.length > 1 && eligible[0].code === code}
      reason={hasSelection ? decision.reason : 'Chưa chọn sản phẩm phù hợp.'}
      selected={choice === code && !!decision.discount}
      onSelect={() => { setChoice(choice === code ? undefined : code); setError(undefined); setInput(''); }} />;
  }

  return <SheetModal transparent visible onRequestClose={onClose}>
    <KeyboardAvoidingView style={purchase.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetPanel style={[purchase.picker, shopName ? purchase.shopPicker : { paddingTop: insets.top }]}>
        <View style={purchase.pickerHeading}>
          <Text accessibilityRole="header" numberOfLines={2} style={[styles.sectionTitle, styles.flex]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} style={purchase.close}>
            <Ionicons name="close" size={24} color={colors.muted} />
          </Pressable>
        </View>
        <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled" removeClippedSubviews={false} contentContainerStyle={purchase.offers}>
          {!hasSelection && <View style={purchase.info}>
            <Ionicons name="information-circle" size={19} color={colors.orange} />
            <Text style={[styles.flex, styles.text]}>{hint}</Text>
          </View>}
          <View style={purchase.codeForm}>
            <TextInput accessibilityLabel="Nhập mã voucher" placeholder="Nhập mã voucher" placeholderTextColor={colors.muted}
              style={purchase.codeInput} value={input} onChangeText={(next) => { setInput(next); setError(undefined); }}
              autoCapitalize="characters" autoCorrect={false} returnKeyType="done" onSubmitEditing={() => { if (typed) confirm(typed); }} />
            <Pressable accessibilityRole="button" disabled={!typed || !hasSelection} onPress={() => confirm(typed)}
              style={[purchase.applyBtn, (!typed || !hasSelection) && purchase.applyDisabled]}>
              <Text style={purchase.applyText}>Áp dụng</Text>
            </Pressable>
          </View>
          <Notice error={error} />
          {active && <Pressable accessibilityRole="button" onPress={() => { setChoice(undefined); setInput(''); setError(undefined); }}
            style={purchase.remove}>
            <Text style={styles.label}>{active}</Text>
            <Text style={purchase.link}>{choice ? 'Bỏ chọn mã' : 'Đã bỏ chọn'}</Text>
          </Pressable>}
          {!rows.length && <View style={purchase.empty}>
            <Ionicons name="ticket-outline" size={57} color="#B2C2DC" />
            <Text style={purchase.emptyTitle}>{shopName ? 'Shop chưa có mã giảm giá' : 'Chưa có voucher toàn sàn'}</Text>
            <Text style={[styles.muted, styles.center]}>Bạn có thể nhập mã vào ô phía trên để kiểm tra.</Text>
          </View>}
          {!!eligible.length && <Text style={purchase.groupTitle}>Mã giảm giá ({eligible.length})</Text>}
          {eligible.map(ticket)}
          {!!unavailable.length && <Text style={purchase.groupTitle}>Voucher chưa dùng được ({unavailable.length})</Text>}
          {unavailable.map(ticket)}
        </ScrollView>
        <View style={[purchase.footer, { paddingBottom: Math.max(insets.bottom, 9) }]}>
          {!!current && <View style={styles.between}>
            <Text style={styles.label}>{current.code}</Text>
            <Text style={styles.price}>Giảm {vnd(current.decision.discount)}</Text>
          </View>}
          <Button title="Đồng ý" disabled={!current && (!active || !!choice)} onPress={() => confirm(choice)} />
        </View>
      </SheetPanel>
    </KeyboardAvoidingView>
  </SheetModal>;
}

const purchase = StyleSheet.create({
  picker: { height: '100%', backgroundColor: colors.paper, overflow: 'hidden' },
  shopPicker: { height: '77%', borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  pickerHeading: { flexDirection: 'row', alignItems: 'center', paddingLeft: 15, paddingRight: 5, minHeight: 55, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  close: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  offers: { flexGrow: 1, gap: 10, padding: 12, backgroundColor: '#F8F9FB' },
  info: { flexDirection: 'row', gap: 6, padding: 10, alignItems: 'center', backgroundColor: '#FFF9E7' },
  codeForm: { flexDirection: 'row', backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: 6, overflow: 'hidden' },
  codeInput: { flex: 1, minHeight: 44, paddingHorizontal: 12, color: colors.ink },
  applyBtn: { backgroundColor: colors.blue, justifyContent: 'center', paddingHorizontal: 13 },
  applyDisabled: { backgroundColor: '#A2ABBA' },
  applyText: { color: colors.paper, fontSize: 13, fontWeight: '600' },
  remove: { paddingVertical: 11, flexDirection: 'row', justifyContent: 'space-between' },
  link: { color: colors.blueDeep, fontWeight: '500', fontSize: 13 },
  groupTitle: { fontSize: 14, fontWeight: '600', color: colors.ink, marginVertical: 3 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 25, paddingVertical: 22, gap: 8 },
  emptyTitle: { marginTop: 6, color: colors.ink, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  footer: { padding: 12, gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  breakdown: { padding: 10, gap: 5, backgroundColor: colors.canvas, borderRadius: 12 },
  brand: { width: 36, height: 29 },
  choice: { minHeight: 54, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line,
    borderRadius: 11, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.paper },
  choiceSelected: { backgroundColor: colors.mist, borderColor: colors.blue },
  overlay: { flex: 1, backgroundColor: '#0F20475F', justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', paddingHorizontal: 16, paddingTop: 10, backgroundColor: colors.paper,
    borderTopLeftRadius: 23, borderTopRightRadius: 23 },
  tall: { height: '88%' },
  handle: { width: 32, height: 4, borderRadius: 2, marginBottom: 3, alignSelf: 'center', backgroundColor: colors.line },
  sheetContent: { paddingTop: 7, paddingBottom: 8, gap: 10 },
});
