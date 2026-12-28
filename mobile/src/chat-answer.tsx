import { Ionicons } from '@expo/vector-icons';
import { MotionPress as Pressable, Reveal, useReducedMotion } from './motion';
import { Image } from 'expo-image';
import { GradientFill } from './gradient';
import { useRouter } from 'expo-router';
import { memo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { vnd, webAsset, type ChatCard, type ChatReply } from './api';
import { inlineText, replyBlocks, type ReplyBlock } from './chat-content';
import { TryOnPreview } from './try-on';
import { colors, styles } from './ui';

type OpenProduct = (id: string) => void;

// Emphasize measurements and prices without replacing the words or changing links.
const detail = /(\bsize\s+(?:[2-5]XL|X{0,3}[LS]|M|\d{2})\b|\b\d+m\d{2}\b|\b\d+(?:[.,]\d+)*\s?(?:kg\b|cm\b|₫|đ(?![a-zà-ỹ])))/gi;
const tones = [
  ['#345CE2', '#E5F1FF', '#EDF2FF', '#E3E7FF'],
  ['#7044C7', '#EFEBFF', '#F5F1FF', '#E8E4FF'],
  ['#087C80', '#DCF6F5', '#ECF9FF', '#DAEFFE'],
];

function ProductTint({ index = 0 }: { index?: number }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <GradientFill horizontal colors={tones[index % tones.length].slice(1)} />
    <View style={s.arc} />
    <View style={s.innerArc} />
  </View>;
}

export function Recommendation({ card, open, embedded = false }: { card: ChatCard; open: OpenProduct; embedded?: boolean }) {
  const reduced = useReducedMotion();
  const image = webAsset(card.imageUrl);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={['Xem ' + card.name, card.shopName, vnd(card.minPrice)].filter(Boolean).join(', ')}
      onPress={() => open(card.id)}
      style={({ pressed }) => [s.product, embedded && s.embedded, pressed && styles.pressed]}
    >
      {!embedded && <ProductTint />}
      <View style={s.thumb}>
        {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={reduced ? 0 : 140} />
          : <Ionicons name="bag-handle-outline" size={25} color={colors.blue} />}
      </View>
      <View style={s.info}>
        <Text numberOfLines={2} style={s.name}>{card.name}</Text>
        {!!card.shopName && <View style={s.shop}>
          <Ionicons name="storefront-outline" size={13} color="#5270AC" />
          <Text numberOfLines={1} style={s.shopName}>{card.shopName}</Text>
        </View>}
        <View style={s.purchase}>
          <Text style={s.price} numberOfLines={1} adjustsFontSizeToFit>{vnd(card.minPrice)}</Text>
          <View style={s.open}>
            <GradientFill horizontal colors={['#185BEB', '#4343DB']} />
            <Text style={s.openText}>Xem</Text>
            <Ionicons name="arrow-forward" color="white" size={14} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function RichText({ value, cards, open, cell, header, advice, lines }: {
  value: string; cards: ChatCard[]; open: OpenProduct; cell?: boolean; header?: boolean; advice?: boolean; lines?: number;
}) {
  return (
    <Text selectable={!lines} numberOfLines={lines} style={[s.paragraph, cell && s.cell, header && s.heading, advice && s.explanation]}>
      {inlineText(value).map(({ text, bold, cardIndex }, index) => {
        const card = cardIndex !== undefined ? cards[cardIndex] : undefined;
        if (card?.id) return (
          <Text key={index} accessibilityRole="link" onPress={() => open(card.id)} style={s.link}>{text}</Text>
        );
        if (bold) return <Text key={index} style={s.bold}>{text}</Text>;
        if (header || cell) return text;
        return text.split(detail).map((part, j) => j % 2
          ? <Text key={index + '-' + j} style={s.detail}>{part}</Text> : part);
      })}
    </Text>
  );
}

function ProductAdvice({ block, cards, open, focusId }: {
  block: Extract<ReplyBlock, { type: 'pick' }>; cards: ChatCard[]; open: OpenProduct; focusId?: string;
}) {
  const router = useRouter();
  const productId = cards[block.index].id;
  const [expanded, setExpanded] = useState(false);
  const canFold = block.advice.length > 160 || block.advice.split('\n').length > 3;
  return <View style={s.pick}>
    <ProductTint index={block.index} />
    <View style={s.pickTitle}>
      <View style={[s.spark, { backgroundColor: tones[block.index % tones.length][0] }]}>
        <Ionicons name="sparkles" size={15} color="#FFFFFF" />
      </View>
      <View style={styles.flex}><RichText header value={block.title} cards={cards} open={open} /></View>
    </View>
    <Recommendation card={cards[block.index]} open={open} embedded />
    <View style={s.advice}>
      <RichText value={block.advice} cards={cards} open={open} advice lines={canFold && !expanded ? 3 : undefined} />
      {(canFold || focusId !== productId) && <View style={s.actions}>
        {canFold && <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
          onPress={() => setExpanded(prev => !prev)} style={s.more} hitSlop={5}>
          <Text style={s.moreText}>{expanded ? 'Thu gọn' : 'Đọc tiếp'}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.blueDeep} />
        </Pressable>}
        {focusId !== productId && <Pressable accessibilityRole="button" accessibilityLabel={'Hỏi về ' + cards[block.index].name}
          onPress={() => router.push({ pathname: '/assistant', params: { productId } })} style={s.ask} hitSlop={5}>
          <Ionicons name="chatbubble-ellipses-outline" size={15} color="#234DB3" />
          <Text style={s.askText}>Hỏi về mẫu này</Text>
        </Pressable>}
      </View>}
    </View>
  </View>;
}

function AnswerTable({ rows, cards, open }: { rows: string[][]; cards: ChatCard[]; open: OpenProduct }) {
  const columns = rows[0].length;
  const { width, fontScale } = useWindowDimensions();
  const comparison = (columns === 3 || columns === 4) && /tiêu chí|thông số|đặc điểm/i.test(rows[0][0]);
  const fits = columns === 2 || (comparison && (columns === 3 || width / fontScale >= 365));
  const table = (
    <View>
      {rows.map((row, j) => (
        <View key={j} style={[j % 2 === 0 && s.stripe, j === 0 && s.top]}>
          {comparison && j > 0 && <Text style={s.criterion}>{inlineText(row[0]).map(part => part.text).join('')}</Text>}
          <View style={s.row}>
            {row.slice(comparison ? 1 : 0).map((value, k) => (
              <View key={k} style={[
                fits ? styles.flex : s.wideCell, k > 0 && s.divider,
                comparison && j === 0 && {
                  backgroundColor: tones[k % tones.length][1],
                  borderTopColor: tones[k % tones.length][0],
                  borderTopWidth: 3,
                },
              ]}>
                <RichText value={value} cards={cards} open={open} cell header={j === 0} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
  return (
    <View style={s.table}>
      {fits ? table : <ScrollView horizontal showsHorizontalScrollIndicator>{table}</ScrollView>}
    </View>
  );
}

export const ShoppingAnswer = memo(function ShoppingAnswer({ reply, keyword, focusId, receivedAt }: { receivedAt?: number; reply: ChatReply; keyword?: string; focusId?: string }) {
  const router = useRouter();
  const cards = reply.recommendedProducts ?? [];
  const compareIds = [...new Set(cards.map(card => card.id).filter(Boolean))].slice(0, 3);
  const open: OpenProduct = (id) => router.push({ pathname: '/products/[id]', params: { id } });
  return (
    <View style={s.content}>
      {replyBlocks(reply.reply, cards).map((block, i) => {
        if (block.type === 'text') return <View style={s.prose} key={i}>
          <RichText value={block.value} cards={cards} open={open} />
        </View>;
        if (block.type === 'pick') return (
          <Reveal key={cards[block.index].id} enabled={!!receivedAt && Date.now() - receivedAt < 800}
            delay={Math.min(block.index, 3) * 40} distance={8} duration={185}>
            <ProductAdvice block={block} cards={cards} open={open} focusId={focusId} />
          </Reveal>
        );
        if (block.type === 'table') return (
          <View key={i} style={s.cards}>
            <AnswerTable rows={block.rows} cards={cards} open={open} />
          </View>
        );
        return (
          <View key={i} style={s.cards}>
            {block.indexes.map(idx => (
              <Reveal key={cards[idx].id} enabled={!!receivedAt && Date.now() - receivedAt < 800}
                delay={Math.min(idx, 3) * 48} distance={10} duration={185}>
                <Recommendation card={cards[idx]} open={open} />
              </Reveal>
            ))}
          </View>
        );
      })}
      {compareIds.length >= 2 && <Pressable accessibilityRole="button" style={s.compare}
        onPress={() => router.push({ pathname: '/compare', params: { ids: compareIds.join(',') } })}>
        <GradientFill horizontal colors={['#1257D9', '#3348DC', '#5340C7']} />
        <Ionicons name="git-compare-outline" size={19} color="white" />
        <Text style={s.compareText}>So sánh {compareIds.length} mẫu vừa gợi ý</Text>
        <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
      </Pressable>}
      {reply.comparison === 'no-peer' && (
        <Pressable accessibilityRole="button" accessibilityLabel="Tìm mẫu so sánh trên toàn sàn"
          style={({ pressed }) => [s.compare, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/compare', params: { q: keyword, focusId } })}>
          <Ionicons name="search-outline" size={18} color={colors.blueDeep} />
          <Text style={[s.heading, { flexShrink: 1 }]}>{keyword ? 'Xem mẫu cùng loại trên toàn sàn' : 'Tự chọn mẫu so sánh'}</Text>
          <Ionicons name="arrow-forward" size={16} color={colors.blueDeep} />
        </Pressable>
      )}
      {reply.virtualTryOn && <TryOnPreview result={reply.virtualTryOn} showStylistNote={false} />}
      {!!reply.compareHighlights?.length && <View style={s.highlights}>
        <View style={styles.row}>
          <Ionicons name="git-compare-outline" size={16} color={colors.blueDeep} />
          <Text style={s.heading}>Điểm khác biệt</Text>
        </View>
        {reply.compareHighlights.map((line, i) => <View key={i} style={s.highlightRow}>
          <View style={s.bullet} />
          <View style={styles.flex}><RichText value={line} cards={cards} open={open} /></View>
        </View>)}
      </View>}
    </View>
  );
});

const s = StyleSheet.create({
  content: { gap: 11 },
  prose: { paddingHorizontal: 16, paddingVertical: 14, borderRadius: 21, borderTopLeftRadius: 7, backgroundColor: '#FFFFFF',
    boxShadow: '0 4px 14px #1D41830B' },
  detail: { color: '#2047B1', fontWeight: '700' },
  arc: { position: 'absolute', width: 260, height: 260, borderRadius: 130, right: -146, top: -137,
    backgroundColor: '#FFFFFF38', borderColor: '#FFFFFF75', borderWidth: 1 },
  innerArc: { position: 'absolute', width: 240, height: 240, borderRadius: 120, right: -144, top: -148,
    backgroundColor: '#FFFFFF35', borderColor: '#FFFFFF88', borderWidth: 1 },
  paragraph: { fontSize: 15, lineHeight: 23.5, color: '#20324F', letterSpacing: .03 },
  bold: { color: '#11254D', fontWeight: '700' },
  link: { color: colors.blueDeep, fontWeight: '700', textDecorationLine: 'underline' },
  cards: { gap: 10 },
  pick: { borderRadius: 21, borderColor: '#FFFFFF', borderWidth: 1.5, backgroundColor: '#FFFFFF', overflow: 'hidden', boxShadow: '0 5px 15px #203E870F' },
  pickTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 11 },
  spark: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#5060E7' },
  product: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, overflow: 'hidden',
    backgroundColor: '#F0F5FF', borderRadius: 20, borderColor: '#FFFFFF', borderWidth: 1.5 },
  embedded: { borderWidth: 0, backgroundColor: 'transparent', padding: 11 },
  thumb: { width: '31%', maxWidth: 114, aspectRatio: 1, justifyContent: 'center', alignItems: 'center',
    borderColor: '#FFFFFF', borderWidth: 2, backgroundColor: 'white', borderRadius: 14, overflow: 'hidden' },
  info: { flex: 1, gap: 6 },
  name: { fontSize: 14, lineHeight: 19.5, color: '#102343', fontWeight: '700' },
  shop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shopName: { flex: 1, color: '#4F6284', fontSize: 12 },
  purchase: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', marginTop: 2 },
  price: { fontSize: 18.5, color: '#164BCE', fontWeight: '800', flexShrink: 1, letterSpacing: -.35, fontVariant: ['tabular-nums'] },
  open: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 17, backgroundColor: '#2156E5',
    paddingVertical: 7, paddingLeft: 13, paddingRight: 10, overflow: 'hidden' },
  openText: { fontWeight: '700', color: 'white', fontSize: 12.5 },
  advice: { backgroundColor: '#FFFFFF', paddingHorizontal: 13, paddingTop: 10, paddingBottom: 9 },
  explanation: { color: '#314766', fontSize: 14.5, lineHeight: 22 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginTop: 8 },
  ask: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18,
    paddingHorizontal: 12, minHeight: 35, backgroundColor: '#EAF1FF' },
  askText: { fontWeight: '600', fontSize: 12.5, color: '#2147A0' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 35 },
  moreText: { color: '#2254C9', fontSize: 13, fontWeight: '700' },
  table: { backgroundColor: 'white', borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: '#D2DFF8' },
  row: { flexDirection: 'row' },
  stripe: { backgroundColor: '#F8FAFF' },
  top: { backgroundColor: '#E8F0FF' },
  cell: { fontSize: 13, lineHeight: 19, padding: 9 },
  wideCell: { width: 135 },
  criterion: { color: '#314A84', textAlign: 'center', fontWeight: '700', fontSize: 12, paddingVertical: 6, paddingHorizontal: 9, backgroundColor: '#E8EFFF' },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: '#D7E2F6' },
  compare: { flexDirection: 'row', gap: 9, justifyContent: 'center', alignItems: 'center', minHeight: 45, overflow: 'hidden',
    backgroundColor: '#ECF3FF', paddingHorizontal: 12, borderRadius: 15 },
  compareText: { flexShrink: 1, color: 'white', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  heading: { color: '#203A8D', fontWeight: '700', fontSize: 14.5 },
  highlights: { backgroundColor: '#FFFFFF', padding: 15, gap: 10, borderRadius: 19 },
  highlightRow: { flexDirection: 'row', gap: 9, alignItems: 'flex-start' },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#375CE5', marginTop: 9 },
});
