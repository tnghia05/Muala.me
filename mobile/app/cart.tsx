import Animated, { LinearTransition } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Skeleton } from '../src/skeleton';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MotionPress as Pressable, RollingText, useReducedMotion } from '../src/motion';
import { SwipeCartRow } from '../src/shopping-motion';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, segment, vnd, type Cart } from '../src/api';
import { cartSelection, toggleCartSelection, type SelectionState } from '../src/cart-selection';
import { cartWriteScope, writeCart } from '../src/cart-update';
import { CartSuggestions } from '../src/cart-suggestions';
import { OrderBreakdown, PurchaseSheet } from '../src/purchase-ui';
import { usePurchaseVouchers } from '../src/purchase-vouchers';
import { useBuyerAction } from '../src/session';
import { Button, colors, Empty, Loading, Notice, styles } from '../src/ui';

const shopReflow = LinearTransition.duration(200);
type Edit = { id: string; quantity?: number; selected?: boolean; remove?: boolean };

function CartCheck({ label, checked, disabled, onPress, hiddenLabel = false }: {
  label: string; checked: SelectionState; disabled: boolean; onPress: () => void; hiddenLabel?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [screen.checkControl, pressed && styles.pressed, disabled && styles.dim]}
    >
      <View style={[screen.checkBox, checked && screen.checkActive]}>
        {!!checked && <Ionicons name={checked === 'mixed' ? 'remove' : 'checkmark'} size={13} color={colors.paper} />}
      </View>
      {!hiddenLabel && <Text style={screen.checkLabel}>{label}</Text>}
    </Pressable>
  );
}

function QuantityControl({ quantity, maximum, busy, onChange }: {
  quantity: number; maximum: number; busy: boolean; onChange: (quantity: number) => void;
}) {
  return (
    <View style={screen.quantityControl}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Giảm số lượng"
        disabled={busy || quantity <= 1}
        onPress={() => onChange(quantity - 1)}
        style={({ pressed }) => [screen.quantityButton, (busy || quantity <= 1) && styles.dim, pressed && styles.pressed]}
      >
        <Ionicons name="remove" size={14} color={colors.ink} />
      </Pressable>
      <Text accessibilityLabel={'Số lượng ' + quantity} style={screen.quantityNumber}>{quantity}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tăng số lượng"
        disabled={busy || quantity >= maximum}
        onPress={() => onChange(quantity + 1)}
        style={({ pressed }) => [screen.quantityButton, (busy || quantity >= maximum) && styles.dim, pressed && styles.pressed]}
      >
        <Ionicons name="add" size={14} color={colors.ink} />
      </Pressable>
    </View>
  );
}

