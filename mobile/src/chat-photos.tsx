import { MotionPress as Pressable } from './motion';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { photoUrls, webAsset, type ChatCard, type Product } from './api';
import { colors, styles } from './ui';

export type ChatImageSource = 'camera' | 'gallery' | { url: string };

export function PhotoSources({ current, cards, choose, search = false }: {
  current?: Product; cards: Pick<ChatCard, 'imageUrl'>[]; search?: boolean; choose: (source: ChatImageSource) => void;
}) {
  const sources = current ? photoUrls(current) : cards.map(card => card.imageUrl);
  const photos = [...new Set(sources.map(webAsset).filter((url): url is string => !!url?.startsWith('https://')))];
  return <ScrollView contentContainerStyle={s.body}>
    <View style={s.actions}>
      <Pressable accessibilityRole="button" onPress={() => choose('camera')}
        style={({ pressed }) => [s.option, pressed && styles.pressed]}>
        <Ionicons name="camera-outline" size={24} color={colors.blueDeep} />
        <Text style={s.label}>Chụp ảnh</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => choose('gallery')}
        style={({ pressed }) => [s.option, pressed && styles.pressed]}>
        <Ionicons name="images-outline" size={23} color={colors.blueDeep} />
        <Text style={s.label}>Thư viện ảnh</Text>
      </Pressable>
    </View>
    {!!photos.length && <>
      <Text style={s.heading}>{search ? 'Thử với ảnh trong danh mục' : current ? 'Ảnh sản phẩm đang xem' : 'Từ các món MIXI đã gợi ý'}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.list}>
        {photos.slice(0, 12).map((url, i) => (
          <Pressable key={url} accessibilityRole="button" accessibilityLabel={'Chọn ảnh sản phẩm ' + (i + 1)}
            onPress={() => choose({ url })} style={({ pressed }) => [s.thumb, pressed && styles.pressed]}>
            <Image source={url} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            <View style={s.add}><Ionicons name="add" size={16} color={colors.blueDeep} /></View>
          </Pressable>
        ))}
      </ScrollView>
    </>}
    <View style={s.hint}>
      <Ionicons name="information-circle-outline" color="#476280" size={17} />
      <Text style={s.hintText}>{search ? 'Bạn có thể cắt ảnh chụp hoặc ảnh từ thư viện để tập trung vào một món trước khi tìm.' : 'Chọn ảnh để xem trước. MIXI chỉ nhận ảnh khi bạn nhấn gửi.'}</Text>
    </View>
  </ScrollView>;
}

const s = StyleSheet.create({
  body: { gap: 14, paddingTop: 8, paddingBottom: 10 },
  actions: { flexDirection: 'row', gap: 11 },
  option: { flex: 1, minHeight: 78, alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: '#EFF5FF', borderRadius: 16, borderColor: '#DFE9FA', borderWidth: 1, padding: 10 },
  label: { fontSize: 14, fontWeight: '600', color: '#193A74' },
  heading: { fontSize: 14, fontWeight: '700', color: '#263C5C', marginTop: 4 },
  list: { gap: 10 },
  thumb: { width: 106, height: 124, borderRadius: 15, backgroundColor: colors.mist,
    overflow: 'hidden', borderWidth: 1, borderColor: '#DEE7F8' },
  add: { position: 'absolute', bottom: 7, right: 7, width: 24, height: 24, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
  hint: { flexDirection: 'row', gap: 7 },
  hintText: { flex: 1, color: '#476280', fontSize: 12.5, lineHeight: 18 },
});
