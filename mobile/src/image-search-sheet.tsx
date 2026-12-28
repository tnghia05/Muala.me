import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { coverPhoto, webAsset, type Product } from './api';
import { PhotoSources, type ChatImageSource } from './chat-photos';
import { catalogImage, selectImage } from './media';
import { MotionPress as Pressable } from './motion';
import { SheetModal, SheetPanel } from './motion-sheet';
import { Button, Notice, colors, styles } from './ui';

export function ImageSearchSheet({ samples, close, onSearch }: {
  samples: Product[]; close: () => void; onSearch: (photo: ImagePickerAsset, sampleId?: string) => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const [image, setImage] = useState<ImagePickerAsset>();
  const [sampleId, setSampleId] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [preparing, setPreparing] = useState(false);
  const lock = useRef(false);

  async function choose(source: ChatImageSource) {
    if (lock.current) return;
    lock.current = true;
    setError(undefined);
    setPreparing(true);
    try {
      const picked = typeof source === 'object' ? await catalogImage(source.url) : await selectImage(source === 'camera', true);
      if (picked) {
        setSampleId(typeof source === 'object' ? samples.find(p => webAsset(coverPhoto(p)) === source.url)?.id : undefined);
        setImage(picked);
      }
    } catch (e) {
      setError(e);
    } finally {
      lock.current = false;
      setPreparing(false);
    }
  }

  return <SheetModal onRequestClose={close}>
    <View style={s.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Đóng tìm ảnh" style={StyleSheet.absoluteFill} onPress={close} />
      <SheetPanel style={[s.panel, {paddingBottom: Math.max(bottom, 16)}]}>
        <View style={s.handle} />
        <View style={styles.row}>
          <View style={s.icon}><Ionicons name="scan" size={22} color={colors.blueDeep} /></View>
          <Text style={[s.title, styles.flex]}>{image ? 'Xem lại ảnh' : 'Tìm bằng ảnh AI'}</Text>
          <Pressable accessibilityLabel="Đóng" accessibilityRole="button" onPress={close} hitSlop={10}>
            <Ionicons name="close" color={colors.navy} size={23} />
          </Pressable>
        </View>
        <Notice error={error} />
        {preparing ? <View style={s.loader}><ActivityIndicator color={colors.blueDeep} /><Text style={styles.muted}>Đang chuẩn bị ảnh…</Text></View> :
          image ? <>
            <Image source={image.uri} style={s.preview} contentFit="contain" />
            <Text style={s.note}>MIXI sẽ dùng ảnh này để tìm sản phẩm tương tự trong danh mục.</Text>
            <View style={styles.row}>
              <Button title="Chọn lại" tone="quiet" onPress={() => setImage(undefined)} />
              <View style={styles.flex}>
                <Button title="Tìm mẫu tương tự" icon="search" onPress={() => onSearch(image, sampleId)} />
              </View>
            </View>
          </> : <PhotoSources search choose={choose} cards={samples.slice(0, 12).map(p => ({ imageUrl: coverPhoto(p) }))} />}
      </SheetPanel>
    </View>
  </SheetModal>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(6,20,56,.45)' },
  panel: { borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '91%', backgroundColor: 'white',
    paddingHorizontal: 18, paddingTop: 9, gap: 13 },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 3, backgroundColor: '#D6E2F2' },
  icon: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#EAF2FF', justifyContent: 'center', alignItems: 'center' },
  title: { color: colors.navy, fontSize: 19, fontWeight: '700' },
  loader: { minHeight: 172, alignItems: 'center', justifyContent: 'center', gap: 12 },
  preview: { height: 264, flexShrink: 1, width: '100%', backgroundColor: '#F2F6FC', borderRadius: 17 },
  note: { color: '#465E7B', fontSize: 13, lineHeight: 19 },
});
