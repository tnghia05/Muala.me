import { MotionPress as Pressable } from './motion';
import { Ionicons } from '@expo/vector-icons';
import { memo, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Review } from './api';
import type { Shop } from './offers';
import { Stars } from './product-review-insights';
import { ReviewAvatar } from './review-avatar';
import { aspectLabels, commentParts, replyText, skuLabel, starsFor, uniqueTags } from './review-model';
import { ShopAvatar } from './shop-display';
import { colors, Notice, styles } from './ui';

const labels = ['', 'Rất không hài lòng', 'Chưa hài lòng', 'Bình thường', 'Hài lòng', 'Cực kỳ hài lòng'];
const tones = {
  POSITIVE: { icon: 'checkmark-circle', color: '#06745A', fill: '#ECFAF4', label: 'Khen' },
  NEGATIVE: { icon: 'alert-circle', color: '#B14228', fill: '#FFF2EB', label: 'Góp ý' },
  NEUTRAL: { icon: 'remove-circle', color: '#526480', fill: '#F0F4FA', label: 'Trung tính' },
} as const;
const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
function dateLabel(value?: string) {
  const date = value ? Date.parse(value) : NaN;
  return Number.isFinite(date) ? dateFormat.format(date) : '';
}

function CommentText({ text, query, seller = false }: { text: string; query?: string; seller?: boolean }) {
  const { width, fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const [measured, setMeasured] = useState<{ width: number; scale: number; lines: number }>();
  const parts = useMemo(() => commentParts(text, query), [text, query]);
  const limit = seller ? 3 : 5;
  const measuredHere = measured?.width === width && measured.scale === fontScale;
  const long = measuredHere && measured.lines > limit;
  return <View>
    <Text selectable style={seller ? s.replyText : s.body}
      numberOfLines={long && !expanded ? limit : undefined}
      onTextLayout={measuredHere ? undefined : event => {
        setMeasured({ width, scale: fontScale, lines: event.nativeEvent.lines.length });
      }}>
      {parts.map((part, i) => <Text key={i} style={[part.label && s.field, part.highlight && s.highlight]}>{part.text}{part.label && /^\S/.test(parts[i + 1]?.text ?? '') ? ' ' : ''}</Text>)}
    </Text>
    {long && <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
      accessibilityLabel={(expanded ? 'Thu gọn' : 'Xem thêm') + (seller ? ' phản hồi của shop' : ' bình luận')}
      onPress={() => setExpanded(!expanded)} hitSlop={4} style={({ pressed }) => [s.read, pressed && styles.pressed]}>
      <Text style={s.readText}>{expanded ? 'Thu gọn' : 'Xem thêm'}</Text>
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.blueDeep} />
    </Pressable>}
  </View>;
}

function CommentTopics({ review, select }: { review: Review; select: (aspect: string) => void }) {
  const tags = uniqueTags(review);
  const [expanded, setExpanded] = useState(false);
  if (!tags.length) return null;
  const visible = expanded || tags.length <= 3 ? tags : tags.slice(0, 2);
  return <View style={s.tags}>
    {visible.map(({ aspect, sentiment }) => {
      const tone = tones[sentiment] ?? tones.NEUTRAL;
      const label = aspectLabels[aspect] ?? aspect.replaceAll('_', ' ');
      return <Pressable key={aspect} accessibilityRole="button" accessibilityLabel={tone.label + ' · ' + label}
        accessibilityHint="Xem các nhận xét cùng chủ đề" hitSlop={3} onPress={() => select(aspect)}
        style={({ pressed }) => [s.tag, { backgroundColor: tone.fill }, pressed && styles.pressed]}>
        <Ionicons name={tone.icon} size={14} color={tone.color} />
        <Text style={[s.tagText, { color: tone.color }]}>{label}</Text>
      </Pressable>;
    })}
    {tags.length > 3 && <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
      accessibilityLabel={expanded ? 'Thu gọn chủ đề' : 'Xem thêm ' + (tags.length - visible.length) + ' chủ đề'}
      style={[s.tag, s.more]} hitSlop={4} onPress={() => setExpanded(!expanded)}>
      <Text style={s.moreText}>{expanded ? 'Thu gọn' : '+' + (tags.length - visible.length)}</Text>
    </Pressable>}
  </View>;
}

interface CardProps {
  review: Review;
  shop?: Shop;
  query?: string;
  voted: boolean;
  disabled: boolean;
  busy: boolean;
  error?: unknown;
  select: (aspect: string) => void;
  vote: (id: string) => void;
}

