import type { QueryClient } from '@tanstack/react-query';
import type { Cart } from './api';

export function cartWriteScope(accountId?: string) {
  return { id: 'cart:' + accountId };
}

// All cart writers share a mutation scope. A focus/refresh GET can also start
// during a write, so cancel reads again before publishing the server response.
export async function writeCart(client: QueryClient, accountId: string | undefined, write: () => Promise<Cart>) {
  const filter = { queryKey: ['cart', accountId], exact: true };
  const original = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  try {
    const next = await write();
    await client.cancelQueries(filter);
    if (original && client.getQueryCache().find(filter) === original) {
      client.setQueryData(filter.queryKey, next);
    }
    return next;
  } catch (error) {
    void client.invalidateQueries(filter);
    throw error;
  } finally {
    void client.invalidateQueries({ queryKey: ['checkout-cart', accountId] });
  }
}
