import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type Product, type TryOnResult } from './api';
import { ShoppingText } from './shopping-text';
import { Button, Card, colors, Notice, SectionLabel, styles } from './ui';

export function TryOnPreview({ result, showStylistNote = true }: { result: TryOnResult; showStylistNote?: boolean }) {
  const [imageError, setImageError] = useState(false);
  const imageUrl = result.imageDataUrl ?? result.imageUrl;
  const comparison = result.mode === 'COMPARE_AB';
  const choices = result.products?.slice(0, 2) ?? [];
  return <View style={preview.content}>
    {imageUrl && !imageError ? <Image source={imageUrl} style={[preview.image, { aspectRatio: comparison ? 4 / 3 : 3 / 4 }]}
      contentFit="contain" cachePolicy="none" onError={() => setImageError(true)}
      accessibilityLabel={comparison ? 'Ảnh thử đồ so sánh mẫu A và mẫu B' : 'Ảnh thử đồ AI'} />
      : <Notice error="Chưa hiển thị được ảnh thử đồ. Hãy thử tạo ảnh lại." />}
    {comparison && choices.length === 2 && <View style={styles.row}>
      {choices.map((item, index) => <View key={item.id} style={[styles.flex, preview.caption]}>
        <Text style={styles.label}>{index === 0 ? 'Mẫu A' : 'Mẫu B'}</Text>
        <Text style={styles.muted} numberOfLines={2}>{item.name}</Text>
      </View>)}
    </View>}
    {showStylistNote && result.stylistNote && <ShoppingText value={result.stylistNote} />}
    {result.sizeRecommendation && <Text style={styles.label}>{result.sizeRecommendation}</Text>}
    {result.disclaimer && <Text style={styles.muted}>{result.disclaimer}</Text>}
  </View>;
}

export function TryOn({ products }: { products: Product[] }) {
  const router = useRouter();
  const options = products.filter((item) => item.category === 'FASHION');
  if (!options.length) return null;
  const isCompare = options.length >= 2;
  const ids = options.slice(0, isCompare ? 2 : 3).map(({ id }) => id).join(',');

  return (
    <Card>
      <View style={styles.between}>
        <SectionLabel icon="shirt-outline" title="Phòng Thử Đồ Ảo AI MIXI" />
        <Ionicons name="sparkles" size={16} color={colors.blueDeep} />
      </View>
      <Text style={styles.muted} numberOfLines={2}>
        {options.map((item) => item.name).join(' · ')}
      </Text>
      <Button
        title={isCompare ? 'So sánh mặc thử A vs B trong Gương AI' : 'Mở Phòng Thử Đồ toàn màn hình'}
        icon="sparkles-outline"
        onPress={() =>
          router.push({
            pathname: '/try-on',
            params: { ids, mode: isCompare ? 'COMPARE_AB' : 'OUTFIT' },
          })
        }
      />
    </Card>
  );
}

const preview = StyleSheet.create({
  content: { gap: 8 },
  image: { width: '100%', backgroundColor: colors.canvas, borderRadius: 14 },
  caption: { padding: 9, backgroundColor: colors.mist, borderRadius: 10 },
});
