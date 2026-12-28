import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { MotionPress as Pressable } from '../../src/motion';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError, apiBase, vnd, type Checkout } from '../../src/api';
import { GradientFill } from '../../src/gradient';
import { OrderReceipt, receiptPaper } from '../../src/order-receipt';
import { PaidParcel } from '../../src/paid-parcel';
import { checkoutSessionId, sepayHandoffUrl, sepayPhase, sepayReturn } from '../../src/sepay';
import { useBuyerAction } from '../../src/session';
import { Button, colors, Empty, Loading, Notice, Page, styles, type Icon } from '../../src/ui';

const phaseCopy = {
  paid: { label: 'Thanh toán thành công', icon: 'checkmark-circle-outline', detail: '' },
  confirming: { label: 'Đang xác nhận thanh toán', icon: 'time-outline', detail: 'Muala đang chờ xác nhận từ SePay. Bạn có thể xem đơn và quay lại kiểm tra sau.' },
  pending: { label: 'Chờ thanh toán', icon: 'qr-code-outline', detail: 'Mở mã QR và thanh toán trên SePay. Đóng tab để quay lại đây kiểm tra kết quả.' },
  cancelled: { label: 'Đơn đã bị hủy', icon: 'close-circle-outline', detail: 'Xem tình trạng từng đơn trong Đơn mua.' },
  unavailable: { label: 'Phiên thanh toán chưa khả dụng', icon: 'alert-circle-outline', detail: 'Kiểm tra lại trạng thái phiên hoặc xem chi tiết trong Đơn mua.' },
} satisfies Record<ReturnType<typeof sepayPhase>, { label: string; icon: Icon; detail: string }>;

function stopPolling(error: unknown) {
  return error instanceof ApiError && [401, 403, 404].includes(error.status);
}

