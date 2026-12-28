import { SheetModal, SheetPanel } from './motion-sheet';
import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable, RollingText, useReducedMotion } from './motion';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { coverPhoto, productPrice, vnd, type Product, type Variant } from './api';
import { availableFor, canChoose, chooseOption, optionAxes, optionText, optionSwatch, resolveVariant, selectionFor, valueFor, type Axis, type Picks } from './product-options';
import { Button, colors, Notice, styles } from './ui';

export type PurchaseMode = 'buy' | 'cart' | 'variant';
export type Selection = { mode: PurchaseMode; picks: Picks; quantity: number };

function Option({ axis, value, variants, active, disabled, select }: {
  axis: Axis; value: string; variants: Variant[]; active: boolean; disabled: boolean; select: () => void;
}) {
  const name = optionText(axis, value, variants);
  const swatch = axis.title === 'Màu sắc' ? optionSwatch(name) : undefined;
  const photo = variants.find(v => v.imageUrl && valueFor(v, axis.key) === value)?.imageUrl;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={axis.title + ' ' + name}
      accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={select}
      style={({ pressed }) => [s.choice, active && s.selected, disabled && s.disabled, pressed && styles.pressed]}>
      {photo && axis.title !== 'Kích cỡ'
        ? <Image source={photo} style={s.swatchImage} contentFit="cover" cachePolicy="memory-disk" />
        : swatch ? <View style={[s.dot, { backgroundColor: swatch }]} /> : null}
      <Text style={[s.value, active && s.highlight, disabled && s.strike]} numberOfLines={2}>{name}</Text>
      {active && !disabled && <Ionicons name="checkmark-circle" size={15} color={colors.blue} />}
    </Pressable>
  );
}

export function ProductOptions({ product, variant, open, preview }: {
  product: Product; variant?: Variant; open: () => void; preview: (picks: Picks) => void;
}) {
  const variants = product.variants;
  const axes = optionAxes(variants);
  const first = axes[0];
  if (!first) return null;
  const picks = selectionFor(axes, variant);
  return <View style={s.quick}>
    <Pressable accessibilityRole="button" accessibilityLabel="Chọn phân loại" onPress={open} style={styles.between}>
      <Text numberOfLines={1} style={[s.label, styles.flex]}>
        {variant ? axes.map(a => optionText(a, picks[a.key], variants)).join(' · ') : axes.map(a => a.title).join(' & ')}
      </Text>
      <View style={s.line}>
        <Text style={s.more}>{variant ? 'Thay đổi' : variants.length + ' lựa chọn'}</Text>
        <Ionicons name="chevron-forward" size={15} color={colors.blueDeep} />
      </View>
    </Pressable>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}>
      {first.values.map(value => <Option key={value} axis={first} variants={variants} value={value}
        disabled={!canChoose(variants, axes, picks, first.key, value)} active={picks[first.key] === value}
        select={() => preview(chooseOption(variants, axes, picks, first.key, value))} />)}
    </ScrollView>
  </View>;
}

