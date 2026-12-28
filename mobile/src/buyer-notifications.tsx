import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api, vnd, type Order, type Review } from './api';
import { voucherExpired } from './checkout-flow';
import { showcaseCampaigns, useCampaignShowcase } from './offers';
import { awaitingPayment, orderLabels } from './order-presentation';
import { useBuyer, useLocalList } from './session';
import { Button, Card, Chip, colors, Empty, Loading, Notice, styles, type Icon } from './ui';

const groups = [
  { id: 'all', label: 'Tất cả' },
  { id: 'orders', label: 'Đơn & đánh giá' },
  { id: 'offers', label: 'Ưu đãi' },
] as const;

type NotificationGroup = typeof groups[number]['id'];
type BuyerNotice = {
  id: string; group: Exclude<NotificationGroup, 'all'>; title: string; detail: string;
  icon: Icon; action: string; href?: Href;
};

export function BuyerNotifications({ openVoucherWallet }: { openVoucherWallet: () => void }) {
  const router = useRouter();
  const { token, accountId } = useBuyer();
  const [group, setGroup] = useState<NotificationGroup>('all');
  const read = useLocalList('read-notices', accountId, Infinity);
  const orders = useQuery({
    queryKey: ['orders', accountId],
    queryFn: ({ signal }) => api<Order[]>('/orders/my', { token, signal }),
  });
  const reviews = useQuery({
    queryKey: ['my-reviews', accountId],
    queryFn: ({ signal }) => api<Review[]>('/reviews/my', { token, signal }),
  });
  const showcase = useCampaignShowcase();
  const notices: BuyerNotice[] = (orders.data ?? []).map((order) => {
    const reviewable = order.orderStatus === 'COMPLETED' && order.paymentMethod !== 'SEPAY_SANDBOX' &&
      order.items.some((item) => !item.isReviewed);
    return {
      id: order.id + ':' + order.orderStatus + ':' + order.paymentStatus,
      group: 'orders',
      title: awaitingPayment(order) ? 'Chờ thanh toán' : orderLabels[order.orderStatus],
      detail: order.orderCode + ' · ' + order.shopName + (order.paymentStatus === 'PAID' ? ' · Đã thanh toán' : ''),
      icon: 'receipt-outline', action: reviewable ? 'Xem đơn để đánh giá' : 'Xem đơn này',
      href: { pathname: '/orders', params: { focusOrder: order.id } },
    };
  });
  for (const review of (reviews.data ?? []).filter((item) => item.aiSummary?.status === 'COMPLETED').slice(0, 3)) {
    if (!review.productId) continue;
    const aspects = review.aiSummary?.aspects?.length ?? 0;
    notices.push({
      id: 'review:' + review.id + ':' + (review.revision ?? 1),
      group: 'orders', title: 'Đã phân tích đánh giá của bạn',
      detail: aspects > 0 ? 'Đã ghi nhận ' + aspects + ' khía cạnh trong nhận xét.' : 'Tóm tắt đánh giá đã được cập nhật.',
      icon: 'chatbox-ellipses-outline', action: 'Xem sản phẩm', href: { pathname: '/products/[id]', params: { id: review.productId } },
    });
  }
  for (const campaign of showcaseCampaigns(showcase.data).slice(0, 3)) {
    notices.push({
      id: 'campaign:' + campaign.slug, group: 'offers', title: campaign.name,
      detail: campaign.subtitle || campaign.description, icon: 'flash-outline', action: 'Xem chương trình',
      href: { pathname: '/campaigns/[slug]', params: { slug: campaign.slug } },
    });
  }
  for (const voucher of (showcase.data?.platformVouchers ?? []).filter((item) => item.isActive !== false &&
    !voucherExpired(item, Date.now(), true)).slice(0, 3)) {
    notices.push({
      id: 'platform-voucher:' + (voucher.id ?? voucher.code), group: 'offers',
      title: voucher.code + ' · ' + voucher.title, detail: 'Đơn tối thiểu ' + vnd(voucher.minOrderValue),
      icon: 'ticket-outline', action: 'Mở kho voucher',
    });
  }

  const seen = new Set(read.items);
  const unread = read.ready ? notices.filter((notice) => !seen.has(notice.id)) : [];
  const visible = group === 'all' ? notices : notices.filter((notice) => notice.group === group);
  const pending = group === 'all' ? orders.isPending || reviews.isPending || showcase.isPending
    : group === 'orders' ? orders.isPending || reviews.isPending : showcase.isPending;
  const error = group === 'all' ? orders.error ?? reviews.error ?? showcase.error
    : group === 'orders' ? orders.error ?? reviews.error : showcase.error;

  return <>
    <View style={styles.wrap}>
      {groups.map(({ id, label }) => <Chip key={id} label={label} active={group === id} onPress={() => setGroup(id)} />)}
    </View>
    {!!unread.length && <View style={styles.between}>
      <Text style={[styles.muted, styles.flex]}>{unread.length} chưa đọc</Text>
      <Button title="Đánh dấu tất cả đã đọc" tone="quiet" onPress={() => read.remember(unread.map(({ id }) => id))} />
    </View>}
    {pending && !visible.length && <Loading />}
    <Notice error={error} retry={error ? () => {
      if (orders.isError) void orders.refetch();
      if (reviews.isError) void reviews.refetch();
      if (showcase.isError) void showcase.refetch();
    } : undefined} />
    {!pending && !error && !visible.length && <Empty title="Chưa có thông báo" icon="notifications-outline" />}
    {visible.map((notice) => <Card key={notice.id}>
      <View style={styles.row}>
        <View style={visual.icon}><Ionicons name={notice.icon} size={19} color={colors.blueDeep} /></View>
        <View style={styles.flex}>
          <Text style={styles.label}>{read.ready && !seen.has(notice.id) ? 'Mới · ' : ''}{notice.title}</Text>
          {!!notice.detail && <Text style={styles.muted}>{notice.detail}</Text>}
        </View>
      </View>
      <Button title={notice.action} tone="quiet" onPress={() => {
        if (read.ready) read.remember([notice.id]);
        if (notice.href) router.navigate(notice.href);
        else openVoucherWallet();
      }} />
    </Card>)}
  </>;
}

const visual = StyleSheet.create({
  icon: { width: 38, height: 38, backgroundColor: colors.mist, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