export const ReviewCard = memo(function ReviewCard({
  review, shop, query, voted, disabled, busy, error, select, vote,
}: CardProps) {
  const name = review.buyerDisplayName?.trim() || 'Người mua MIXI';
  const stars = starsFor(review);
  const date = dateLabel(review.createdAt);
  const reply = replyText(review).trim();
  const replied = dateLabel(typeof review.sellerReply === 'object' ? review.sellerReply?.repliedAt : undefined);
  const body = review.content?.trim();
  const flagged = review.aiSummary?.isSuspicious;
  return <View style={s.card}>
    <View style={s.header}>
      <ReviewAvatar name={name} />
      <View style={styles.flex}>
        <View style={s.byline}>
          <Text style={s.name} numberOfLines={1}>{name}</Text>
          {!!date && <Text style={s.date}>{review.editCount ? 'Đã sửa · ' : ''}{date}</Text>}
        </View>
        <View style={s.rating}>
          <Stars value={stars} size={14} />
          <Text style={s.feeling}>{labels[stars]}</Text>
        </View>
      </View>
    </View>
    {!!review.skuCode?.trim() && <View style={s.variant}>
      <Ionicons name="pricetag-outline" size={13} color="#546883" />
      <Text style={s.sku}>{skuLabel(review.skuCode)}</Text>
    </View>}
    {!!body && <CommentText key={body} text={body} query={query} />}
    <CommentTopics review={review} select={select} />
    {!!reply && <View style={s.reply}>
      <View style={s.replyHeader}>
        {shop ? <ShopAvatar shop={shop} size={26} /> : <Ionicons name="storefront" size={18} color={colors.blueDeep} />}
        <View style={styles.flex}>
          <Text numberOfLines={1} style={s.shop}>{shop?.shopName || 'Phản hồi của shop'}</Text>
          {!!shop && <Text style={s.meta}>Phản hồi của shop</Text>}
        </View>
        {!!replied && <Text style={s.date}>{replied}</Text>}
      </View>
      <CommentText key={reply} seller text={reply} query={query} />
    </View>}
    <View style={s.foot}>
      <View style={[s.status, styles.flex]}>
        {review.isVerifiedPurchase && <View style={s.indicator}>
          <Ionicons name="bag-check" size={15} color="#008B67" />
          <Text style={s.verified}>Đã mua hàng</Text>
        </View>}
        {!!flagged && <View style={s.indicator}>
          <Ionicons name="alert-circle-outline" size={15} color="#A34817" />
          <Text style={s.flag}>Nghi ảo</Text>
        </View>}
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: voted, disabled, busy }}
        accessibilityLabel={'Hữu ích, ' + (review.helpfulCount ?? 0) + ' lượt'} disabled={disabled} onPress={() => vote(review.id)}
        style={({ pressed }) => [s.vote, voted && s.voted, pressed && s.pressed]}>
        {busy ? <ActivityIndicator color={colors.blueDeep} size="small" /> :
          <Ionicons name={voted ? 'thumbs-up' : 'thumbs-up-outline'} size={16} color={voted ? colors.blueDeep : '#4F6482'} />}
        <Text style={[s.voteText, voted && s.active]}>{voted ? 'Đã thấy hữu ích' : 'Hữu ích'}{review.helpfulCount ? ' · ' + review.helpfulCount : ''}</Text>
      </Pressable>
    </View>
    {!!error && <Notice error={error} />}
  </View>;
});

const s = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E5EBF5',
    paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6, gap: 11 },
  header: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { color: '#122344', fontWeight: '700', fontSize: 14.5, flex: 1 },
  date: { color: '#69778C', fontSize: 11.5, fontVariant: ['tabular-nums'] },
  rating: { flexDirection: 'row', gap: 7, alignItems: 'center', marginTop: 3, flexWrap: 'wrap' },
  feeling: { color: '#465777', fontSize: 12, fontWeight: '500' },
  variant: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -1,
    paddingVertical: 5, paddingHorizontal: 8, backgroundColor: '#F2F5FA', borderRadius: 7 },
  sku: { color: '#52637B', fontSize: 12, lineHeight: 17, flexShrink: 1 },
  body: { color: '#1A2943', fontSize: 14.5, lineHeight: 22.5 },
  field: { fontWeight: '600', color: '#42546F' },
  highlight: { backgroundColor: '#FFEBAB', color: '#573408' },
  read: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', minHeight: 33, gap: 4 },
  readText: { color: colors.blueDeep, fontSize: 13, fontWeight: '600' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { minHeight: 29, paddingHorizontal: 8, flexDirection: 'row', gap: 3, alignItems: 'center', borderRadius: 9 },
  tagText: { fontSize: 11.8, fontWeight: '600', flexShrink: 1 },
  more: { backgroundColor: colors.mist, minWidth: 35, justifyContent: 'center' },
  moreText: { color: colors.blueDeep, fontSize: 12, fontWeight: '600' },
  reply: { padding: 12, paddingBottom: 9, backgroundColor: '#F3F7FF', borderRadius: 13, gap: 7 },
  replyHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  shop: { color: '#173B84', fontSize: 13, fontWeight: '700' },
  meta: { color: '#556C91', fontSize: 11.5, marginTop: 1 },
  replyText: { color: '#344867', fontSize: 13.5, lineHeight: 21 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 7, borderTopColor: '#ECF0F6', borderTopWidth: 1, paddingTop: 4 },
  status: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  indicator: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verified: { color: '#04735B', fontSize: 12, fontWeight: '600' },
  flag: { color: '#A34817', fontSize: 12, fontWeight: '600' },
  vote: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20, paddingHorizontal: 9, minHeight: 40, maxWidth: '55%' },
  voted: { backgroundColor: '#EAF2FF' },
  pressed: { backgroundColor: '#E4EDFF', transform: [{ scale: .97 }] },
  voteText: { color: '#4F6482', fontWeight: '600', fontSize: 13, flexShrink: 1 },
  active: { color: colors.blueDeep },
});
