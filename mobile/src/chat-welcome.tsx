import { MotionPress as Pressable, useMotionLoop } from './motion';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { memo, useId, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { comparisonQuestion } from './chat-comparison';
import type { Product } from './api';
import { colors, styles, type Icon } from './ui';
import { GradientFill } from './gradient';

type Prompt = [Icon, string];
const shopping: Prompt[] = [
  ['shirt-outline', 'Tìm áo thun nam dưới 300.000đ'],
  ['water-outline', 'Da dầu nên dùng bộ skincare nào?'],
  ['color-palette-outline', 'Gợi ý son lâu trôi cho da ngăm'],
  ['bag-handle-outline', 'Phối đồ đi làm với ngân sách 700.000đ'],
  ['gift-outline', 'Chọn quà sinh nhật cho bạn thân dưới 500.000đ'],
  ['sunny-outline', 'Tìm kem chống nắng mỏng nhẹ đi biển'],
];
const shop: Prompt[] = [
  ['star-outline', 'Mẫu nào trong shop được đánh giá tốt?'],
  ['pricetag-outline', 'Có món nào dưới 300.000đ không?'],
  ['gift-outline', 'Gợi ý một món quà từ shop này'],
  ['heart-outline', 'Mẫu nào được yêu thích nhất?'],
  ['chatbubbles-outline', 'Khách thường nhận xét gì về shop?'],
  ['git-compare-outline', 'So sánh hai mẫu bán chạy của shop'],
];
const reviews: Prompt = ['chatbubbles-outline', 'Khách mua khen và chê điểm nào?'];
const similar: Prompt = ['git-compare-outline', 'So với các mẫu cùng tầm giá thì sao?'];
const fashion: Prompt[] = [
  ['resize-outline', 'Mình nên chọn size nào cho vừa?'],
  ['shirt-outline', 'Chất liệu này mặc có nóng không?'],
  reviews, ['color-palette-outline', 'Phối món này đi làm thế nào cho đẹp?'],
  similar, ['water-outline', 'Giặt và bảo quản thế nào để giữ phom?'],
];
const beauty: Prompt[] = [
  ['water-outline', 'Sản phẩm này hợp với loại da nào?'],
  ['sparkles-outline', 'Dùng thế nào để có kết quả tốt?'],
  reviews, ['flask-outline', 'Thành phần nào cần lưu ý?'],
  similar, ['leaf-outline', 'Da nhạy cảm dùng được không?'],
];
const makeup: Prompt[] = [
  ['color-palette-outline', 'Tông màu nào hợp với da mình?'],
  ['sparkles-outline', 'Màu lên môi có bền không?'],
  reviews, ['water-outline', 'Chất son này có làm khô môi không?'],
  similar, ['sunny-outline', 'Chọn màu nào dễ dùng khi đi làm?'],
];

export function starterQuestions(product?: Product, inShop = false) {
  if (!product) return inShop ? shop : shopping;
  const entries = product.category === 'FASHION' ? fashion : product.category === 'LIPSTICK' ? makeup : beauty;
  return entries.map((entry): Prompt => entry === similar ? [entry[0], comparisonQuestion(product)] : entry);
}

// Local vector illustration keeps the welcome screen available before remote images arrive.
export const Mixi = memo(function Mixi({ size }: { size: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const fill = (name: string) => 'url(#' + uid + name + ')';
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128" accessible={false}>
      <Defs>
        <LinearGradient id={uid + 'shell'} x2="0.25" y2="1">
          <Stop stopColor="#FFFFFF" /><Stop offset="0.6" stopColor="#F7FFFF" /><Stop offset="1" stopColor="#A6C6FF" />
        </LinearGradient>
        <LinearGradient id={uid + 'visor'} x2="0.3" y2="1">
          <Stop stopColor="#304B91" /><Stop offset="0.8" stopColor="#061F55" /><Stop offset="1" stopColor="#104595" />
        </LinearGradient>
        <LinearGradient id={uid + 'blue'} x2="0.6" y2="1">
          <Stop stopColor="#7DF4FF" /><Stop offset="0.5" stopColor="#4684FF" /><Stop offset="1" stopColor="#1646DA" />
        </LinearGradient>
      </Defs>
      <Ellipse cx="66" cy="115" rx="28" ry="4" fill="#537EF8" opacity=".13" />
      <G transform="rotate(9 64 62)">
        <Path d="M63 30Q63 19 70 14" stroke="#5889FB" strokeWidth="4" />
        <Circle cx="71" cy="13" r="6" fill={fill('blue')} />
        <Ellipse cx="65" cy="88" rx="23" ry="21" fill={fill('shell')} stroke="#BCD6FF" />
        <Path d="M56 90L64 98L72 90" stroke="#3774FE" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" fill="none" />
        <Ellipse cx="93" cy="86" rx="8" ry="14" fill={fill('shell')} transform="rotate(-30 93 86)" />
        <Ellipse cx="36" cy="88" rx="8" ry="14" fill={fill('shell')} transform="rotate(32 36 88)" />
        <Rect x="15" y="43" width="97" height="27" rx="12" fill={fill('blue')} />
        <Rect x="22" y="24" width="83" height="60" rx="29" fill={fill('shell')} stroke="#FFFFFF" strokeWidth="2" />
        <Rect x="29" y="37" width="66" height="40" rx="19" fill={fill('visor')} stroke="#8ABDFF" strokeWidth="2" />
        <Path d="M36 51Q39 41 55 42" stroke="#628CD3" strokeWidth="2" strokeLinecap="round" fill="none" />
        <Path d="M44 57Q49 46 54 57M70 57Q75 46 80 57" stroke="#78F5FF" strokeWidth="4" strokeLinecap="round" fill="none" />
        <Path d="M58 63Q62 68 66 63" stroke="#8AF8FF" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <Ellipse cx="42" cy="62" rx="4" ry="2" fill="#FFA7BE" /><Ellipse cx="82" cy="62" rx="4" ry="2" fill="#FFA7BE" />
      </G>
      <Path d="M19 18Q20 26 28 27Q20 28 19 36Q18 28 10 27Q18 26 19 18Z" fill="#FFA922" />
      <Path d="M112 62Q113 72 122 73Q113 74 112 83Q111 74 102 73Q111 72 112 62Z" fill="#4C80FF" />
      <Circle cx="12" cy="76" r="3.5" fill="#60DDE8" />
      <Circle cx="103" cy="23" r="3.3" fill="#6999FF" />
    </Svg>
  );
});

const tones = [['#E8F0FF', '#205BE5'], ['#E1F8F4', '#087F78'], ['#FFF0E1', '#C65B15']];
export function Questions({ entries, select }: { entries: Prompt[]; select: (text: string) => void }) {
  return <View style={s.rows}>
    {entries.map(([icon, text], i) => (
      <Pressable key={text} onPress={() => select(text)} accessibilityRole="button" accessibilityLabel={text}
        style={({ pressed }) => [s.prompt, pressed && styles.pressed]}>
        <View style={[s.symbol, { backgroundColor: tones[i % 3][0] }]}>
          <Ionicons name={icon} size={18} color={tones[i % 3][1]} />
        </View>
        <Text style={s.question}>{text}</Text>
        <Ionicons name="arrow-up-outline" size={17} color="#6D80A0" style={{ transform: [{ rotate: '45deg' }] }} />
      </Pressable>
    ))}
  </View>;
}

function WelcomeMascot() {
  const phase = useMotionLoop(5200);
  const floating = useAnimatedStyle(() => {
    const angle = phase.get() * 2 * Math.PI;
    return { transform: [{ translateY: -4 * Math.sin(angle) }, { rotate: (2 * Math.sin(angle)) + 'deg' }] };
  });
  return <View style={s.orbit}>
    <Animated.View style={floating}><Mixi size={102} /></Animated.View>
  </View>;
}

export function Welcome({ product, inShop, select }: { product?: Product; inShop?: boolean; select: (text: string) => void }) {
  const [more, setMore] = useState(false);
  const items = starterQuestions(product, inShop);
  return <View style={s.welcome}>
    <View style={s.greeting}>
      <GradientFill horizontal colors={['#F8FBFF', '#D6E7FF']} />
      <View style={styles.flex}>
        <Text style={s.hello}>Chào bạn!</Text>
        <Text style={s.title}>{product ? 'Bạn muốn hỏi gì' : 'Hôm nay bạn'}{'\n'}
          <Text style={s.emphasis}>{product ? 'về món này?' : 'muốn tìm gì?'}</Text>
        </Text>
      </View>
      <WelcomeMascot />
    </View>
    <View style={styles.between}>
      <Text style={s.label}>{product ? 'Hỏi về sản phẩm' : inShop ? 'Hỏi về gian hàng' : 'Gợi ý cho bạn'}</Text>
      <Pressable accessibilityRole="button" onPress={() => setMore(!more)} hitSlop={6} style={s.swap}>
        <Ionicons name="refresh" color={colors.blueDeep} size={16} />
        <Text style={s.swapText}>Đổi gợi ý</Text>
      </Pressable>
    </View>
    <Questions entries={more ? items.slice(3) : items.slice(0, 3)} select={select} />
  </View>;
}

const s = StyleSheet.create({
  welcome: { paddingHorizontal: 2, paddingTop: 3 },
  greeting: { flexDirection: 'row', alignItems: 'center', paddingVertical: 18, paddingHorizontal: 16, marginBottom: 12,
    borderRadius: 21, overflow: 'hidden', borderWidth: 1, borderColor: '#FFFFFF' },
  orbit: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: '#FFFFFFC9', backgroundColor: '#FFFFFF75' },
  hello: { color: '#546C94', fontSize: 15, marginBottom: 6, fontWeight: '500' },
  title: { fontSize: 22, lineHeight: 29, letterSpacing: -.7, fontWeight: '800', color: '#142A50' },
  emphasis: { color: '#235FEA' },
  label: { fontWeight: '700', fontSize: 15, color: '#203354' },
  swap: { flexDirection: 'row', gap: 5, alignItems: 'center', minHeight: 40 },
  swapText: { fontSize: 13, color: colors.blueDeep, fontWeight: '500' },
  rows: { gap: 10, paddingTop: 4 },
  prompt: { flexDirection: 'row', gap: 11, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12,
    backgroundColor: '#FFFFFF', borderRadius: 17, borderWidth: 1, borderColor: '#E0E9FA', boxShadow: '0 3px 8px #204E9810' },
  question: { flex: 1, fontSize: 14, fontWeight: '500', color: '#1A304E', lineHeight: 20 },
  symbol: { width: 34, height: 34, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
});