export default function SepayPayment() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; sepay?: string; from?: string }>();
  const id = checkoutSessionId(params.id);
  const result = sepayReturn(params.sepay);
  const router = useRouter();
  const client = useQueryClient();
  const buyer = useBuyerAction();
  const focused = useIsFocused();
  const launching = useRef(false);
  const [openedSession, setOpenedSession] = useState<string>();
  const path = '/orders/checkout-sessions/' + id;
  const payment = useQuery({
    queryKey: ['sepay', buyer.accountId, id], enabled: Boolean(id && buyer.token && focused),
    staleTime: 0, retry: false, refetchOnWindowFocus: 'always',
    queryFn: ({ signal }) => api<Checkout>(path + '/sepay', { token: buyer.token, signal }),
    refetchInterval: ({ state }) => {
      if (stopPolling(state.error) || !state.data?.sepayCheckout) return false;
      return state.error ? 10_000 : 4_000;
    },
    refetchIntervalInBackground: false,
  });
  const snapshot = payment.data;
  const phase = snapshot ? sepayPhase(snapshot, result) : undefined;
  const start = useMutation({
    mutationFn: async () => {
      const handoff = await api<{ path: string }>(path + '/sepay-handoff', { token: buyer.token, method: 'POST' });
      const browser = await WebBrowser.openBrowserAsync(sepayHandoffUrl(apiBase, handoff.path), {
        createTask: false, dismissButtonStyle: 'close', toolbarColor: colors.navy,
      });
      if (browser.type !== 'cancel') setOpenedSession(id);
    },
    onSettled: () => {
      launching.current = false;
      if (focused) void payment.refetch({ cancelRefetch: false });
    },
  });

  useEffect(() => {
    if (phase === 'paid' || phase === 'cancelled') {
      void client.invalidateQueries({ queryKey: ['orders', buyer.accountId] });
    }
  }, [buyer.accountId, client, id, phase]);

  const order = snapshot?.orders.find((item) => item.orderStatus !== 'CANCELLED') ?? snapshot?.orders[0];
  function viewOrders() {
    if (params.from === 'orders' && router.canGoBack()) return router.back();
    router.replace(order ? { pathname: '/orders', params: { focusOrder: order.id } } : '/orders');
  }

  function openQr() {
    if (phase !== 'pending' || launching.current || stopPolling(payment.error)) return;
    launching.current = true;
    if (result) router.setParams({ sepay: '' });
    start.mutate();
  }

  if (!id) return <Page><Empty title="Liên kết thanh toán không hợp lệ" icon="link-outline"
    action={<Button title="Về Đơn mua" onPress={viewOrders} />} /></Page>;

  const returnTo = '/payment/' + id + (result ? '?sepay=' + result : '');
  const copy = phase ? phaseCopy[phase] : undefined;

  const paid = phase === 'paid';
  const retryable = phase !== 'paid' && !stopPolling(payment.error);
  const canOpen = phase === 'pending';
  const hint = canOpen && result === 'cancel'
    ? 'Bạn đã đóng trang thanh toán. Mở lại mã QR để tiếp tục với đơn này.'
    : canOpen && result === 'error'
    ? 'Giao dịch chưa hoàn tất. Bạn có thể mở lại mã QR để thử lại.'
    : copy?.detail;

  return <SafeAreaView edges={['left', 'right']} style={screen.page}>
    <Stack.Screen options={{ title: paid ? 'Biên nhận SePay' : 'Thanh toán SePay', headerTitleAlign: 'center',
      headerStyle: { backgroundColor: sky } }} />
    <GradientFill colors={[sky, { offset: '40%', color: receiptPaper }, receiptPaper]} />
    <ScrollView contentContainerStyle={[screen.body, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
      {buyer.loading ? <Loading /> : !buyer.token ? <Empty
        title={buyer.expired ? 'Phiên đăng nhập đã hết hạn' : 'Đăng nhập để xem phiên thanh toán'}
        action={<Button title={buyer.expired ? 'Đăng nhập lại' : 'Đăng nhập'} onPress={() => buyer.requireToken(returnTo)} />} /> : <>
        {payment.isPending && <Loading />}
        <Notice error={payment.error} retry={payment.isError && !snapshot && !stopPolling(payment.error)
          ? () => void payment.refetch() : undefined} />
        {snapshot && copy && <>
          <View style={screen.summary}>
            {paid ? <PaidParcel /> : <View style={screen.symbol}>
              <Ionicons name={copy.icon} size={36} color={phase === 'cancelled' ? colors.red : colors.blueDeep} />
            </View>}
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={screen.heading}>{copy.label}</Text>
            <Text style={screen.amount} adjustsFontSizeToFit numberOfLines={1}>{vnd(snapshot.checkoutSession.totalPayableAmount)}</Text>
            {paid ? <View style={screen.method}>
              <Ionicons name="qr-code-outline" size={15} color="#496383" />
              <Text style={screen.methodLabel}>Chuyển khoản qua SePay</Text>
            </View> : <Text style={screen.hint}>{hint}</Text>}
          </View>
          {canOpen && <>
            <Notice error={start.error} />
            <Button title={openedSession === id || result ? 'Mở lại mã QR SePay' : 'Mở mã QR SePay'} icon="qr-code-outline"
              busy={start.isPending} disabled={stopPolling(payment.error)} onPress={openQr} />
          </>}
          {retryable && <Button title="Kiểm tra trạng thái" icon="refresh-outline" tone={canOpen ? 'quiet' : 'main'}
            onPress={() => void payment.refetch({ cancelRefetch: false })} busy={payment.isFetching} />}
          {snapshot.orders.map((item) => (
            <OrderReceipt key={item.id} order={item} paid={paid} showTotal={snapshot.orders.length > 1} />
          ))}
        </>}
        {paid ? <View style={screen.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Xem đơn mua" onPress={viewOrders}
            style={({ pressed }) => [screen.primary, pressed && styles.pressed]}>
            <GradientFill horizontal colors={['#146CFF', '#1747E1']} />
            <Text style={screen.primaryLabel}>Xem đơn mua</Text>
            <Ionicons name="arrow-forward" color={colors.paper} size={18} />
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.dismissTo('/')}
            style={({ pressed }) => [screen.continue, pressed && styles.pressed]}>
            <Text style={screen.continueLabel}>Tiếp tục mua sắm</Text>
          </Pressable>
        </View> : <Button title="Xem đơn mua" tone="quiet" icon="receipt-outline" onPress={viewOrders} />}
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const sky = '#E1F0FF';
const screen = StyleSheet.create({
  page: { flex: 1, backgroundColor: receiptPaper },
  body: { alignSelf: 'center', width: '100%', maxWidth: 550, gap: 14, paddingHorizontal: 18, paddingTop: 6 },
  summary: { alignItems: 'center', paddingBottom: 6 },
  symbol: { backgroundColor: colors.paper, width: 76, height: 76, borderRadius: 38, alignItems: 'center',
    justifyContent: 'center', marginVertical: 16 },
  heading: { color: '#102750', fontSize: 22, fontWeight: '700', textAlign: 'center', letterSpacing: -.35 },
  amount: { color: '#0A2045', fontSize: 38, fontWeight: '800', textAlign: 'center', letterSpacing: -1,
    fontVariant: ['tabular-nums'], marginTop: 3, maxWidth: '100%' },
  method: { flexDirection: 'row', gap: 7, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  methodLabel: { color: '#496383', fontSize: 14, flexShrink: 1 },
  hint: { color: '#405878', fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 7, maxWidth: 350 },
  actions: { gap: 4, paddingTop: 4 },
  primary: { minHeight: 52, borderRadius: 15, paddingVertical: 12, overflow: 'hidden', backgroundColor: colors.blue,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  primaryLabel: { color: colors.paper, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  continue: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  continueLabel: { color: colors.blueDeep, fontSize: 15, fontWeight: '600' },
});