export function ProductPicker({ product, selection, close, confirm, pending, error }: {
  product: Product; selection: Selection; close: () => void; confirm: (option: Variant, count: number) => void;
  pending: boolean; error: unknown;
}) {
  const insets = useSafeAreaInsets();
  const [picks, setPicks] = useState(selection.picks);
  const [count, setCount] = useState(selection.quantity);
  const variants = product.variants;
  const axes = optionAxes(variants);
  const choice = resolveVariant(variants, axes, picks);
  const matching = availableFor(variants, picks);
  const stock = matching.reduce((sum, v) => sum + v.stock, 0);
  const cost = productPrice(matching.length ? { ...product, variants: matching } : product, choice, count);
  const showFrom = !choice && matching.some(v => productPrice(product, v, count).amount !== cost.amount);
  const img = choice?.imageUrl || matching.find(v => v.imageUrl)?.imageUrl || coverPhoto(product);
  const quota = product.activeCampaignDeal?.remainingQuota ?? 0;
  const reduced = useReducedMotion();
  const valid = !!choice && choice.stock >= count && count > 0;
  const title = selection.mode === 'cart' ? 'Thêm vào giỏ hàng' : selection.mode === 'buy' ? 'Tiếp tục thanh toán' : 'Xác nhận phân loại';
  return (
    <SheetModal locked={pending} transparent onRequestClose={close} statusBarTranslucent>
      <View style={s.overlay}>
        <Pressable accessibilityLabel="Đóng bảng chọn" accessibilityRole="button" style={styles.flex} disabled={pending} onPress={close} />
        <SheetPanel style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <View style={s.handle} />
          <View style={s.summary}>
            <Image transition={reduced ? 0 : 140} source={img} style={s.photo} cachePolicy="memory-disk" contentFit="cover" />
            <View style={styles.flex}>
              <Text numberOfLines={1} style={s.productName}>{product.name}</Text>
              <Text style={s.price}>{showFrom ? 'Từ ' : ''}{vnd(cost.amount)}</Text>
              <Text accessibilityLiveRegion="polite" style={s.note}>{stock ? 'Còn ' + stock + ' sản phẩm' : 'Phân loại đã hết hàng'}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng" style={s.close} hitSlop={6} disabled={pending} onPress={close}>
              <Ionicons name="close" size={20} color={colors.navy} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={s.groups} showsVerticalScrollIndicator={false}>
            {axes.map(axis => <View key={axis.key} style={s.group}>
              <Text style={s.label}>{axis.title}</Text>
              <View style={s.wrap}>
                {axis.values.map(value => <Option key={value} axis={axis} value={value} variants={variants}
                  disabled={pending || !canChoose(variants, axes, picks, axis.key, value)} active={picks[axis.key] === value}
                  select={() => {
                    setPicks(chooseOption(variants, axes, picks, axis.key, value));
                    setCount(1);
                  }} />)}
              </View>
            </View>)}
            <View style={styles.between}>
              <Text style={s.label}>Số lượng</Text>
              <View style={s.stepper}>
                {([-1, 1] as const).map(delta => {
                  const disabled = pending || (delta < 0 ? count <= 1 : !choice || count >= choice.stock);
                  return <View key={delta} style={s.line}>
                    {delta === 1 && <Text accessibilityLiveRegion="polite" style={s.number}>{count}</Text>}
                    <Pressable accessibilityRole="button" accessibilityLabel={delta > 0 ? 'Tăng số lượng' : 'Giảm số lượng'}
                      disabled={disabled} onPress={() => setCount(q => q + delta)} style={s.step}>
                      <Ionicons name={delta > 0 ? 'add' : 'remove'} color={disabled ? '#A8B6CA' : colors.blueDeep} size={20} />
                    </Pressable>
                  </View>;
                })}
              </View>
            </View>
            {choice && quota > 0 && count > quota && !!productPrice(product, choice).badge &&
              <Text style={s.note}>Chỉ còn {quota} suất ưu đãi. Số lượng đã chọn được tính theo giá thường.</Text>}
            {choice && count > choice.stock && <Text style={styles.error}>Kho vừa thay đổi. Vui lòng kiểm tra lại số lượng.</Text>}
            <Notice error={error} />
          </ScrollView>
          <View style={s.footer}>
            {valid ? <View style={styles.between}>
              <Text style={s.note}>Tạm tính tiền hàng</Text>
              <RollingText accessibilityLiveRegion="polite" style={s.total}>{vnd(cost.amount * count)}</RollingText>
            </View> : <Text style={s.note}>Chọn đủ phân loại còn hàng để tiếp tục.</Text>}
            <Button title={title} onPress={() => { if (choice && valid) confirm(choice, count); }} busy={pending} disabled={!valid || pending} />
          </View>
        </SheetPanel>
      </View>
    </SheetModal>
  );
}

const s = StyleSheet.create({
  quick: { gap: 10, paddingTop: 12, paddingBottom: 14, borderTopWidth: 1, borderColor: '#EFF2F7' },
  label: { fontSize: 15, color: '#142540', fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  more: { fontSize: 13, color: colors.blueDeep, fontWeight: '500' },
  strip: { gap: 8, paddingRight: 10 },
  choice: { maxWidth: 265, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: '#F7F9FC', borderColor: '#E4EAF3', borderWidth: 1, borderRadius: 11,
    minWidth: 54, minHeight: 40, paddingHorizontal: 12, paddingVertical: 8 },
  selected: { borderColor: '#4079F7', backgroundColor: '#EDF4FF' },
  swatchImage: { height: 26, width: 26, borderRadius: 6 },
  dot: { height: 17, width: 17, borderRadius: 9, borderWidth: 1, borderColor: '#233A5325' },
  value: { flexShrink: 1, fontSize: 13, fontWeight: '500', color: '#293A55' },
  disabled: { opacity: .44 },
  strike: { textDecorationLine: 'line-through' },
  highlight: { color: colors.blueDeep, fontWeight: '700' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#061F4666' },
  sheet: { maxHeight: '85%', backgroundColor: colors.paper, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 18 },
  handle: { height: 4, width: 38, backgroundColor: '#D7E0F0', borderRadius: 8, marginTop: 10, alignSelf: 'center' },
  summary: { paddingVertical: 15, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderColor: '#EAF0F8' },
  photo: { height: 78, width: 78, borderRadius: 15, backgroundColor: colors.mist },
  productName: { fontSize: 13, color: '#455978', fontWeight: '500' },
  price: { fontSize: 21, color: colors.blueDeep, fontWeight: '800', marginVertical: 4 },
  note: { fontSize: 13, lineHeight: 19, color: '#586C86' },
  close: { width: 34, height: 34, borderRadius: 17, alignSelf: 'flex-start', backgroundColor: '#F1F5FB', alignItems: 'center', justifyContent: 'center' },
  groups: { gap: 19, paddingVertical: 16 },
  group: { gap: 10 },
  wrap: { flexWrap: 'wrap', flexDirection: 'row', gap: 8 },
  stepper: { flexDirection: 'row', backgroundColor: '#F1F5FB', borderRadius: 13, alignItems: 'center' },
  step: { minHeight: 40, minWidth: 40, alignItems: 'center', justifyContent: 'center' },
  number: { textAlign: 'center', fontSize: 15, fontWeight: '700', minWidth: 30, color: colors.navy },
  footer: { gap: 12, borderTopWidth: 1, borderColor: '#EAF0F8', paddingTop: 14 },
  total: { fontSize: 19, color: colors.blueDeep, fontWeight: '800' },
});
