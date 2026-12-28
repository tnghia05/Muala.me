import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable } from '../../src/motion';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, segment, webAsset, type Address, type Cart, type Order, type Product, type Profile } from '../../src/api';
import { AddressFields, blankAddress, validAddress } from '../../src/address';
import { BuyerNotifications } from '../../src/buyer-notifications';
import { GradientFill } from '../../src/gradient';
import { AccountBackdrop, AvatarHalo, CampaignBackdrop, accountCanvas, accountSky } from '../../src/account-backdrop';
import { showcaseCampaigns, useCampaignShowcase, VoucherWallet, type Shop } from '../../src/offers';
import { ShopAvatar } from '../../src/shop-display';
import { awaitingPayment, matchesOrderFilter, orderLabels } from '../../src/order-presentation';
import { useBuyerAction, useLocalList } from '../../src/session';
import { Button, Card, Chip, colors, Empty, Field, IconButton, Loading, Notice, Page, ProductCard, SectionLabel, styles, type Icon } from '../../src/ui';

const accountPanels = {
  profile: { title: 'Hồ sơ cá nhân', icon: 'id-card-outline' },
  addresses: { title: 'Sổ địa chỉ', icon: 'location-outline' },
  security: { title: 'Bảo mật tài khoản', icon: 'lock-closed-outline' },
  saved: { title: 'Sản phẩm đã lưu', icon: 'heart-outline' },
  following: { title: 'Shop đã theo dõi', icon: 'storefront-outline' },
  recent: { title: 'Đã xem gần đây', icon: 'time-outline' },
  voucher: { title: 'Kho voucher', icon: 'ticket-outline' },
  notifications: { title: 'Thông báo', icon: 'notifications-outline' },
} satisfies Record<string, { title: string; icon: Icon }>;

type Panel = keyof typeof accountPanels;

const tones = {
  blue:   { tint: '#DFECFF', ink: '#205DEA', detail: '#214BA8' },
  violet: { tint: '#EBE5FF', ink: '#7146DF', detail: '#5632BB' },
  mint:   { tint: '#D6F6EF', ink: '#008B78', detail: '#05675F' },
  gold:   { tint: '#FFF0D5', ink: '#EB8700', detail: '#95500B' },
  rose:   { tint: '#FFE5ED', ink: '#E4356A', detail: '#AE2850' },
};
type Tone = keyof typeof tones;

const orderShortcuts = [
  { label: 'Chờ xác nhận', filter: orderLabels.PENDING_CONFIRM, icon: 'wallet', tone: 'blue' },
  { label: 'Chờ lấy hàng', filter: orderLabels.CONFIRMED, icon: 'cube', tone: 'violet' },
  { label: 'Chờ giao hàng', filter: orderLabels.SHIPPING, icon: 'car-sport', tone: 'mint' },
  { label: 'Đánh giá', filter: 'Chờ đánh giá', icon: 'star', tone: 'gold' },
] satisfies { label: string; filter: string; icon: Icon; tone: Tone }[];

const settingsPanels = [
  { target: 'profile', tone: 'blue' },
  { target: 'addresses', tone: 'mint' },
  { target: 'security', tone: 'violet' },
] as const;

function UtilityTile({ name, detail, icon, tone, onPress }: {
  name: string; detail: string; icon: Icon; tone: Tone; onPress: () => void;
}) {
  const { tint, ink, detail: textColor } = tones[tone];
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[a.utilCol, { backgroundColor: tint }]}>
      <Ionicons name={icon} size={23} color={ink} />
      <Text style={a.utilName}>{name}</Text>
      <Text style={[a.utilSub, { color: textColor }]} numberOfLines={2}>{detail}</Text>
    </Pressable>
  );
}

const genders = [
  { value: null, label: 'Không chọn' },
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'OTHER', label: 'Khác' },
] as const;

type ProfileDraft = {
  fullName: string; phone: string; avatarUrl: string; dateOfBirth: string; gender: Profile['gender'];
};

