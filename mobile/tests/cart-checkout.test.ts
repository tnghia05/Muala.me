import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import type { Cart, CartGroup, Checkout, DealVoucher, ShippingQuote } from '../src/api';
import { canViewSepayReceipt, sepayPhase } from '../src/sepay';
import { cartSelection, toggleCartSelection } from '../src/cart-selection';
import { writeCart } from '../src/cart-update';
import { checkoutTerms, evaluatePlatformVoucher, evaluateVoucher, summarizeCheckout } from '../src/checkout-flow';

const shopCode: DealVoucher = {
  code: 'GLOSSY10', title: 'Giảm 10%', minOrderValue: 249000, discountType: 'PERCENT', discountValue: 10, maxDiscount: 40000,
};

function group(shopId: string, qty: number, price: number): CartGroup {
  const selectedSubtotal = price * qty;
  return {
    shopId, shopName: shopId, selectedWeightGrams: 100 * qty, selectedSubtotal, availableVouchers: [shopCode],
    items: [{
      variantId: shopId + '-variant', productId: shopId + '-product', productName: shopId,
      category: shopId === 'lip' ? 'LIPSTICK' : 'FASHION', selected: true, isAvailable: true,
      quantity: qty, unitSellingPrice: price, currentStock: 10, lineTotal: selectedSubtotal,
    }],
  };
}

function quote(shopId: string): ShippingQuote {
  return {
    shopId, distanceKm: 10, channels: {
      STANDARD: { eligible: true, label: 'SPX', fee: 27000 },
      EXPRESS_2H: { eligible: false, label: 'Hỏa tốc', fee: null },
    },
  };
}

test('cart and checkout agree across shops and missing quotes cannot enable checkout', () => {
  const items = [group('coat', 1, 499000), group('lip', 2, 185000)];
  const codes = { lip: 'glossy10' };
  const cart = summarizeCheckout(items, [], {}, codes);
  assert.equal(cart.total, 832000);
  assert.equal(cart.ready, false);
  const partial = summarizeCheckout(items, [quote('coat')], {}, codes);
  assert.equal(partial.ready, false);
  const checkout = summarizeCheckout(items, [quote('coat'), quote('lip')], { lip: 'EXPRESS_2H' }, codes);
  assert.equal(checkout.ready, true);
  assert.equal(checkout.shippingFee, 54000);
  assert.equal(checkout.shopDiscount, 37000);
  assert.equal(checkout.total, 886000);
  assert.notEqual(checkoutTerms(partial), checkoutTerms(checkout));
});

test('quantity change, expiry and caps affect discount eligibility', () => {
  const cart = summarizeCheckout([group('lip', 1, 185000)], [], {}, { lip: 'GLOSSY10' });
  assert.equal(cart.shopDiscount, 0);
  assert.match(cart.shops[0].voucher!.reason!, /64\.000/);
  assert.equal(evaluateVoucher(shopCode, 555000).discount, 40000);
  assert.equal(evaluateVoucher({ ...shopCode, expiresAt: '2026-12-31' }, 350000, Date.parse('2026-12-31T17:00:00Z')).discount, 0);
});

test('platform voucher uses only qualifying categories after shop discounts', () => {
  const voucher: DealVoucher = { ...shopCode, code: 'LIP', applicableCategories: ['LIPSTICK'] };
  const totals = summarizeCheckout([group('coat', 1, 499000), group('lip', 2, 185000)], [], {}, { lip: 'GLOSSY10' }, voucher);
  assert.deepEqual(totals.platform?.perShop, { lip: 33300 });
  assert.equal(totals.total, 798700);
  assert.equal(evaluatePlatformVoucher({ ...voucher, remainingUses: 0 }, totals.shops.map((s) => s.eligibility)).discount, 0);
});

test('select all removes unavailable selections and leaves other shops purchasable', () => {
  const blocked = group('coat', 1, 499000);
  blocked.items[0].isAvailable = false;
  const valid = group('lip', 2, 185000);
  const items = [...blocked.items, ...valid.items];
  assert.equal(cartSelection(items).checked, 'mixed');
  assert.deepEqual(toggleCartSelection(items), [{ id: 'coat-variant', selected: false }]);
  assert.equal(summarizeCheckout([blocked, valid], [], {}, {}).total, 370000);
});

test('a refresh during deletion cannot repopulate the cart or change another buyer', async () => {
  const client = new QueryClient();
  const key = ['cart', 'buyer'];
  const empty: Cart = { shopGroups: [], selectedGoodsSubtotal: 0, selectedItemCount: 0 };
  const original = { shopGroups: [group('lip', 1, 185000)], selectedItemCount: 1, selectedGoodsSubtotal: 185000 };
  client.setQueryData(key, original);
  client.setQueryData(['cart', 'other'], original);
  let release!: () => void;
  const delayed = new Promise<Cart>((resolve) => { release = () => resolve(original); });
  let refresh!: Promise<unknown>;
  await writeCart(client, 'buyer', async () => {
    refresh = client.prefetchQuery({ queryKey: key, queryFn: () => delayed });
    return empty;
  });
  release();
  await refresh;
  assert.deepEqual(client.getQueryData(key), empty);
  assert.deepEqual(client.getQueryData(['cart', 'other']), original);
  client.clear();
});

test('SePay receipt is available only on paid SePay orders', () => {
  assert.equal(canViewSepayReceipt({ paymentMethod: 'SEPAY_SANDBOX', paymentStatus: 'PAID' }), true);
  assert.equal(canViewSepayReceipt({ paymentMethod: 'SEPAY_SANDBOX', paymentStatus: 'UNPAID' }), false);
  assert.equal(canViewSepayReceipt({ paymentMethod: 'SEPAY_SANDBOX', paymentStatus: 'FAILED' }), false);
  assert.equal(canViewSepayReceipt({ paymentMethod: 'COD', paymentStatus: 'PAID' }), false);
  assert.equal(canViewSepayReceipt({ paymentMethod: 'VNPAY_SANDBOX', paymentStatus: 'PAID' }), false);
});

test('SePay return does not establish payment before server confirmation', () => {
  const session: Checkout = {
    checkoutSession: { id: 'example', paymentMethod: 'SEPAY_SANDBOX', paymentStatus: 'UNPAID', totalPayableAmount: 356000 },
    failedShops: [], paymentUrl: null, orders: [],
  };
  assert.equal(sepayPhase(session, 'success'), 'unavailable');
  session.sepayCheckout = { url: '', fields: {} };
  assert.equal(sepayPhase(session), 'pending');
  assert.equal(sepayPhase(session, 'cancel'), 'pending');
  assert.equal(sepayPhase(session, 'error'), 'pending');
  assert.equal(sepayPhase(session, 'success'), 'confirming');
  session.orders.push({
    id: 'id', orderCode: 'code', checkoutSessionId: 'example', shopName: 'shop', grandTotal: 356000, createdAt: '',
    paymentMethod: 'SEPAY_SANDBOX', paymentStatus: 'UNPAID', orderStatus: 'CANCELLED', shippingChannel: 'STANDARD', items: [],
  });
  assert.equal(sepayPhase(session, 'success'), 'cancelled');
  session.orders[0].orderStatus = 'PENDING_CONFIRM';
  session.checkoutSession.paymentStatus = 'PAID';
  assert.equal(sepayPhase(session, 'cancel'), 'paid');
});
