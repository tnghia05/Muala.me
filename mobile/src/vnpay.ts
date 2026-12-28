export function vnPayCheckoutUrl(value: unknown): string {
  if (typeof value === 'string') {
    try {
      const url = new URL(value);
      if (url.origin === 'https://sandbox.vnpayment.vn' && url.pathname === '/paymentv2/vpcpay.html'
        && !url.username && !url.password) return url.href;
    } catch {
      // Treat a malformed URL the same as an unexpected gateway.
    }
  }
  throw new Error('Liên kết thanh toán VNPay Sandbox không hợp lệ.');
}