export default function CartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const buyer = useBuyerAction();
  const client = useQueryClient();
  const reduced = useReducedMotion();
  const editInFlight = useRef(false);
  const [editMode, setEditMode] = useState<string>();
  const [showTotal, setShowTotal] = useState(false);
  const key = ['cart', buyer.accountId];
  const cart = useQuery({
    queryKey: key,
    enabled: Boolean(buyer.token),
    queryFn: ({ signal }) => api<Cart>('/cart', { token: buyer.token, signal }),
  });

  useFocusEffect(useCallback(() => {
    if (buyer.token && !editInFlight.current) {
      void client.invalidateQueries({ queryKey: ['cart', buyer.accountId], exact: true });
    }
  }, [buyer.token, buyer.accountId, client]));

  const change = useMutation({
    scope: cartWriteScope(buyer.accountId),
    mutationFn: async (edits: Edit[]) => {
      for (const { id, quantity, selected, remove } of edits) {
        await writeCart(client, buyer.accountId, () => api<Cart>('/cart/items/' + segment(id), {
          token: buyer.token,
          method: remove ? 'DELETE' : 'PATCH',
          data: remove ? undefined : { quantity, selected },
        }));
      }
    },
    onSettled: () => {
      editInFlight.current = false;
    },
  });

  const groups = cart.data?.shopGroups ?? [];
  const items = groups.flatMap((group) => group.items);
  const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
  const wholeCart = cartSelection(items);
  const vouchers = usePurchaseVouchers(buyer.accountId, cart.data, groups);
  const { totals, savings } = vouchers;
  const selectedCount = totals.shops.reduce((sum, shop) => shop.available
    ? sum + shop.selectedItems.reduce((count, item) => count + item.quantity, 0) : sum, 0);

  useEffect(() => {
    if (!cart.data?.shopGroups.length || (editMode !== 'all' && !cart.data.shopGroups.some((g) => g.shopId === editMode))) {
      setEditMode(undefined);
    }
  }, [cart.data, editMode]);

  function update(...edits: Edit[]) {
    if (!edits.length || editInFlight.current) return;
    editInFlight.current = true;
    change.mutate(edits);
  }

  return (
    <View style={screen.container}>
      <StatusBar style="dark" />
      <View style={[screen.header, { paddingTop: Math.max(insets.top, 8) + 6 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/')} hitSlop={8}>
          <Ionicons name="arrow-back" size={23} color={colors.blueDeep} />
        </Pressable>
        <Text style={screen.headerTitle}>
          Giỏ hàng <Text style={screen.headerCount}>({totalQty})</Text>
        </Text>
        <View style={styles.row}>
          {items.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel={editMode ? 'Xong' : 'Sửa giỏ hàng'}
              accessibilityState={{ selected: !!editMode }} onPress={() => setEditMode(editMode ? undefined : 'all')} hitSlop={8}>
              <Text style={screen.editBtnText}>{editMode ? 'Xong' : 'Sửa'}</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel="Mở MIXI AI" onPress={() => router.push('/assistant')} hitSlop={8}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.blueDeep} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={screen.scrollBody} keyboardShouldPersistTaps="handled"
        refreshControl={buyer.token ? <RefreshControl
          refreshing={cart.isRefetching}
          enabled={!change.isPending}
          onRefresh={() => { if (!editInFlight.current) void cart.refetch(); }}
          colors={[colors.blueDeep]}
          tintColor={colors.blueDeep}
        /> : undefined}>
        {buyer.loading ? (
          <Loading />
        ) : !buyer.token ? (
          <View style={screen.emptyBox}>
            <Empty
              title="Đăng nhập để xem giỏ hàng"
              detail="Đồng bộ sản phẩm đã chọn và mã giảm giá MIXI của bạn."
              action={<Button title="Đăng nhập ngay" onPress={() => buyer.requireToken('/cart')} />}
            />
          </View>
        ) : (
          <>
            {cart.isPending && <Skeleton />}
            <Notice error={cart.error ?? change.error} retry={cart.isError ? () => void cart.refetch() : undefined} />
            {cart.isSuccess && !groups.length && (
              <View style={screen.emptyBox}>
                <Empty
                  title="Giỏ hàng còn trống"
                  detail="Lướt Trang chủ hoặc hỏi MIXI AI để săn deal chính hãng nhé."
                  icon="cart-outline"
                  action={<Button title="Mua sắm ngay" icon="arrow-forward-outline" onPress={() => router.navigate('/')} />}
                />
              </View>
            )}

            {vouchers.suggested && !editMode && (
              <Pressable accessibilityRole="button" disabled={change.isPending} onPress={() => vouchers.open()}
                style={({ pressed }) => [screen.promo, pressed && styles.pressed]}>
                <Ionicons name="pricetag" size={17} color={colors.blueDeep} />
                <Text style={screen.promoText}>Giảm <Text style={screen.promoSaving}>{vnd(vouchers.suggested.discount)}</Text> với mã {vouchers.suggested.code}</Text>
                <Text style={screen.promoAction}>Chọn mã</Text>
                <Ionicons name="chevron-forward" size={13} color={colors.blueDeep} />
              </Pressable>
            )}

            {groups.map((group) => {
              const selection = cartSelection(group.items);
              const blocked = group.items.some((item) => item.selected && !item.isAvailable);
              const editing = editMode === 'all' || editMode === group.shopId;
              return (
                <Animated.View key={group.shopId} layout={reduced ? undefined : shopReflow} style={screen.shopCard}>
                  <View style={screen.shopHeader}>
                    <CartCheck label={'Chọn shop ' + group.shopName} hiddenLabel checked={selection.checked}
                      disabled={selection.disabled || change.isPending} onPress={() => update(...toggleCartSelection(group.items))} />
                    <Pressable accessibilityRole="button" accessibilityLabel={'Xem shop ' + group.shopName}
                      style={screen.shopTitleWrap}
                      onPress={() => router.push({ pathname: '/shops/[id]', params: { id: group.shopId } })}>
                      <Ionicons name="storefront-outline" size={16} color={colors.ink} />
                      <Text numberOfLines={1} style={screen.shopTitle}>{group.shopName}</Text>
                      <Ionicons name="chevron-forward" size={14} color={colors.muted} />
                    </Pressable>
                    {editMode !== 'all' && <Pressable accessibilityRole="button" hitSlop={6}
                      accessibilityLabel={(editing ? 'Xong ' : 'Sửa ') + group.shopName}
                      onPress={() => setEditMode(editing ? undefined : group.shopId)} style={screen.shopEdit}>
                      <Text style={[screen.shopEditText, editing && screen.activeEdit]}>{editing ? 'Xong' : 'Sửa'}</Text>
                    </Pressable>}
                  </View>

                  {blocked && <Text style={screen.blockedMsg}>Bỏ chọn món tạm hết hàng để thanh toán đơn shop này.</Text>}
                  {group.items.map((item) => {
                    const attributes = Object.values(item.attributes ?? {}).join(', ');
                    const openProduct = () => router.push({ pathname: '/products/[id]', params: { id: item.productId, variantId: item.variantId } });
                    const original = item.originalUnitPrice ?? 0;
                    const confirmRemoval = () => Alert.alert('Xóa khỏi giỏ hàng?', [item.productName, attributes].filter(Boolean).join('\n'), [
                      { text: 'Giữ lại', style: 'cancel' },
                      { text: 'Xóa', style: 'destructive', onPress: () => update({ id: item.variantId, remove: true }) },
                    ]);
                    return (
                      <SwipeCartRow key={item.variantId} style={screen.itemRow} name={item.productName}
                        editing={editing} busy={change.isPending} remove={confirmRemoval}>
                        <CartCheck label={['Chọn ' + item.productName, attributes].filter(Boolean).join(', ')}
                          hiddenLabel checked={item.selected}
                          disabled={change.isPending || (!item.isAvailable && !item.selected)}
                          onPress={() => update({ id: item.variantId, selected: !item.selected })} />
                        <Pressable accessibilityRole="button" accessibilityLabel={'Xem ' + item.productName}
                          onPress={openProduct} style={screen.photoBox}>
                          {item.imageUrl ?
                            <Image source={item.imageUrl} style={StyleSheet.absoluteFill} cachePolicy="memory-disk" contentFit="cover" />
                            : <Ionicons name="image-outline" size={22} color={colors.muted} />}
                        </Pressable>
                        <View style={screen.itemInfo}>
                          <Text numberOfLines={2} onPress={openProduct} style={screen.itemTitle}>{item.productName}</Text>
                          <View style={screen.controls}>
                            {!!attributes && <Text style={screen.variantPill} numberOfLines={2}>{attributes}</Text>}
                            {editing ? (
                              <Pressable accessibilityRole="button" accessibilityLabel={'Xóa ' + item.productName}
                                accessibilityState={{ disabled: change.isPending }} disabled={change.isPending}
                                onPress={confirmRemoval}
                                style={screen.deletePill}>
                                <Ionicons name="trash-outline" size={15} color={colors.red} />
                                <Text style={screen.deletePillText}>Xóa</Text>
                              </Pressable>
                            ) : (
                              <QuantityControl quantity={item.quantity} maximum={item.currentStock} busy={change.isPending}
                                onChange={(quantity) => update({ id: item.variantId, quantity })} />
                            )}
                          </View>
                          {!!item.campaignBadge && <Text style={screen.dealMiniText}>{item.campaignBadge}</Text>}
                          <View style={screen.priceCol}>
                            <Text style={screen.itemPrice}>{vnd(item.unitSellingPrice)}</Text>
                            {original > item.unitSellingPrice && <Text style={screen.itemOriginal}>{vnd(original)}</Text>}
                          </View>
                          {!item.isAvailable && <Text style={styles.error}>{item.unavailableReason || 'Sản phẩm tạm hết hàng.'}</Text>}
                        </View>
                      </SwipeCartRow>
                    );
                  })}
                  <View style={screen.divider} />
                  {vouchers.row(change.isPending, group.shopId)}
                </Animated.View>
              );
            })}
            {cart.isSuccess && !editMode && <CartSuggestions items={items} />}
          </>
        )}
      </ScrollView>

      {!!groups.length && buyer.token && (
        <View style={[screen.bottomDock, { paddingBottom: Math.max(insets.bottom, 6) }]}>
          {vouchers.row(change.isPending)}
          <View style={screen.divider} />
          <View style={screen.checkoutRow}>
            <CartCheck label="Tất cả" checked={wholeCart.checked} disabled={wholeCart.disabled || change.isPending}
              onPress={() => update(...toggleCartSelection(items))} />
            <Pressable accessibilityRole="button" accessibilityLabel="Xem chi tiết tạm tính" disabled={!selectedCount}
              onPress={() => setShowTotal(true)} style={screen.totalCol}>
              <View style={screen.totalLine}>
                <RollingText accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit style={screen.totalAmount}>{vnd(totals.total)}</RollingText>
                {!!selectedCount && <Ionicons name="chevron-up" color={colors.blue} size={13} />}
              </View>
              <Text style={savings ? screen.saving : screen.totalCaption}>{savings ? 'Tiết kiệm ' + vnd(savings) : 'Tạm tính'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={'Mua hàng (' + selectedCount + ')'}
              accessibilityState={{ disabled: !selectedCount || change.isPending }}
              disabled={!selectedCount || change.isPending}
              onPress={() => router.push('/checkout')}
              style={({ pressed }) => [screen.checkoutBtn, (!selectedCount || change.isPending) && styles.dim, pressed && styles.pressed]}>
              <Text style={screen.checkoutBtnText}>Mua hàng ({selectedCount})</Text>
            </Pressable>
          </View>
        </View>
      )}
      {vouchers.sheet}
      {showTotal && !!selectedCount && buyer.token && <PurchaseSheet title="Chi tiết tạm tính" onClose={() => setShowTotal(false)}>
        <OrderBreakdown order={{ goodsSubtotal: totals.subtotal, voucherDiscount: totals.shopDiscount, platformVoucherDiscount: totals.platform?.discount }} />
        <View style={styles.between}><Text style={styles.label}>Tạm tính</Text><Text style={styles.price}>{vnd(totals.total)}</Text></View>
        <Text style={styles.muted}>Phí vận chuyển được tính sau khi chọn địa chỉ nhận hàng.</Text>
        <Button title="Xem kho voucher" tone="quiet" onPress={() => {
          setShowTotal(false);
          router.navigate({ pathname: '/account', params: { section: 'voucher' } });
        }} />
      </PurchaseSheet>}
    </View>
  );
}

const screen = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: colors.paper,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  headerTitle: { flex: 1, marginLeft: 12, color: colors.navy, fontSize: 18, fontWeight: '700' },
  headerCount: { color: colors.muted, fontSize: 15, fontWeight: '500' },
  editBtnText: { color: colors.ink, fontSize: 14, fontWeight: '600', marginRight: 6 },
  scrollBody: { padding: 8, gap: 9, paddingBottom: 24 },
  emptyBox: { backgroundColor: colors.paper, borderRadius: 12, paddingVertical: 12 },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E8F1FF', paddingHorizontal: 11, borderRadius: 8, minHeight: 44, paddingVertical: 8 },
  promoText: { color: '#1D4384', fontSize: 12, flex: 1, lineHeight: 17 },
  promoSaving: { fontWeight: '700' },
  promoAction: { color: colors.blueDeep, fontSize: 12, fontWeight: '600' },
  shopCard: { backgroundColor: colors.paper, borderRadius: 11, overflow: 'hidden' },
  shopHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingRight: 12 },
  shopTitleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40 },
  shopTitle: { color: colors.ink, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  shopEdit: { minHeight: 40, minWidth: 38, alignItems: 'flex-end', justifyContent: 'center' },
  shopEditText: { color: colors.muted, fontSize: 13.5 },
  activeEdit: { color: colors.blueDeep },
  blockedMsg: { color: colors.red, fontSize: 12, paddingHorizontal: 12, paddingBottom: 8, fontWeight: '500' },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 10, paddingTop: 4, paddingBottom: 15 },
  checkControl: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 43, minHeight: 44, paddingLeft: 12, paddingRight: 4 },
  checkBox: { width: 20, height: 20, borderColor: '#A9ADB5', borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
  checkActive: { backgroundColor: colors.blue, borderColor: colors.blue },
  checkLabel: { color: colors.ink, fontSize: 13.5 },
  photoBox: { width: '29%', maxWidth: 116, aspectRatio: 1, borderRadius: 8, marginRight: 9, overflow: 'hidden', backgroundColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  itemInfo: { flex: 1, minWidth: 0, gap: 4 },
  itemTitle: { color: colors.ink, fontSize: 13, lineHeight: 17 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  variantPill: { color: '#474F5F', fontSize: 11.5, lineHeight: 15, flexShrink: 1, maxWidth: '100%',
    backgroundColor: colors.canvas, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 5, overflow: 'hidden' },
  dealMiniText: { color: colors.blueDeep, fontSize: 10.5, fontWeight: '600', alignSelf: 'flex-start', backgroundColor: colors.mist,
    borderWidth: StyleSheet.hairlineWidth, borderColor: '#93C5FD', borderRadius: 3, paddingHorizontal: 4, paddingVertical: 2 },
  priceCol: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 },
  itemPrice: { color: colors.blueDeep, fontSize: 15.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  itemOriginal: { color: colors.muted, fontSize: 11, textDecorationLine: 'line-through' },
  quantityControl: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
  quantityButton: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
  quantityNumber: { minWidth: 28, textAlign: 'center', color: colors.ink, fontSize: 13, fontWeight: '500', paddingHorizontal: 3,
    backgroundColor: colors.canvas, borderRadius: 5, lineHeight: 26, fontVariant: ['tabular-nums'] },
  deletePill: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 38, borderRadius: 6, backgroundColor: colors.blush },
  deletePillText: { color: colors.red, fontSize: 12, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  bottomDock: { backgroundColor: colors.paper, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  checkoutRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 10, paddingTop: 6, gap: 8 },
  totalCol: { flex: 1, alignItems: 'flex-end', gap: 2, justifyContent: 'center', minHeight: 44 },
  totalLine: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  totalCaption: { color: colors.muted, fontSize: 11.5 },
  saving: { color: colors.blueDeep, fontSize: 11.5, textAlign: 'right' },
  totalAmount: { flexShrink: 1, color: colors.blueDeep, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  checkoutBtn: { backgroundColor: colors.blue, minHeight: 46, width: '35%', paddingHorizontal: 4, paddingVertical: 8, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  checkoutBtnText: { color: colors.paper, fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
