export function conversationScope(productId?: string, shopId?: string) {
  if (productId) return 'product.' + productId;
  return shopId ? 'shop.' + shopId : 'platform';
}

export function questionFields(message: string, sessionId: string, shopId?: string, productId?: string) {
  if (productId && !shopId) throw new Error('Chưa tải được gian hàng của sản phẩm. Hãy thử lại.');
  return {
    message, sessionId,
    contextScope: shopId ? 'SHOP_SCOPED' : 'PLATFORM_WIDE',
    ...(shopId ? { shopId } : {}),
    ...(productId ? { productId } : {}),
  };
}
