import { MotionPress as Pressable } from './motion';
import { Ionicons } from '@expo/vector-icons';
import { GradientFill } from './gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { Mixi } from './chat-welcome';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Category, Review, ReviewDigest, ReviewPoint, ReviewSummary } from './api';
import { CompareRadar } from './compare-radar';
import {
  aspectLabels, filterReviews, filtersForPoint, radarFor, starLevels, type Filters, type reviewStats, type Tone,
} from './review-model';
import { colors, styles } from './ui';

type Stats = ReturnType<typeof reviewStats>;
const accent = '#164FDC';
const gold = '#F69B08';
const green = '#04745E';
const amber = '#A04B0A';
const rating = (value: number) => value.toFixed(1).replace('.', ',');

export function Stars({ value, size = 13, color = gold }: { value: number; size?: number; color?: string }) {
  return <View style={s.stars} accessible accessibilityLabel={rating(value) + ' trên 5 sao'}>
    {[1, 2, 3, 4, 5].map(n => <Ionicons key={n} size={size} color={color}
      name={value >= n - .25 ? 'star' : value >= n - .75 ? 'star-half' : 'star-outline'} />)}
  </View>;
}

function Radar({ data, onSelect }: { data: ReturnType<typeof radarFor>; onSelect: (key: string) => void }) {
  return <View style={s.panel}>
    <Text style={s.strong}>BamiBERT · Mức hài lòng theo tiêu chí</Text>
    <CompareRadar data={{ radarAxes: data.radarAxes, radarAxisLabels: aspectLabels,
      products: [{ id: 'current', name: '', radarScores: data.radarScores }] }} />
    <Text style={s.caption}>Điểm trên thang 100. Chạm một tiêu chí để đọc nhận xét liên quan.</Text>
    <View style={s.row}>
      {['Khen', 'Trung tính', 'Chê'].map((label, i) => <View key={label} style={s.inline}>
        <View style={[s.dot, { backgroundColor: [colors.teal, '#A9B4C6', '#EF5965'][i] }]} />
        <Text style={s.caption}>{label}</Text>
      </View>)}
    </View>
    {data.rows.map(({ key, score, positive, neutral, negative }) => (
      <Pressable key={key} accessibilityRole="button" onPress={() => onSelect(key)}
        style={({ pressed }) => [s.axis, pressed && styles.pressed]}>
        <View style={s.inline}>
          <Text style={[s.axisLabel, styles.flex]}>{aspectLabels[key]}</Text>
          <Text style={s.caption}>{positive} khen · {neutral} trung tính · {negative} chê</Text>
          <Text style={s.counter}>{Math.round(score)}</Text>
        </View>
        <View style={s.track}>
          {!!positive && <View style={{ flex: positive, backgroundColor: colors.teal }} />}
          {!!neutral && <View style={{ flex: neutral, backgroundColor: '#A9B4C6' }} />}
          {!!negative && <View style={{ flex: negative, backgroundColor: '#EF5965' }} />}
        </View>
      </Pressable>
    ))}
    <Pressable accessibilityRole="button" onPress={() => onSelect('')} style={s.collapse}>
      <Ionicons name="chevron-up" size={16} color={accent} /><Text style={s.actionText}>Thu gọn radar</Text>
    </Pressable>
  </View>;
}

function ScoreArt() {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <GradientFill horizontal colors={['#102D80', '#1647BF', '#2460EA']} />
    <Svg width="100%" height="100%" viewBox="0 0 350 162" preserveAspectRatio="none">
      <Circle cx={300} cy={-93} r={178} fill="#82BEFF" opacity={0.12} />
      <Path d="M-10 57 Q75 167 205 178 L-10 180Z" fill="#437FFC" opacity={0.26} />
      <Path d="M12 172 C127 142 121 36 211 -12" fill="none" stroke="#BEDBFF" opacity={0.14} />
      <Path d="M-4 157 C117 151 112 32 192 -14" fill="none" stroke="#BEDBFF" opacity={0.1} />
      <Path d="M15 15 Q16 23 23 24 Q16 25 15 33 Q14 25 7 24 Q14 23 15 15" fill="#A2DBFF" />
      <Circle cx={22} cy={15} r={1.6} fill="white" />
    </Svg>
  </View>;
}

