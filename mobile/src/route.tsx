import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline as MapPolyline, type LatLng } from 'react-native-maps';
import Svg, { Circle, Polyline, Rect } from 'react-native-svg';
import { Button, colors, Notice, styles } from './ui';

export function decodePolyline(encoded: string): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  let lat = 0;
  let lng = 0;
  let offset = 0;

  function next() {
    let shift = 0;
    let result = 0;
    for (; offset < encoded.length && shift <= 30; shift += 5) {
      const byte = encoded.charCodeAt(offset++) - 63;
      if (byte < 0 || byte > 63) return null;
      result |= (byte & 31) << shift;
      if (byte < 32) return (result & 1) ? ~(result >> 1) : result >> 1;
    }
    return null;
  }

  while (offset < encoded.length && points.length < 12_000) {
    const latDelta = next();
    const lngDelta = next();
    if (latDelta === null || lngDelta === null) return [];
    lat += latDelta;
    lng += lngDelta;
    if (Math.abs(lat) > 9_000_000 || Math.abs(lng) > 18_000_000) return [];
    points.push([lat / 100_000, lng / 100_000]);
  }
  return points;
}

function estimatedRoute(route: Array<[number, number]>) {
  const [start, middle, end] = route;
  return route.length < 3 || (route.length === 3 &&
    Math.abs((start[0] + end[0]) / 2 - middle[0]) <= .00001 &&
    Math.abs((start[1] + end[1]) / 2 - middle[1]) <= .00001);
}

function geometry(route: Array<[number, number]>) {
  const latitudes = route.map(([lat]) => lat);
  const longitudes = route.map(([, lng]) => lng);
  const south = Math.min(...latitudes);
  const west = Math.min(...longitudes);
  const latitudeSpan = Math.max(...latitudes) - south;
  const longitudeSpan = Math.max(...longitudes) - west;
  const latitude = south + latitudeSpan / 2;
  const longitude = west + longitudeSpan / 2;
  const longitudeScale = Math.cos(latitude * Math.PI / 180);
  const scale = Math.min(292 / Math.max(longitudeSpan * longitudeScale, .00001), 128 / Math.max(latitudeSpan, .00001));
  const plotted = route.map(([lat, lng]) => [
    160 + (lng - longitude) * longitudeScale * scale,
    80 - (lat - latitude) * scale,
  ]);
  const region = {
    latitude, longitude,
    latitudeDelta: Math.max(latitudeSpan * 1.9, longitudeSpan * longitudeScale * 1.2, .012),
    longitudeDelta: Math.max(longitudeSpan * 1.6, latitudeSpan * 2, .018),
  };
  return { plotted, region, coordinates: route.map(([latitude, longitude]): LatLng => ({ latitude, longitude })) };
}

const kilometers = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

function RouteMap({ route, estimated }: { route: Array<[number, number]>; estimated: boolean }) {
  const { plotted, region, coordinates } = useMemo(() => geometry(route), [route]);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const nativeMap = Platform.OS !== 'web' && !mapUnavailable;
  useEffect(() => {
    if (!nativeMap || mapLoaded) return;
    const timeout = setTimeout(() => setMapUnavailable(true), 8_000);
    return () => clearTimeout(timeout);
  }, [mapLoaded, nativeMap]);
  const last = coordinates.length - 1;
  const color = estimated ? colors.muted : colors.blue;
  if (nativeMap) return <View style={map.frame}>
    <MapView accessibilityLabel="Bản đồ tuyến giao hàng" style={StyleSheet.absoluteFill} initialRegion={region}
      rotateEnabled={false} pitchEnabled={false} toolbarEnabled={false} moveOnMarkerPress={false}
      onMapReady={Platform.OS === 'ios' ? () => setMapLoaded(true) : undefined}
      onMapLoaded={() => setMapLoaded(true)}>
      <MapPolyline coordinates={coordinates} strokeColor={color} strokeWidth={4} lineDashPattern={estimated ? [7, 4] : undefined} />
      <Marker coordinate={coordinates[0]} title="Điểm lấy hàng" pinColor="blue" />
      <Marker coordinate={coordinates[last]} title="Điểm giao hàng" pinColor="orange" />
    </MapView>
    {!mapLoaded && <Text accessibilityLiveRegion="polite" style={map.loading}>Đang tải bản đồ…</Text>}
  </View>;
  return <View>
    <Svg accessibilityLabel="Sơ đồ lộ trình giao hàng" width="100%" height={160} viewBox="0 0 320 160">
      <Rect width="320" height="160" rx="14" fill={colors.mist} />
      <Polyline points={plotted.map((pair) => pair.join(',')).join(' ')} fill="none" stroke={color}
        strokeWidth="4" strokeLinejoin="round" strokeDasharray={estimated ? '7 4' : undefined} />
      <Circle cx={plotted[0][0]} cy={plotted[0][1]} r="6" fill={colors.blueDeep} />
      <Circle cx={plotted[last][0]} cy={plotted[last][1]} r="6" fill={colors.orange} />
    </Svg>
    <Text accessibilityLiveRegion="polite" style={styles.muted}>Bản đồ nền chưa tải được. Đang hiển thị sơ đồ lộ trình.</Text>
  </View>;
}

export function RoutePreview({ encoded, distanceKm, estimated }: { encoded: string; distanceKm?: number; estimated?: boolean }) {
  const [linkError, setLinkError] = useState<unknown>(null);
  const route = useMemo(() => decodePolyline(encoded), [encoded]);
  if (route.length < 2) return <Text style={styles.muted}>Lộ trình sẽ xuất hiện khi có dữ liệu giao hàng.</Text>;
  const start = route[0];
  const end = route[route.length - 1];
  const approximate = estimated ?? estimatedRoute(route);
  const distance = typeof distanceKm === 'number' && Number.isFinite(distanceKm) && distanceKm >= 0
    ? ' · ' + kilometers.format(distanceKm) + ' km' : '';
  return <View style={map.preview}>
    <Text style={styles.label}>{approximate ? 'Tuyến ước tính' : 'Tuyến giao hàng'}{distance}</Text>
    <RouteMap key={start.join(',') + ':' + end.join(',')} route={route} estimated={approximate} />
    <View style={styles.wrap}>
      <Text style={styles.muted}><Text style={map.pickup}>●</Text> Điểm lấy hàng</Text>
      <Text style={styles.muted}><Text style={map.delivery}>●</Text> Điểm giao hàng</Text>
    </View>
    <Button title="Mở bản đồ chỉ đường" icon="map-outline" tone="quiet" onPress={() => {
      setLinkError(null);
      void Linking.openURL('https://www.google.com/maps/dir/?api=1&origin=' + start.join(',') + '&destination=' + end.join(',')).catch(() => {
        setLinkError('Chưa mở được bản đồ chỉ đường. Hãy thử lại.');
      });
    }} />
    <Notice error={linkError} />
  </View>;
}

const map = StyleSheet.create({
  preview: { gap: 8 },
  pickup: { color: colors.blueDeep },
  delivery: { color: colors.orange },
  frame: { height: 214, backgroundColor: colors.mist, borderRadius: 14, overflow: 'hidden' },
  loading: { alignSelf: 'center', marginTop: 12, padding: 7, borderRadius: 8, backgroundColor: colors.paper,
    color: colors.muted, overflow: 'hidden' },
});
