import { Redirect, useLocalSearchParams } from 'expo-router';
import { checkoutSessionId, sepayReturn } from '../../../src/sepay';

export default function SepayReturn() {
  const params = useLocalSearchParams<{ checkout?: string; sepay?: string }>();
  const id = checkoutSessionId(params.checkout);
  if (!id) return <Redirect href="/orders" />;
  const result = sepayReturn(params.sepay);
  return <Redirect href={{ pathname: '/payment/[id]', params: result ? { id, sepay: result } : { id } }} />;
}
