import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { api, queryString, type Address } from './api';
import { Button, Field, Notice, styles } from './ui';

interface Place {
  placeId: string;
  description: string;
  province: string;
}

type Geocoded = Pick<Address, 'addressLine' | 'province' | 'lat' | 'lng'>;

export const blankAddress: Address = { recipientName: '', phone: '', province: '', addressLine: '' };

export function validAddress(address: Address): boolean {
  return Boolean(address.recipientName.trim() && /^(?:\+84|0)\d{9}$/.test(address.phone.replace(/[ .-]/g, '')) &&
    address.province.trim() && address.addressLine.trim());
}

export function AddressFields({ value, onChange, location = true }: {
  value: Address; onChange: (value: Address) => void; location?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [locating, setLocating] = useState(false);
  const latestAddress = useRef(value);
  latestAddress.current = value;

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const places = useQuery({
    queryKey: ['places', query],
    enabled: location && query.length >= 3,
    queryFn: ({ signal }) => api<{ predictions: Place[] }>('/shipping/places/autocomplete' + queryString({ q: query }), { signal }),
  });

  async function locate(placeId?: string) {
    setError(null);
    setLocating(true);
    try {
      let searchParams;
      if (placeId) {
        searchParams = { placeId };
      } else {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) throw new Error('Bạn vẫn có thể nhập địa chỉ nhận hàng thủ công.');
        const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        searchParams = { lat: coords.latitude, lng: coords.longitude };
      }
      const next = await api<Geocoded>('/shipping/places/geocode' + queryString(searchParams));
      onChange({ ...latestAddress.current, ...next });
      setSearch('');
      setQuery('');
    } catch (cause) {
      setError(cause);
    } finally {
      setLocating(false);
    }
  }

  return <View style={{ gap: 9 }}>
    <Field label="Họ tên người nhận" value={value.recipientName} onChangeText={(recipientName) => onChange({ ...value, recipientName })} />
    <Field label="Số điện thoại" value={value.phone} onChangeText={(phone) => onChange({ ...value, phone })} keyboardType="phone-pad" />
    {location && <>
      <Field label="Tìm địa chỉ trên bản đồ" value={search} onChangeText={setSearch} placeholder="Tên đường hoặc địa điểm" />
      {!!query && (places.data?.predictions ?? []).slice(0, 5).map((place) => <Button key={place.placeId} title={place.description}
        tone="quiet" disabled={locating} onPress={() => void locate(place.placeId)} />)}
      <Button title="Dùng vị trí hiện tại" icon="locate-outline" tone="quiet" busy={locating} onPress={() => void locate()} />
    </>}
    <Field label="Tỉnh / Thành phố" value={value.province} editable={!locating}
      onChangeText={(province) => onChange({ ...value, province, lat: null, lng: null })} />
    <Field label="Số nhà, đường, phường/xã" value={value.addressLine} editable={!locating}
      onChangeText={(addressLine) => onChange({ ...value, addressLine, lat: null, lng: null })} />
    {value.lat != null && value.lng != null && <Text style={styles.success}>Đã định vị địa chỉ</Text>}
    <Notice error={error ?? places.error} />
  </View>;
}