export default function Account() {
  const buyer = useBuyerAction();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const panel = Object.keys(accountPanels).find((key) => key === section) as Panel | undefined;
  if (buyer.loading) return <SafeAreaView style={styles.page}><Loading /></SafeAreaView>;
  return <AccountContent key={buyer.accountId ?? 'guest'} panel={panel} />;
}

function AccountContent({ panel }: { panel?: Panel }) {
  const router = useRouter();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const buyer = useBuyerAction();
  const client = useQueryClient();
  const goBack = useCallback(() => router.setParams({ section: '' }), [router]);

  useFocusEffect(useCallback(() => {
    if (!panel) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => back.remove();
  }, [goBack, panel]));

  const [profileDraft, setProfileDraft] = useState<ProfileDraft>();
  const [addressDraft, setAddressDraft] = useState<{ index?: number; value: Address }>();
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '' });
  const [feedback, setFeedback] = useState('');
  const [logoutError, setLogoutError] = useState<unknown>(null);

  const profileKey = ['profile', buyer.accountId];
  const profile = useQuery({
    queryKey: profileKey,
    enabled: Boolean(buyer.token),
    queryFn: ({ signal }) => api<Profile>('/auth/me', { token: buyer.token, signal }),
  });
  const orders = useQuery({
    queryKey: ['orders', buyer.accountId],
    enabled: Boolean(buyer.token && focused && !panel),
    queryFn: ({ signal }) => api<Order[]>('/orders/my', { token: buyer.token, signal }),
  });
  const cart = useQuery({
    queryKey: ['cart', buyer.accountId],
    enabled: Boolean(buyer.token && focused && !panel),
    queryFn: ({ signal }) => api<Cart>('/cart', { token: buyer.token, signal }),
    staleTime: 30_000,
  });
  const showcase = useCampaignShowcase(focused && !panel);
  const featuredCampaign = showcaseCampaigns(showcase.data)[0];

  const cartCount = cart.data?.shopGroups.reduce(
    (sum, g) => sum + g.items.reduce((sub, i) => sub + i.quantity, 0),
    0,
  ) ?? 0;

  const data = profile.data;
  const favorites = useLocalList('favorites', buyer.accountId);
  const recent = useLocalList('recent', buyer.accountId);
  const followed = useLocalList('followed-shops', buyer.accountId, Infinity);
  const shopQueries = useQueries({
    queries: (panel === 'following' && buyer.token ? followed.items : []).map((id) => ({
      queryKey: ['shop', id],
      queryFn: ({ signal }: { signal: AbortSignal }) => api<Shop>('/catalog/shops/' + segment(id), { signal }),
      staleTime: 60_000,
    })),
  });
  const browseList = panel === 'recent' ? recent : favorites;
  const browseIds = panel === 'saved' || panel === 'recent' ? browseList.items : [];
  const productQueries = useQueries({
    queries: browseIds.map((id) => ({
      queryKey: ['product', id],
      queryFn: ({ signal }) => api<Product>('/catalog/products/' + segment(id), { signal }),
    })),
  });

  const update = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: 'POST' | 'PATCH' | 'DELETE'; body?: unknown }) =>
      api<Profile | { updated: boolean }>(path, { token: buyer.token, method, data: body }),
    onSuccess: (next) => {
      if ('id' in next) client.setQueryData(profileKey, next);
      setAddressDraft(undefined);
      setProfileDraft(undefined);
      setPassword({ currentPassword: '', newPassword: '' });
      setFeedback('Đã cập nhật.');
    },
  });

  function navigatePanel(next: Panel) {
    if (next !== 'recent' && !buyer.requireToken('/account?section=' + next)) return;
    setFeedback('');
    update.reset();
    router.setParams({ section: next });
  }

  function showOrders(status: string, focusOrder = '') {
    router.push({ pathname: '/orders', params: { status, focusOrder } });
  }

  function editAddress(index?: number) {
    setAddressDraft({
      index,
      value: index === undefined
        ? { ...blankAddress, recipientName: data?.fullName ?? '' }
        : { ...(data?.addresses?.[index] ?? blankAddress) },
    });
  }

  const fields = profileDraft ?? {
    fullName: data?.fullName ?? '',
    phone: data?.phone ?? '',
    avatarUrl: data?.avatarUrl ?? '',
    dateOfBirth: data?.dateOfBirth ?? '',
    gender: data?.gender ?? null,
  };

  if (!panel) {
    const orderList = orders.data ?? [];
    const pendingPayCount = orderList.filter(awaitingPayment).length;
    const activeShipment = orderList.find((o) => matchesOrderFilter(o, orderLabels.SHIPPING));

    return (
      <View style={a.page}>
        <StatusBar style="light" />
        <View pointerEvents="none" style={{ height: Math.max(insets.top, 8) }}>
          <GradientFill horizontal colors={accountSky} />
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
          <View style={a.blueHeader}>
            <AccountBackdrop />
            <View style={a.profileRow}>
              <Pressable
                onPress={() => navigatePanel('profile')}
                style={({ pressed }) => [a.profileLeft, pressed && styles.pressed]}
              >
                <AvatarHalo />
                <View style={a.avatarCircle}>
                  {data?.avatarUrl ? (
                    <Image source={data.avatarUrl} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                  ) : (
                    <Ionicons name="person" size={26} color={colors.blueDeep} />
                  )}
                </View>
                <View style={styles.flex}>
                  <View style={a.nameLine}>
                    <Text numberOfLines={1} style={a.userName}>
                      {buyer.token ? (data?.fullName || 'Thành viên MIXI') : 'Đăng nhập'}
                    </Text>
                    <View style={a.memberPill}>
                      <Text style={a.memberPillText}>{buyer.token ? 'Thành viên ›' : 'Đăng ký ›'}</Text>
                    </View>
                  </View>
                  <Text numberOfLines={1} style={a.followLine}>
                    {favorites.items.length} Đã thích  ·  {recent.items.length} Đã xem
                  </Text>
                </View>
              </Pressable>

              <View style={a.headerIcons}>
                <Pressable onPress={() => navigatePanel('profile')} hitSlop={8}>
                  <Ionicons name="settings-outline" size={22} color={colors.paper} />
                </Pressable>
                <Pressable onPress={() => router.push('/cart')} style={a.cartIconWrap} hitSlop={8}>
                  <Ionicons name="cart-outline" size={23} color={colors.paper} />
                  {cartCount > 0 && <Text style={a.cartBadge}>{cartCount > 99 ? '99+' : cartCount}</Text>}
                </Pressable>
                <Pressable onPress={() => router.navigate('/ai')} hitSlop={8}>
                  <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.paper} />
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={() => router.navigate('/mall')}
              style={({ pressed }) => [a.vipBanner, pressed && styles.pressed]}
            >
              <GradientFill horizontal colors={['#FFE4A2', '#FFF7DC', '#FFFCF3', '#FFE3A1']} />
              <View style={a.vipPill}>
                <Ionicons name="ribbon" size={12} color={colors.paper} />
                <Text style={a.vipPillText}>VIP</Text>
              </View>
              <Text numberOfLines={1} style={a.vipCopy}>
                MIXI VIP: Freeship đơn 99K & Lọc review AI minh bạch
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.blueDeep} />
            </Pressable>
          </View>

          <View style={a.cardsBody}>
            <View style={a.sectionCard}>
              <GradientFill colors={['#E3EFFF', '#FBFDFF', '#F6F9FF']} />
              <View style={a.cardHeader}>
                <Text style={a.cardTitle}>Đơn mua</Text>
                <Pressable onPress={() => showOrders('Tất cả')} style={styles.row}>
                  <Text style={a.historyLink}>Xem lịch sử mua hàng</Text>
                  <Ionicons name="chevron-forward" size={15} color={tones.blue.ink} />
                </Pressable>
              </View>

              <View style={a.fourCols}>
                {orderShortcuts.map(({ label, filter, icon, tone }) => {
                  const count = orderList.filter((o) => matchesOrderFilter(o, filter)).length;
                  return (
                    <Pressable
                      key={filter}
                      onPress={() => showOrders(filter)}
                      style={({ pressed }) => [a.statusCol, pressed && styles.pressed]}
                    >
                      <View style={[a.statusIconWrap, { backgroundColor: tones[tone].tint }]}>
                        <Ionicons name={icon} size={22} color={tones[tone].ink} />
                        {count > 0 && <Text style={a.statusCount}>{count > 99 ? '99+' : count}</Text>}
                      </View>
                      <Text numberOfLines={2} style={a.statusLabel}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {pendingPayCount > 0 && (
                <Pressable row onPress={() => showOrders('Chờ thanh toán')} style={[a.subRow, a.paymentRow]}>
                  <Ionicons name="card" size={18} color="#CF690A" />
                  <Text style={a.subRowTitle}>Đơn chờ thanh toán</Text>
                  <Text style={[a.subRowAccent, { color: tones.gold.detail }]}>{pendingPayCount} đơn cần xử lý</Text>
                  <Ionicons name="chevron-forward" size={15} color={tones.gold.detail} />
                </Pressable>
              )}

              {activeShipment && (
                <Pressable row onPress={() => showOrders('Tất cả', activeShipment.id)} style={[a.subRow, { backgroundColor: tones.mint.tint }]}>
                  <Ionicons name="navigate-circle" size={18} color={tones.mint.ink} />
                  <Text style={a.subRowTitle} numberOfLines={1}>Đang giao · {activeShipment.shopName}</Text>
                  <Text style={[a.subRowAccent, { color: tones.mint.detail }]}>Theo dõi</Text>
                  <Ionicons name="chevron-forward" size={15} color={tones.mint.detail} />
                </Pressable>
              )}
            </View>

            <View style={[a.sectionCard, a.campaign]}>
              <GradientFill horizontal colors={['#104DCE', '#323AD4', '#6230C9']} />
              <CampaignBackdrop />
              <View style={a.campaignHeading}>
                <Ionicons name="flash" size={17} color="#FFE16A" />
                <Text style={[a.cardTitle, a.campaignTitle]}>Siêu Hội 12.12 MIXI</Text>
              </View>
              <View style={a.fourCols}>
                <Pressable
                  onPress={() => featuredCampaign
                    ? router.push({ pathname: '/campaigns/[slug]', params: { slug: featuredCampaign.slug } })
                    : router.navigate('/mall')}
                  style={a.circleCol}
                >
                  <View style={a.circleBadge}>
                    <Image source={webAsset('/tiki-ui/meta-shortcut-sale.png')} style={a.circleImg} contentFit="cover" cachePolicy="memory-disk" />
                  </View>
                  <Text style={a.circleLabel} numberOfLines={1}>Trang Chính</Text>
                </Pressable>
                <Pressable onPress={() => router.navigate('/mall')} style={a.circleCol}>
                  <View style={a.circleBadge}>
                    <Image source={webAsset('/tiki-ui/meta-shortcut-beauty.png')} style={a.circleImg} contentFit="cover" cachePolicy="memory-disk" />
                  </View>
                  <Text style={a.circleLabel} numberOfLines={1}>MIXI Mall</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/try-on')} style={a.circleCol}>
                  <View style={a.circleBadge}>
                    <Image source={webAsset('/tiki-ui/meta-shortcut-tryon.png')} style={a.circleImg} contentFit="cover" cachePolicy="memory-disk" />
                  </View>
                  <Text style={a.circleLabel} numberOfLines={1}>Thử Đồ AI</Text>
                </Pressable>
                <Pressable onPress={() => navigatePanel('voucher')} style={a.circleCol}>
                  <View style={a.circleBadge}>
                    <Image source={webAsset('/tiki-ui/meta-shortcut-voucher.png')} style={a.circleImg} contentFit="cover" cachePolicy="memory-disk" />
                  </View>
                  <Text style={a.circleLabel} numberOfLines={1}>Săn Voucher</Text>
                </Pressable>
              </View>
            </View>

            <View style={[a.sectionCard, a.utilities]}>
              <GradientFill horizontal colors={['#F6F9FF', '#FCFCFF', '#F1EFFF']} />
              <Text style={a.cardTitle}>Tiện ích của tôi</Text>
              <View style={a.fourCols}>
                <UtilityTile name="Kho Voucher" detail="Mã của shop và MIXI" icon="ticket" tone="blue"
                  onPress={() => navigatePanel('voucher')} />
                <UtilityTile name="Đã thích" detail={`${favorites.items.length} sản phẩm`} icon="heart" tone="rose"
                  onPress={() => navigatePanel('saved')} />
                <UtilityTile name="Đã xem" detail={`${recent.items.length} món gần đây`} icon="time" tone="gold"
                  onPress={() => navigatePanel('recent')} />
                <UtilityTile name="Bàn cân AI" detail="So sánh SP" icon="git-compare" tone="mint"
                  onPress={() => router.push('/compare')} />
              </View>
              <Pressable row accessibilityRole="button" onPress={() => navigatePanel('following')}
                style={({ pressed }) => [a.menuRow, pressed && styles.pressed]}>
                <View style={[a.menuIcon, { backgroundColor: tones.blue.tint }]}>
                  <Ionicons name={accountPanels.following.icon} size={18} color={tones.blue.ink} />
                </View>
                <Text style={a.menuText}>{accountPanels.following.title}</Text>
                {!!buyer.token && followed.ready && <Text style={a.historyLink}>{followed.items.length} shop</Text>}
                <Ionicons name="chevron-forward" size={16} color="#677CA5" />
              </Pressable>
            </View>

            <View style={a.sectionCard}>
              <GradientFill horizontal colors={['#E6EFFF', '#F6F9FF', '#EEECFF']} />
              <Text style={a.cardTitle}>Thiết lập tài khoản</Text>
              {settingsPanels.map(({ target, tone }) => (
                <Pressable
                  key={target}
                  row onPress={() => navigatePanel(target)}
                  style={({ pressed }) => [a.menuRow, pressed && styles.pressed]}
                >
                  <View style={[a.menuIcon, { backgroundColor: tones[tone].tint }]}>
                    <Ionicons name={accountPanels[target].icon} size={18} color={tones[tone].ink} />
                  </View>
                  <Text style={a.menuText}>{accountPanels[target].title}</Text>
                  <Ionicons name="chevron-forward" size={16} color="#677CA5" />
                </Pressable>
              ))}
            </View>

            <Notice error={profile.error ?? orders.error ?? logoutError} />

            {buyer.token && (
              <Button
                title="Đăng xuất tài khoản"
                icon="log-out-outline"
                tone="danger"
                onPress={() => void buyer.setSession(null).catch(setLogoutError)}
              />
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  /* Sub-panels (Profile / Addresses / Security / Saved / Recent / Voucher Wallet / Notifications) */
  const title = accountPanels[panel].title;
  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <StatusBar style="dark" />
      <Page key={panel}>
        <View style={a.panelHeader}>
          <IconButton icon="arrow-back-outline" label="Quay lại Tài khoản" onPress={goBack} />
          <Text accessibilityRole="header" style={[styles.sectionTitle, styles.flex]}>{title}</Text>
        </View>
        {!buyer.token && panel !== 'recent' ? (
          <Empty
            icon={accountPanels[panel].icon}
            title="Đăng nhập để tiếp tục"
            action={<Button title="Đăng nhập" onPress={() => buyer.requireToken('/account?section=' + panel)} />}
          />
        ) : (
          <>
            <Notice error={profile.error ?? update.error} retry={profile.isError ? () => void profile.refetch() : undefined} />
            {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.success}>{feedback}</Text>}
            {(panel === 'profile' || panel === 'addresses') && profile.isPending && <Loading />}
            {panel === 'profile' && data && (
              <Card>
                <Field label="Họ và tên" value={fields.fullName} onChangeText={(fullName) => setProfileDraft({ ...fields, fullName })} />
                <Field label="Số điện thoại" value={fields.phone} keyboardType="phone-pad" onChangeText={(phone) => setProfileDraft({ ...fields, phone })} />
                <Field label="Liên kết ảnh đại diện" value={fields.avatarUrl} onChangeText={(avatarUrl) => setProfileDraft({ ...fields, avatarUrl })} />
                <Field label="Ngày sinh" placeholder="YYYY-MM-DD" value={fields.dateOfBirth} onChangeText={(dateOfBirth) => setProfileDraft({ ...fields, dateOfBirth })} />
                <Text style={styles.label}>Giới tính</Text>
                <View style={styles.wrap}>
                  {genders.map(({ value, label }) => (
                    <Chip key={label} label={label} active={fields.gender === value} onPress={() => setProfileDraft({ ...fields, gender: value })} />
                  ))}
                </View>
                <Button
                  title="Lưu hồ sơ"
                  onPress={() => update.mutate({
                    path: '/auth/profile',
                    method: 'PATCH',
                    body: {
                      fullName: fields.fullName.trim(),
                      phone: fields.phone.trim() || null,
                      avatarUrl: fields.avatarUrl.trim() || null,
                      gender: fields.gender,
                      dateOfBirth: fields.dateOfBirth.trim() || null,
                    },
                  })}
                  busy={update.isPending}
                  disabled={!profileDraft || !fields.fullName.trim()}
                />
              </Card>
            )}
            {panel === 'addresses' && (
              <>
                {profile.isSuccess && !data?.addresses?.length && !addressDraft && (
                  <Empty title="Chưa có địa chỉ nhận hàng" icon="location-outline" />
                )}
                {(data?.addresses ?? []).map((address, index) => (
                  <Card key={index}>
                    <View style={styles.between}>
                      <View style={styles.flex}><SectionLabel icon="location-outline" title={address.recipientName} /></View>
                      {address.isDefault && <Text style={a.defaultBadge}>Mặc định</Text>}
                    </View>
                    <Text style={styles.text}>{address.phone} · {address.addressLine}</Text>
                    <View style={styles.wrap}>
                      <Button title="Sửa" tone="quiet" onPress={() => editAddress(index)} disabled={update.isPending} />
                      {!address.isDefault && (
                        <Button
                          title="Đặt mặc định"
                          tone="quiet"
                          disabled={update.isPending}
                          onPress={() => update.mutate({ path: '/auth/addresses/' + index, method: 'PATCH', body: { isDefault: true } })}
                        />
                      )}
                      <Button
                        title="Xóa"
                        tone="danger"
                        disabled={update.isPending}
                        onPress={() => Alert.alert('Xóa địa chỉ này?', address.addressLine, [
                          { text: 'Quay lại', style: 'cancel' },
                          { text: 'Xóa địa chỉ', style: 'destructive', onPress: () => update.mutate({ path: '/auth/addresses/' + index, method: 'DELETE' }) },
                        ])}
                      />
                    </View>
                  </Card>
                ))}
                {addressDraft ? (
                  <Card>
                    <AddressFields value={addressDraft.value} onChange={(value) => setAddressDraft({ ...addressDraft, value })} />
                    <View style={styles.between}>
                      <Text style={styles.label}>Đặt làm mặc định</Text>
                      <Switch
                        value={Boolean(addressDraft.value.isDefault)}
                        onValueChange={(isDefault) => setAddressDraft({ ...addressDraft, value: { ...addressDraft.value, isDefault } })}
                      />
                    </View>
                    <Button
                      title="Lưu địa chỉ"
                      busy={update.isPending}
                      disabled={!validAddress(addressDraft.value)}
                      onPress={() => update.mutate({
                        path: '/auth/addresses' + (addressDraft.index === undefined ? '' : '/' + addressDraft.index),
                        method: addressDraft.index === undefined ? 'POST' : 'PATCH',
                        body: addressDraft.value,
                      })}
                    />
                    <Button title="Đóng" tone="quiet" onPress={() => setAddressDraft(undefined)} disabled={update.isPending} />
                  </Card>
                ) : (
                  <Button title="Thêm địa chỉ mới" icon="add" onPress={() => editAddress()} />
                )}
              </>
            )}
            {panel === 'security' && (
              <Card>
                <Field label="Mật khẩu hiện tại" secureTextEntry value={password.currentPassword} onChangeText={(currentPassword) => setPassword({ ...password, currentPassword })} />
                <Field label="Mật khẩu mới" secureTextEntry value={password.newPassword} onChangeText={(newPassword) => setPassword({ ...password, newPassword })} />
                <Button
                  title="Đổi mật khẩu"
                  busy={update.isPending}
                  disabled={!password.currentPassword || password.newPassword.length < 6}
                  onPress={() => update.mutate({ path: '/auth/change-password', method: 'POST', body: password })}
                />
              </Card>
            )}
            {panel === 'voucher' && <VoucherWallet />}
            {panel === 'following' && <>
              {!followed.ready ? <Loading /> : !followed.items.length
                ? <Empty title="Chưa theo dõi Shop nào" icon="storefront-outline"
                    action={<Button title="Khám phá sản phẩm" onPress={() => router.navigate('/')} />} />
                : <Text style={styles.muted}>Danh sách được lưu trên thiết bị này.</Text>}
              {shopQueries.map(({ data: shop, error, refetch }, index) =>
                <Card key={followed.items[index]}>
                  {shop ? <Pressable accessibilityRole="button" style={styles.row}
                    onPress={() => router.push({ pathname: '/shops/[id]', params: { id: shop.shopId } })}>
                    <ShopAvatar shop={shop} size={44} />
                    <View style={styles.flex}>
                      <Text style={styles.label}>{shop.shopName}</Text>
                      <Text style={styles.muted}>{shop.products.length} sản phẩm</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={colors.muted} />
                  </Pressable> : error ? <Notice error={error} retry={() => void refetch()} /> : <Loading />}
                </Card>)}
            </>}
            {(panel === 'saved' || panel === 'recent') && (
              <>
                {!browseList.ready ? <Loading /> : !browseIds.length && (
                  <Empty
                    title={panel === 'saved' ? 'Chưa lưu sản phẩm nào' : 'Chưa xem sản phẩm nào'}
                    icon={accountPanels[panel].icon}
                    action={<Button title="Khám phá sản phẩm" onPress={() => router.navigate('/')} />}
                  />
                )}
                <View style={a.productGrid}>
                  {productQueries.map((item, index) => (
                    <View key={browseIds[index]} style={a.productTile}>
                      {item.data ? (
                        <>
                          <ProductCard product={item.data} dense />
                          {panel === 'saved' && <Button title="Bỏ lưu" tone="quiet" onPress={() => favorites.update(item.data.id)} />}
                        </>
                      ) : item.isPending ? <Loading /> : <Notice error={item.error} retry={() => void item.refetch()} />}
                    </View>
                  ))}
                </View>
              </>
            )}
            {panel === 'notifications' && <BuyerNotifications openVoucherWallet={() => navigatePanel('voucher')} />}
          </>
        )}
      </Page>
    </SafeAreaView>
  );
}

const a = StyleSheet.create({
  page: { flex: 1, backgroundColor: accountCanvas },
  blueHeader: {
    paddingTop: 8,
    paddingHorizontal: 14,
    paddingBottom: 13,
    gap: 11,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  profileLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.paper,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#DCFAFF',
  },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'nowrap' },
  userName: { color: colors.paper, fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  memberPill: { backgroundColor: colors.paper, paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 99 },
  memberPillText: { color: colors.blueDeep, fontSize: 10.5, fontWeight: '700' },
  followLine: { color: '#DBEAFE', fontSize: 11.5, marginTop: 2 },
  headerIcons: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cartIconWrap: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 16,
    paddingHorizontal: 3,
    textAlign: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.red,
    borderWidth: 1.5,
    borderColor: colors.paper,
    color: colors.paper,
    fontSize: 9.5,
    fontWeight: '900',
  },
  vipBanner: {
    backgroundColor: '#FFFBEB',
    overflow: 'hidden',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.orange,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  vipPillText: { color: colors.paper, fontSize: 10.5, fontWeight: '900' },
  vipCopy: { flex: 1, color: colors.navy, fontSize: 12, fontWeight: '600' },
  cardsBody: { paddingVertical: 8, paddingHorizontal: 8, gap: 8 },
  sectionCard: {
    backgroundColor: colors.paper, overflow: 'hidden', borderRadius: 15,
    paddingHorizontal: 13, paddingVertical: 12, gap: 11,
    boxShadow: '0 3px 10px #133A8110', outlineWidth: 1, outlineOffset: -1, outlineColor: '#FFFFFFCE',
  },
  campaign: { backgroundColor: '#323AD4', outlineColor: '#AABFFF66' },
  campaignHeading: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  campaignTitle: { color: colors.paper, fontWeight: '800' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  cardTitle: { color: colors.navy, fontSize: 14.5, fontWeight: '700' },
  historyLink: { color: tones.blue.detail, fontSize: 12, fontWeight: '500' },
  fourCols: { flexDirection: 'row', justifyContent: 'space-between', gap: 5 },
  statusCol: { flex: 1, alignItems: 'center', gap: 6 },
  statusIconWrap: { width: 38, height: 35, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statusCount: {
    position: 'absolute',
    top: -5,
    right: -7,
    minWidth: 18,
    borderWidth: 1.5,
    borderColor: colors.paper,
    paddingHorizontal: 4,
    textAlign: 'center',
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: colors.red,
    color: colors.paper,
    fontSize: 10,
    fontWeight: '900',
  },
  statusLabel: { color: colors.navy, fontSize: 11, lineHeight: 14, textAlign: 'center', fontWeight: '600' },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginHorizontal: -5,
    marginBottom: -4,
    borderRadius: 10,
  },
  paymentRow: { backgroundColor: tones.gold.tint },
  subRowTitle: { flex: 1, color: colors.navy, fontSize: 13, fontWeight: '600' },
  subRowAccent: { fontSize: 12, fontWeight: '700' },
  circleCol: { flex: 1, alignItems: 'center', gap: 6 },
  circleBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#F5F8FF',
    borderWidth: 1.5,
    borderColor: colors.paper,
    boxShadow: '0 0 0 3px #FFFFFF24, 0 4px 8px #0D166954',
  },
  circleImg: { width: '100%', height: '100%' },
  circleLabel: { color: colors.paper, fontSize: 11, fontWeight: '600', textAlign: 'center' },
  utilities: { gap: 8, paddingHorizontal: 10, paddingBottom: 5 },
  utilCol: { flex: 1, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 2, borderRadius: 12, gap: 3 },
  utilName: { color: colors.navy, fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  utilSub: { fontSize: 10, lineHeight: 13, textAlign: 'center' },
  menuIcon: { width: 28, height: 28, borderRadius: 9, marginVertical: -4, alignItems: 'center', justifyContent: 'center' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D0DCF4',
  },
  menuText: { flex: 1, color: colors.navy, fontSize: 14, fontWeight: '600' },
  panelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, borderRadius: 14, backgroundColor: colors.paper },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  productTile: { width: '48.5%', gap: 5 },
  defaultBadge: { color: colors.green, backgroundColor: colors.mint, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, overflow: 'hidden', fontSize: 11 },
});
