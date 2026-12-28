import type { Checkout, Order } from './api';

export type SepayReturn = 'success' | 'error' | 'cancel';

export function canViewSepayReceipt(order: Pick<Order, 'paymentMethod' | 'paymentStatus'>) {
  return order.paymentMethod === 'SEPAY_SANDBOX' && order.paymentStatus === 'PAID';
}

export function checkoutSessionId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
    ? value.toLowerCase()
    : undefined;
}

export function sepayReturn(value: unknown): SepayReturn | undefined {
  return value === 'success' || value === 'error' || value === 'cancel' ? value : undefined;
}

export function sepayHandoffUrl(base: string, path: unknown) {
  if (typeof path !== 'string' || !/^\/api\/v1\/orders\/sepay-handoff\/[a-f0-9]{64}$/.test(path)) {
    throw new Error('Liên kết thanh toán không hợp lệ.');
  }
  return new URL(path, base).href;
}

export function sepayPhase(payment: Checkout, result?: SepayReturn) {
  if (payment.checkoutSession.paymentStatus === 'PAID') return 'paid';
  if (payment.orders.some((order) => order.orderStatus === 'CANCELLED')) return 'cancelled';
  if (!payment.sepayCheckout) return 'unavailable';
  if (result === 'success') return 'confirming';
  return 'pending';
}
