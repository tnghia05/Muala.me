import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { vnd, type Order } from './api';
import { formatOrderDate, orderLabels } from './order-presentation';
import { colors } from './ui';

export const receiptPaper = '#F3F7FD';

function ReceiptRow({ name, value, discount = false }: { name: string; value: string; discount?: boolean }) {
  return <View style={ticket.row}>
    <Text style={ticket.key}>{name}</Text>
    <Text selectable style={[ticket.value, discount && ticket.discount]}>{value}</Text>
  </View>;
}

export function OrderReceipt({ order, showTotal, paid }: { order: Order; showTotal: boolean; paid: boolean }) {
  const placed = formatOrderDate(order.createdAt);
  const cancelled = order.orderStatus === 'CANCELLED';
  const status = order.orderStatus === 'PENDING_CONFIRM' ? 'Chờ shop xác nhận' : orderLabels[order.orderStatus];
  return <View style={ticket.paper}>
    <View style={ticket.shop}>
      <Ionicons name="storefront-outline" size={18} color={colors.blueDeep} />
      <Text style={ticket.shopName}>{order.shopName}</Text>
    </View>
    {order.items.map((item) => {
      const variant = Object.values(item.attributes ?? {}).filter(Boolean).join(' · ');
      return <View key={item.orderItemId} style={ticket.item}>
        <View style={ticket.photo}>
          {item.imageUrl
            ? <Image source={item.imageUrl} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            : <Ionicons name="bag-handle-outline" size={24} color={colors.blue} />}
        </View>
        <View style={ticket.product}>
          <Text style={ticket.productName}>{item.productName}</Text>
          <Text style={ticket.variant}>{variant ? variant + '   × ' + item.quantity : 'Số lượng ' + item.quantity}</Text>
        </View>
      </View>;
    })}
    <View style={ticket.tear} accessible={false}>
      <View style={ticket.notch} />
      <View style={ticket.rule}>
        <Svg width="100%" height={2}>
          <Line x1="0" x2="100%" y1="1" y2="1" stroke="#CCD9EB" strokeDasharray="5 4" />
        </Svg>
      </View>
      <View style={ticket.notch} />
    </View>
    <View style={ticket.details}>
      <ReceiptRow name="Mã đơn hàng" value={order.orderCode} />
      {placed && <ReceiptRow name="Thời gian đặt" value={placed} />}
      {typeof order.goodsSubtotal === 'number' && <ReceiptRow name="Tiền hàng" value={vnd(order.goodsSubtotal)} />}
      {typeof order.shippingFee === 'number' && <ReceiptRow name="Phí vận chuyển" value={vnd(order.shippingFee)} />}
      {!!order.voucherDiscount && <ReceiptRow name="Voucher của shop" value={vnd(-order.voucherDiscount)} discount />}
      {!!order.platformVoucherDiscount && <ReceiptRow name="Voucher toàn sàn" value={vnd(-order.platformVoucherDiscount)} discount />}
      {showTotal && <ReceiptRow name="Tổng đơn" value={vnd(order.grandTotal)} />}
    </View>
    {(paid || cancelled) && <View style={ticket.status}>
      <Ionicons name={cancelled ? 'close-circle-outline' : order.orderStatus === 'PENDING_CONFIRM' ? 'time-outline' : 'cube-outline'}
        color={cancelled ? colors.red : colors.blueDeep} size={18} />
      <Text style={[ticket.statusText, cancelled && ticket.cancelled]}>{status}</Text>
    </View>}
  </View>;
}

const ticket = StyleSheet.create({
  paper: { backgroundColor: colors.paper, borderRadius: 21, paddingTop: 18, paddingBottom: 17,
    boxShadow: '0px 6px 22px rgba(32, 71, 144, 0.08)' },
  shop: { marginHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center' },
  shopName: { flex: 1, fontWeight: '700', fontSize: 15, color: '#10264A' },
  item: { marginHorizontal: 18, marginTop: 14, flexDirection: 'row', gap: 12, alignItems: 'center' },
  photo: { width: 66, height: 70, backgroundColor: colors.mist, alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, overflow: 'hidden' },
  product: { flex: 1, gap: 5 },
  productName: { fontSize: 14, fontWeight: '500', color: '#243858', lineHeight: 19 },
  variant: { color: '#5C6E8B', fontSize: 13, lineHeight: 18 },
  tear: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -9, marginVertical: 6, gap: 7, overflow: 'hidden' },
  notch: { borderRadius: 9, width: 18, height: 18, backgroundColor: receiptPaper },
  rule: { flex: 1 },
  details: { paddingHorizontal: 18, gap: 9 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 },
  key: { fontSize: 14, color: '#60708B' },
  value: { color: '#152748', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'right', marginLeft: 'auto' },
  discount: { color: '#00765D' },
  status: { marginHorizontal: 18, marginTop: 14, borderTopWidth: 1, borderColor: '#E9EFF8', paddingTop: 13,
    flexDirection: 'row', gap: 7, alignItems: 'center' },
  statusText: { flex: 1, color: colors.blueDeep, fontWeight: '600', fontSize: 14 },
  cancelled: { color: colors.red },
});