export function ReviewOverview({ category, summary, stats, activeStar, inspect, goBack }: {
  category: Category; summary: ReviewSummary; stats: Stats; goBack: () => void;
  activeStar?: number; inspect: (filters: Filters) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const data = useMemo(() => radarFor(category, summary), [category, summary]);
  const weighted = summary.trustWeightedRating ?? summary.avgRating;
  const raw = summary.rawAvgRating ?? stats.mean;
  const count = stats.counts.all;
  const trusted = summary.verifiedReviewCount ?? stats.counts.verified;
  const flagged = summary.suspiciousReviewCount ?? stats.counts.suspicious;
  return <>
    <View style={s.summary}>
      <View style={s.overview}>
        <ScoreArt />
        <View style={s.score}>
          {summary.trustWeightedRating != null && <Text style={s.adjusted}>Đã điều chỉnh</Text>}
          <Text style={s.big}>{rating(weighted)}<Text style={s.outOf}> / 5</Text></Text>
          <Stars value={weighted} size={16} color="#FFD161" />
          {raw != null && summary.trustWeightedRating != null && <Text style={s.original}>Điểm gốc {raw.toFixed(2).replace('.', ',')}</Text>}
          {stats.satisfied != null && <View style={s.trust}>
            <Ionicons name="happy-outline" size={14} color="white" />
            <Text style={s.trustText}>{stats.satisfied}% cho 4–5 sao</Text>
          </View>}
        </View>
        <View style={styles.flex}>
          {starLevels.map(star => {
            const n = stats.stars[star];
            const selected = activeStar === star;
            return <Pressable key={star} disabled={!n} accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={star + ' sao, ' + n + ' đánh giá'} onPress={() => inspect({ star: selected ? undefined : star })}
              style={({ pressed }) => [s.barRow, selected && s.chosenBar, pressed && styles.pressed]}>
              <Text style={s.rank}>{star}</Text><Ionicons name="star" color="#FFD161" size={11} />
              <View style={[s.track, s.ghost]}><View style={{ width: count ? (n * 100 / count + '%') as `${number}%` : 0, backgroundColor: '#FFCC55', borderRadius: 6 }} /></View>
              <Text style={s.frequency}>{count ? n : '–'}</Text>
            </Pressable>;
          })}
        </View>
      </View>
      <View style={s.foot}>
        <View style={s.shield}><Ionicons name="shield-checkmark" color={green} size={21} /></View>
        <View style={styles.flex}>
          <Text style={s.confidence}>{summary.trustScorePercent != null ? 'Độ tin cậy ' + summary.trustScorePercent + '%' : 'Độ tin cậy'}</Text>
          <Text style={s.caption}>{trusted} tin cậy{flagged ? ' · ' + flagged + ' nghi ảo' : ''}</Text>
        </View>
        {!!data.rows.length && <Pressable accessibilityRole="button" accessibilityLabel="Radar 7 trục BamiBERT"
          accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
          style={({ pressed }) => [s.radarButton, expanded && s.selected, pressed && styles.pressed]}>
          <Ionicons name="radio-outline" size={16} color={accent} />
          <Text style={s.actionText}>Radar 7 trục</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={13} color={accent} />
        </Pressable>}
      </View>
    </View>
    {expanded && !!data.rows.length && <>
      <Text style={s.explanation}>Điểm hiển thị được điều chỉnh theo độ tin cậy{flagged ? ', giảm trọng số của ' + flagged + ' nhận xét nghi ảo' : ''}. Biểu đồ sao và tỷ lệ hài lòng (4–5 sao) tính trên toàn bộ đánh giá.</Text>
      <Radar data={data} onSelect={aspect => {
        if (aspect) inspect({ aspect });
        else { setExpanded(false); goBack(); }
      }} />
    </>}
  </>;
}

function Advice({ digest, summary }: { digest?: ReviewDigest | null; summary: ReviewSummary }) {
  const [open, setOpen] = useState(false);
  const advice = digest?.selectionAdvice;
  const warning = summary.skuShield?.status === 'WARNING' ? summary.skuShield.message : summary.skuShieldHint;
  const verdict = digest?.verdict;
  const title = advice?.label || summary.skuShield?.title || 'Lưu ý khi mua';
  const headline = advice?.headline || warning;
  const groups = [
    { label: 'Hợp với', items: verdict?.buyIf, color: green },
    { label: 'Cân nhắc', items: verdict?.considerIf, color: amber },
  ].filter(group => group.items?.length);
  if (!headline && !advice?.tips?.length && !groups.length) return null;
  return <View style={s.advice}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
      style={({ pressed }) => [s.disclosure, pressed && styles.pressed]}>
      <Ionicons name="compass-outline" size={20} color={accent} />
      <Text style={[s.strong, styles.flex, { color: accent }]}>{headline || advice?.tips?.length ? title : 'Chốt nhanh'}</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={17} color={accent} />
    </Pressable>
    {!!headline && <Text style={s.body}>{headline}</Text>}
    {open && <>
      {advice?.tips?.map((tip, i) => <Text style={s.detail} key={i}>•  {tip}</Text>)}
      {!!groups.length && !!headline && <Text style={[s.strong, { marginTop: 9 }]}>Chốt nhanh</Text>}
      {groups.map(({ label, items, color }) => <View key={label} style={s.group}>
        <Text style={[s.axisLabel, { color }]}>{label}</Text>
        {items?.map((item, i) => <View key={i} style={s.item}>
          <Ionicons name={color === green ? 'checkmark-circle' : 'alert-circle'} size={15} color={color} style={s.mark} />
          <Text style={[s.detail, styles.flex]}>{item}</Text>
        </View>)}
      </View>)}
    </>}
    {!open && !!groups.length && !!headline && <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={s.more}>
      <Text style={s.actionText}>Xem thêm mẹo và chốt nhanh</Text><Ionicons name="chevron-down" size={14} color={accent} />
    </Pressable>}
  </View>;
}

export function ReviewHighlights({ productId, digest, summary, reviews, inspect, active, fetching, failed, retry }: {
  productId: string; digest?: ReviewDigest | null; summary: ReviewSummary; reviews: Review[]; inspect: (filters: Filters) => void;
  active?: string; fetching: boolean; failed: boolean; retry: () => void;
}) {
  const router = useRouter();
  const source = digest?.sourceReviewCount ?? summary.verifiedReviewCount;
  const groups: { title: string; tone: Tone; points?: ReviewPoint[]; color: string }[] = [
    { title: 'Điểm được khen', tone: 'POSITIVE', points: digest?.pros, color: green },
    { title: 'Điểm cần lưu ý', tone: 'NEGATIVE', points: digest?.cons, color: amber },
  ];
  return <>
    <View style={s.highlights}>
      <View style={s.mix}>
        <Mixi size={46} />
        <View style={styles.flex}>
          <Text style={s.strong}>MIXI AI</Text>
          <Text style={s.subtle}>{digest && source ? 'Tóm tắt ' + source + ' đánh giá' : 'Tư vấn từ đánh giá'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Hỏi AI về đánh giá"
          onPress={() => router.push({ pathname: '/assistant', params: { productId,
            prompt: 'Từ các đánh giá của sản phẩm này, khách khen và chê gì nhiều nhất? Mình cần lưu ý gì trước khi đặt?' } })}
          style={({ pressed }) => [s.ask, pressed && styles.pressed]}>
          <Ionicons name="sparkles" color="white" size={15} />
          <Text style={s.askLabel}>Hỏi AI</Text>
        </Pressable>
      </View>
      {!!digest?.isLowSample && <Text style={s.notice}>Dữ liệu ban đầu · Còn ít đánh giá</Text>}
      {fetching && <Text style={s.caption}>Đang cập nhật tóm tắt…</Text>}
      {failed && <Pressable accessibilityRole="button" style={s.more} onPress={retry}>
        <Text style={s.actionText}>Chưa cập nhật được tóm tắt · Thử lại</Text>
      </Pressable>}
      {!!digest?.overview && <View style={s.quote}><Text style={s.body}>{digest.overview}</Text></View>}
      {groups.map(({ title, tone, points, color }) => !!points?.length && <View key={tone} style={[s.points, tone === 'POSITIVE' ? s.praise : s.caution]}>
        <View style={s.inline}>
          <Ionicons name={tone === 'POSITIVE' ? 'thumbs-up' : 'alert-circle'} size={16} color={color} />
          <Text style={[s.strong, { color }]}>{title}</Text>
        </View>
        {points.map((point, i) => {
          const filter = filtersForPoint(reviews, point, tone);
          const selected = active === point.title;
          const count = filter ? filterReviews(reviews, filter).length : undefined;
          return <Pressable key={i} disabled={!filter} accessibilityRole={filter ? 'button' : undefined}
            accessibilityLabel={point.title} accessibilityState={{ selected }}
            onPress={() => filter && inspect(selected ? {} : filter)}
            style={({ pressed }) => [s.point, i > 0 && s.divider, pressed && styles.pressed]}>
            <View style={s.inline}>
              <Text style={[s.pointTitle, styles.flex, selected && { color: accent }]}>{point.title}</Text>
              {count != null && <Text style={[s.counter, { color, backgroundColor: '#FFFFFF' }]}>{count}</Text>}
              {!!filter && <Ionicons name={selected ? 'checkmark-circle' : 'chevron-forward'} size={15} color={color} />}
            </View>
            {point.mentionCount != null && point.mentionCount !== count && <Text style={s.caption}>
              {point.mentionCount} lượt nhắc trong tóm tắt{count != null ? ' · ' + count + ' nhận xét liên quan' : ''}
            </Text>}
            {!!point.detail && <Text style={s.detail}>{point.detail}</Text>}
          </Pressable>;
        })}
      </View>)}
    </View>
    <Advice digest={digest} summary={summary} />
  </>;
}

const s = StyleSheet.create({
  summary: { backgroundColor: '#F2F6FF', borderRadius: 19, overflow: 'hidden' },
  overview: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 15, paddingVertical: 12 },
  score: { alignItems: 'center', gap: 5, width: '36%' },
  adjusted: { color: '#E0EBFF', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  big: { color: '#FFF', fontSize: 42, fontWeight: '800', letterSpacing: -1.5, lineHeight: 49 },
  outOf: { fontSize: 16, color: '#CDDEFF', fontWeight: '500', letterSpacing: 0 },
  stars: { flexDirection: 'row', gap: 1 },
  caption: { fontSize: 12, color: '#52627A', lineHeight: 17 },
  original: { color: '#DFEAFF', fontSize: 12, lineHeight: 17 },
  trust: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 7, borderRadius: 14, backgroundColor: '#FFFFFF25' },
  trustText: { flexShrink: 1, color: 'white', fontSize: 11.5, fontWeight: '600' },
  barRow: { minHeight: 29, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6 },
  chosenBar: { backgroundColor: '#FFFFFF35' },
  selected: { backgroundColor: '#DEEAFF' },
  rank: { color: 'white', fontSize: 12, fontWeight: '600' },
  track: { flex: 1, height: 7, minHeight: 6, flexDirection: 'row', borderRadius: 6, overflow: 'hidden', backgroundColor: '#E1E7F1' },
  ghost: { backgroundColor: '#FFFFFF3A' },
  frequency: { width: 25, textAlign: 'right', fontSize: 12, color: '#FFF', fontVariant: ['tabular-nums'] },
  foot: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 11, gap: 7 },
  shield: { backgroundColor: '#D8F7EB', height: 34, width: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  confidence: { color: green, fontWeight: '700', fontSize: 13.5, lineHeight: 20 },
  explanation: { color: '#4B5A72', fontSize: 13, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' },
  notice: { color: amber, fontWeight: '600' },
  radarButton: { flexDirection: 'row', minHeight: 41, alignItems: 'center', justifyContent: 'center', gap: 4,
    paddingHorizontal: 9, maxWidth: '45%', borderRadius: 14, backgroundColor: '#FFF' },
  actionText: { fontSize: 13, fontWeight: '700', color: accent, textAlign: 'center', flexShrink: 1 },
  highlights: { gap: 11 },
  mix: { flexDirection: 'row', gap: 7, alignItems: 'center', marginTop: 3 },
  ask: { minHeight: 41, borderRadius: 22, paddingHorizontal: 14, backgroundColor: accent, flexDirection: 'row', alignItems: 'center', gap: 6 },
  askLabel: { color: 'white', fontSize: 13.5, fontWeight: '700' },
  quote: { paddingLeft: 12, marginLeft: 3, borderLeftWidth: 3, borderLeftColor: '#8AB4FF', marginBottom: 3 },
  panel: { overflow: 'hidden', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#DBE6FF', gap: 12 },
  strong: { color: '#15243F', fontWeight: '700', fontSize: 15, lineHeight: 21 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { height: 8, width: 8, borderRadius: 5 },
  axis: { gap: 4, paddingVertical: 3 },
  axisLabel: { fontWeight: '700', fontSize: 12.5, color: '#1F3351' },
  counter: { fontWeight: '700', fontSize: 12, textAlign: 'center', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 2, color: accent, backgroundColor: colors.mist, overflow: 'hidden' },
  collapse: { flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', minHeight: 40 },
  advice: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#F3F7FF', borderRadius: 14, gap: 6 },
  disclosure: { minHeight: 38, flexDirection: 'row', gap: 7, alignItems: 'center' },
  group: { gap: 4, marginVertical: 3 },
  item: { flexDirection: 'row', gap: 6 },
  mark: { marginTop: 3 },
  more: { minHeight: 40, flexDirection: 'row', gap: 6, alignItems: 'center' },
  body: { fontSize: 14, color: '#253753', lineHeight: 22 },
  detail: { color: '#56647B', fontSize: 13.5, lineHeight: 20 },
  subtle: { color: '#4F6486', fontSize: 12.5, lineHeight: 18 },
  points: { paddingHorizontal: 14, paddingTop: 13, paddingBottom: 4, borderRadius: 16 },
  praise: { backgroundColor: '#ECFAF5' },
  caution: { backgroundColor: '#FFF6E9' },
  point: { gap: 4, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderColor: '#132E5512' },
  pointTitle: { color: colors.navy, fontSize: 14, fontWeight: '600', lineHeight: 20 },
});
