import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { memo, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { photoUrls, type Product } from './api';
import { MotionPress as Pressable, Reveal, useReducedMotion } from './motion';
import { GradientFill } from './gradient';
import { colors, Empty, styles } from './ui';

export const ProductGallery = memo(function ProductGallery({ product, selectedImage, onTryOn }: {
  product: Product; selectedImage?: string | null; onTryOn: () => void;
}) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const images = useMemo(() => photoUrls(product), [product]);
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState(false);
  const gallery = useRef<FlatList<string>>(null);
  const enlarged = useRef<FlatList<string>>(null);
  const rail = useRef<ComponentRef<typeof ScrollView>>(null);
  const current = Math.max(0, Math.min(index, images.length - 1));
  const height = Math.min(width, 490);

  useEffect(() => {
    if (!selectedImage) return;
    const next = images.indexOf(selectedImage);
    if (next >= 0) {
      setIndex(next);
      gallery.current?.scrollToOffset({ offset: width * next, animated: false });
    }
  }, [selectedImage, images, width]);

  function close() {
    setFull(false);
    gallery.current?.scrollToOffset({ offset: width * current, animated: false });
  }
  function slides(large: boolean) {
    return <FlatList key={width} ref={large ? enlarged : gallery}
      horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={images} initialScrollIndex={current}
      initialNumToRender={2} windowSize={3} maxToRenderPerBatch={2} style={styles.flex}
      keyExtractor={uri => uri} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      onMomentumScrollEnd={({ nativeEvent }) => {
        const next = Math.max(0, Math.min(images.length - 1, Math.round(nativeEvent.contentOffset.x / width)));
        setIndex(next);
        if (large) rail.current?.scrollTo({ x: Math.max(0, next * 64 - width / 2 + 45), animated: !reduced });
      }}
      renderItem={({ item, index: i }) => (
        <Pressable style={{ width, height: '100%' }} accessibilityRole="button"
          accessibilityLabel={(large ? 'Thu nhỏ ảnh ' : 'Phóng to ảnh ') + (i + 1)}
          onPress={large ? close : () => setFull(true)}>
          <Image source={item} contentFit="contain" style={StyleSheet.absoluteFill} recyclingKey={item} cachePolicy="memory-disk" transition={reduced ? 0 : 160} />
        </Pressable>
      )}
    />;
  }
  if (!images.length) return <View style={{ height, justifyContent: 'center' }}>
    <Empty title="Chưa có ảnh sản phẩm" icon="image-outline" />
  </View>;
  return (
    <View style={{ height, backgroundColor: '#F8FAFE' }}>
      <Reveal style={StyleSheet.absoluteFill} zoom={.94} distance={0} duration={265}>{slides(false)}</Reveal>
      <GradientFill style={s.shade} colors={[{ offset: '0%', color: '#041838', opacity: .35 }, { offset: '100%', color: '#041838', opacity: 0 }]} />
      <View style={s.bar} pointerEvents="box-none">
        {product.category === 'FASHION' && (
          <Pressable accessibilityRole="button" accessibilityLabel="Mặc thử với MIXI AI" onPress={onTryOn}
            style={({ pressed }) => [s.try, pressed && styles.pressed]}>
            <Ionicons name="shirt-outline" color={colors.blueDeep} size={17} />
            <Text style={s.tryText}>Mặc thử AI</Text>
            <Ionicons name="sparkles" color={colors.blue} size={12} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Xem ảnh toàn màn hình" onPress={() => setFull(true)}
          style={s.counter} hitSlop={5}>
          <Ionicons name="expand-outline" color="white" size={15} />
          <Text style={s.count}>{current + 1} / {images.length}</Text>
        </Pressable>
      </View>
      <Modal visible={full} animationType={reduced ? "none" : "fade"} statusBarTranslucent onRequestClose={close}>
        <View style={[s.dark, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={s.top}>
            <Text style={s.count}>Ảnh {current + 1} / {images.length}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng ảnh" onPress={close} style={s.close}>
              <Ionicons name="close" color="white" size={25} />
            </Pressable>
          </View>
          {full && slides(true)}
          <ScrollView horizontal ref={rail} showsHorizontalScrollIndicator={false} style={s.rail}
            contentOffset={{ x: Math.max(0, current * 64 - width / 2 + 45), y: 0 }} contentContainerStyle={s.thumbs}>
            {images.map((image, i) => <Pressable key={image} accessibilityRole="button" accessibilityLabel={'Chọn ảnh ' + (i + 1)}
              accessibilityState={{selected: current === i}} style={[s.thumb, current === i && s.active]} onPress={() => {
                setIndex(i);
                enlarged.current?.scrollToOffset({ offset: i * width, animated: false });
              }}>
              <Image source={image} style={StyleSheet.absoluteFill} cachePolicy="memory-disk" contentFit="cover" />
            </Pressable>)}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
});

const s = StyleSheet.create({
  shade: { bottom: undefined, height: 88 },
  bar: { position: 'absolute', left: 14, right: 14, bottom: 28, flexDirection: 'row', alignItems: 'center' },
  try: { backgroundColor: '#FFFFFFF5', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20,
    minHeight: 35, paddingHorizontal: 12, boxShadow: '0 2px 9px #0D2A5B28' },
  tryText: { color: colors.blueDeep, fontSize: 13, fontWeight: '700' },
  counter: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#071A34AC',
    paddingHorizontal: 11, minHeight: 32, borderRadius: 17 },
  count: { color: 'white', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  dark: { flex: 1, backgroundColor: '#070F1D' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 17, height: 54 },
  close: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  rail: { flexGrow: 0 },
  thumbs: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 13 },
  thumb: { width: 56, height: 56, borderRadius: 10, borderWidth: 2, borderColor: 'transparent', opacity: .56, overflow: 'hidden' },
  active: { opacity: 1, borderColor: '#8AB4FF' },
});
