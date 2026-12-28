import type { Order, OrderStatus } from './api';

export const orderLabels: Record<OrderStatus, string> = {
  PENDING_CONFIRM: 'Chờ xác nhận',
  CONFIRMED: 'Đang chuẩn bị',
  SHIPPING: 'Đang giao',
  COMPLETED: 'Đã giao',
  CANCELLED: 'Đã hủy',
};

export const orderFilters = [
  'Tất cả', orderLabels.PENDING_CONFIRM, orderLabels.CONFIRMED, orderLabels.SHIPPING,
  orderLabels.COMPLETED, orderLabels.CANCELLED, 'Chờ thanh toán', 'Chờ đánh giá',
];

export function awaitingPayment(order: Order) {
  return order.orderStatus !== 'CANCELLED' && order.paymentMethod !== 'COD' && order.paymentStatus === 'UNPAID';
}

export function matchesOrderFilter(order: Order, filter: string) {
  if (filter === 'Tất cả') return true;
  if (filter === 'Chờ thanh toán') return awaitingPayment(order);
  if (filter === 'Chờ đánh giá') {
    return order.orderStatus === 'COMPLETED' && order.paymentMethod !== 'SEPAY_SANDBOX' &&
      order.items.some((item) => !item.isReviewed);
  }
  return !awaitingPayment(order) && orderLabels[order.orderStatus] === filter;
}

const orderDate = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatOrderDate(timestamp?: string | null) {
  const time = timestamp ? Date.parse(timestamp) : NaN;
  return Number.isFinite(time) ? orderDate.format(time) : undefined;
}
