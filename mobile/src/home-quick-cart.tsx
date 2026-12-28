import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { api, segment, type Cart, type ItemKey, type Product, type Variant } from './api';
import { cartWriteScope, writeCart } from './cart-update';
import { optionAxes, selectionFor } from './product-options';
import { ProductPicker } from './product-picker';
import { useBuyerAction } from './session';
import { confirmHaptic } from './ui';

// One picker for the whole feed. Opening it never writes to the cart.
export function HomeQuickCart({ item, close, added }: {
  item: Product; close: () => void; added: (quantity: number) => void;
}) {
  const client = useQueryClient();
  const { accountId, requireToken } = useBuyerAction();
  const submitting = useRef(false);
  const detail = useQuery({
    queryKey: ['product', item.id],
    queryFn: ({ signal }) => api<Product>('/catalog/products/' + segment(item.id), { signal }),
    placeholderData: item,
    refetchInterval: 30_000,
  });
  const product = detail.data ?? item;
  const add = useMutation({
    scope: cartWriteScope(accountId),
    mutationFn: ({ token, data }: { token: string; data: ItemKey }) =>
      writeCart(client, accountId, () => api<Cart>('/cart/items', { token, data })),
    onSuccess: (_, request) => {
      added(request.data.quantity);
      confirmHaptic();
    },
    onSettled: () => { submitting.current = false; },
  });

  function confirm(option: Variant, quantity: number) {
    if (submitting.current || quantity < 1 || quantity > option.stock) return;
    const token = requireToken('/products/' + segment(item.id) + '?variantId=' + segment(option.id));
    if (!token) return close();
    submitting.current = true;
    add.mutate({ token, data: { productId: item.id, variantId: option.id, quantity } });
  }

  const picks = product.variants.length === 1 ? selectionFor(optionAxes(product.variants), product.variants[0]) : {};
  return <ProductPicker product={product} selection={{ mode: 'cart', picks, quantity: 1 }}
    close={() => { if (!submitting.current) close(); }} confirm={confirm} pending={add.isPending} error={add.error} />;
}
