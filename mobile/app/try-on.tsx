import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { MotionPress as Pressable, Reveal, useMotionLoop, useReducedMotion } from '../src/motion';
import { StudioArt, StudioRack, StudioZoom } from '../src/ai-studio';
import { OutfitPicker } from '../src/outfit-picker';
import { matchesSize } from '../src/ai-shopping';
import { SheetModal, SheetPanel } from '../src/motion-sheet';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  aiBase,
  api,
  coverPhoto,
  mobileStorageKey,
  productPrice,
  vnd,
  type Cart,
  type ItemKey,
  type Product,
  type TryOnResult,
} from '../src/api';
import { SpringPressable } from '../src/campaign-1212-widgets';
import { cartWriteScope, writeCart } from '../src/cart-update';
import { searchCatalog } from '../src/discovery';
import { GradientFill } from '../src/gradient';
import { appendImage, selectImage } from '../src/media';
import { useBuyerAction, useLocalList } from '../src/session';
import { colors, confirmHaptic, Loading, styles, type Icon } from '../src/ui';

type TryOnMode = 'OUTFIT' | 'COMPARE_AB';
type TryOnGender = 'MALE' | 'FEMALE' | 'UNISEX';
type TryOnScene = 'STUDIO' | 'STREET' | 'CAFE' | 'OFFICE' | 'PARTY' | 'BEACH';
type WardrobeSource = 'ALL' | 'CART' | 'SAVED';
type SlotFilter = 'ALL' | 'TOP' | 'BOTTOM' | 'DRESS' | 'OUTER' | 'BAG';

interface SavedProfile {
  gender: TryOnGender;
  heightCm: number;
  weightKg: number;
}

interface LookbookItem {
  id: string;
  result: TryOnResult;
  items: Product[];
  scene: TryOnScene;
  mode: 'OUTFIT' | 'COMPARE_AB' | 'PERSONAL';
  original?: string;
  suggestion: string;
}

const SCENES: Array<{ code: TryOnScene; label: string; icon: Icon }> = [
  { code: 'STUDIO', label: 'Studio', icon: 'sparkles-outline' },
  { code: 'STREET', label: 'Đường phố', icon: 'walk-outline' },
  { code: 'CAFE', label: 'Quán Cafe', icon: 'cafe-outline' },
  { code: 'OFFICE', label: 'Công sở', icon: 'briefcase-outline' },
  { code: 'PARTY', label: 'Dự tiệc', icon: 'wine-outline' },
  { code: 'BEACH', label: 'Phố biển', icon: 'sunny-outline' },
];

const QUICK_NOTES = ['Sơ vin gọn', 'Oversize năng động', 'Thanh lịch đi làm', 'Dự tiệc tối'];

const SLOT_FILTERS: Array<{ key: SlotFilter; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'TOP', label: 'Áo' },
  { key: 'BOTTOM', label: 'Quần' },
  { key: 'DRESS', label: 'Váy' },
  { key: 'OUTER', label: 'Khoác' },
  { key: 'BAG', label: 'Phụ kiện' },
];

function isOuterwearTryOnItem(p: Pick<Product, 'name' | 'subCategory'>): boolean {
  const low = `${p.name} ${p.subCategory || ''}`.toLowerCase();
  return !/(quần lót|đồ lót|boxer|sịp|bra\b|áo lót|áo ngực|lót nam|lót nữ|underwear|briefs|tất cổ|vớ cổ)/.test(low);
}

function inferSlot(p: Pick<Product, 'name' | 'subCategory'>): SlotFilter {
  const low = `${p.name} ${p.subCategory || ''}`.toLowerCase();
  if (!isOuterwearTryOnItem(p)) return 'BAG';
  if (/(balo|túi|bag|tote|ví|cặp|mũ|nón|dép|giày|sandal)/.test(low)) return 'BAG';
  if (/(váy|đầm|chân váy|dress|skirt)/.test(low)) return 'DRESS';
  if (/(khoác|jacket|blazer|vest|cardigan|hoodie|măng tô|phao)/.test(low)) return 'OUTER';
  if (/(quần|jeans|denim|short|kaki|jogger|âu|ống rộng|ống suông)/.test(low)) return 'BOTTOM';
  return 'TOP';
}

function slotLabel(slot: SlotFilter) {
  if (slot === 'TOP') return 'Áo';
  if (slot === 'BOTTOM') return 'Quần';
  if (slot === 'DRESS') return 'Váy';
  if (slot === 'OUTER') return 'Khoác';
  if (slot === 'BAG') return 'Phụ kiện';
  return 'Đồ';
}

function estimateBody(gender: TryOnGender, heightCm: number, weightKg: number) {
  const hM = Math.max(1.35, Math.min(2.05, heightCm / 100));
  const bmi = weightKg / (hM * hM);
  const build =
    bmi < 18.8 ? 'Mảnh mai' : bmi < 22.8 ? 'Cân đối' : bmi < 25.8 ? 'Khỏe khoắn' : 'Đầy đặn';

  let size = 'L';
  if (gender === 'FEMALE') {
    if (heightCm <= 158 && weightKg <= 48) size = 'S';
    else if (heightCm <= 165 && weightKg <= 56) size = 'M';
    else if (heightCm <= 172 && weightKg <= 65) size = 'L';
    else size = 'XL';
  } else {
    if (heightCm <= 165 && weightKg <= 56) size = 'S';
    else if (heightCm <= 171 && weightKg <= 64) size = 'M';
    else if (heightCm <= 178 && weightKg <= 74) size = 'L';
    else if (heightCm <= 184 && weightKg <= 84) size = 'XL';
    else size = 'XXL';
  }
  return { build, targetSize: size };
}

const emptyProducts: Product[] = [];

export default function VirtualTryOnScreen() {
  const { accountId, loading } = useBuyerAction();
  const { productId, ids, mode } = useLocalSearchParams();
  if (loading) return <Loading />;
  return <FittingRoom key={JSON.stringify([accountId, productId, ids, mode])} account={accountId ?? 'guest'} />;
}

function FittingRoom({ account }: { account: string }) {
  const profileKey = mobileStorageKey('mixi.tryon.bodyProfile.v2.' + account);
  const request = useRef<AbortController | null>(null);
  const screen = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [checkout, setCheckout] = useState<{ items: Product[]; sizes: Record<string, string> }>();
  const [showNote, setShowNote] = useState(false);
  useEffect(() => () => request.current?.abort(), []);

  const params = useLocalSearchParams<{ productId?: string; ids?: string; mode?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const buyer = useBuyerAction();
  const queryClient = useQueryClient();
  const favorites = useLocalList('favorites', buyer.accountId);

  const [mode, setMode] = useState<TryOnMode>(params.mode === 'COMPARE_AB' ? 'COMPARE_AB' : 'OUTFIT');
  const [scene, setScene] = useState<TryOnScene>('STUDIO');
  const [customNote, setCustomNote] = useState('');
  const [gender, setGender] = useState<TryOnGender>('UNISEX');
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(60);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const [photo, setPhoto] = useState<ImagePickerAsset | null>(null);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);

  const [rack, setRack] = useState<Product[]>([]);
  const [hydratedParams, setHydratedParams] = useState(false);
  const [source, setSource] = useState<WardrobeSource>('ALL');
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('ALL');
  const [queryText, setQueryText] = useState('');

  const [lookbook, setLookbook] = useState<LookbookItem[]>([]);
  const [activeLookId, setActiveLookId] = useState<string | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean; showCart?: boolean } | null>(null);

  const reduced = useReducedMotion();

  // Load saved body profile from AsyncStorage once
  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(profileKey)
      .then((raw) => {
        if (!alive || !raw) return;
        const parsed = JSON.parse(raw) as Partial<SavedProfile>;
        if (parsed.gender === 'MALE' || parsed.gender === 'FEMALE' || parsed.gender === 'UNISEX') {
          setGender(parsed.gender);
        }
        if (typeof parsed.heightCm === 'number') setHeightCm(Math.max(140, Math.min(200, Math.round(parsed.heightCm))));
        if (typeof parsed.weightKg === 'number') setWeightKg(Math.max(35, Math.min(120, Math.round(parsed.weightKg))));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setProfileLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [profileKey]);

  // Auto-save body profile whenever adjusted
  useEffect(() => {
    if (!profileLoaded) return;
    void AsyncStorage.setItem(profileKey, JSON.stringify({ gender, heightCm, weightKg })).catch(() => {});
  }, [profileKey, gender, heightCm, weightKg, profileLoaded]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4_000);
    return () => clearTimeout(t);
  }, [toast]);

  const catalogQuery = useQuery({
    queryKey: ['tryon-fashion-catalog'],
    queryFn: ({ signal }) =>
      searchCatalog(
        { q: undefined, categorySlug: undefined, category: 'FASHION', gender: undefined, subCategory: undefined },
        signal,
      ),
    staleTime: 5 * 60_000,
  });

  const cartQuery = useQuery({
    queryKey: ['cart', buyer.accountId],
    queryFn: ({ signal }) => api<Cart>('/cart', { signal, token: buyer.token }),
    enabled: Boolean(buyer.token && focused),
    staleTime: 30_000,
  });

  const cartCount = cartQuery.data?.shopGroups.reduce(
    (sum, g) => sum + g.items.reduce((sub, i) => sub + i.quantity, 0),
    0,
  ) ?? 0;

  const cartProductIds = useMemo(
    () => [...new Set((cartQuery.data?.shopGroups ?? []).flatMap((g) => g.items.map((i) => i.productId)))],
    [cartQuery.data?.shopGroups],
  );

  const fashionCatalog = useMemo(
    () => (catalogQuery.data ?? emptyProducts).filter((p) => p.category === 'FASHION'),
    [catalogQuery.data],
  );

  // Hydrate incoming productId / ids from PDP, Home, or AI Chat
  useEffect(() => {
    if (hydratedParams || !fashionCatalog.length) return;
    const incoming: string[] = [];
    if (params.productId) incoming.push(params.productId);
    if (params.ids) {
      for (const id of params.ids.split(',')) {
        const clean = id.trim();
        if (clean && !incoming.includes(clean)) incoming.push(clean);
      }
    }
    if (incoming.length) {
      const found = incoming
        .map((id) => fashionCatalog.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, mode === 'COMPARE_AB' ? 2 : 3);
      if (found.length) {
        setRack(found);
        setHydratedParams(true);
        return;
      }
    }
    const starter = fashionCatalog.find((p) => inferSlot(p) === 'TOP') ?? fashionCatalog[0];
    if (starter && !incoming.length) setRack([starter]);
    if (incoming.length) setToast({ text: 'Mẫu này không còn trong tủ đồ. Hãy chọn mẫu khác.', isError: true });
    setHydratedParams(true);
  }, [fashionCatalog, hydratedParams, mode, params.ids, params.productId]);

  const { build, targetSize } = useMemo(
    () => estimateBody(gender, heightCm, weightKg),
    [gender, heightCm, weightKg],
  );

  const filteredCatalog = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return fashionCatalog.filter((p) => {
      if (source === 'CART' && !cartProductIds.includes(p.id)) return false;
      if (source === 'SAVED' && !favorites.items.includes(p.id)) return false;
      if (slotFilter !== 'ALL' && inferSlot(p) !== slotFilter) return false;
      if (q && !`${p.name} ${p.brand || ''} ${p.shopName} ${p.subCategory || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cartProductIds, fashionCatalog, favorites.items, queryText, slotFilter, source]);

  const generateMutation = useMutation({
    mutationFn: async (signal: AbortSignal) => {
      const effectiveMode: 'OUTFIT' | 'COMPARE_AB' | 'PERSONAL' =
        mode === 'COMPARE_AB' ? 'COMPARE_AB' : photo ? 'PERSONAL' : 'OUTFIT';
      const form = new FormData();
      form.append('productIds', JSON.stringify(rack.map((p) => p.id)));
      form.append('mode', effectiveMode);
      form.append('gender', gender);
      form.append('scene', scene);
      form.append('heightCm', String(heightCm));
      form.append('weightKg', String(weightKg));
      if (customNote.trim()) form.append('customNote', customNote.trim());
      if (photo) appendImage(form, 'personImage', photo);
      const res = await api<TryOnResult>('/harness/try-on', {
        base: aiBase, signal,
        data: form,
        timeoutMs: 90_000,
      });
      if (signal.aborted) throw new Error('Đã dừng');
      if (!res.imageDataUrl && !res.imageUrl) throw new Error(res.message || 'Chưa nhận được ảnh. Hãy thử lại.');
      return { res, effectiveMode, snapshotItems: [...rack], snapshotScene: scene, original: photo?.uri, suggestion: targetSize };
    },
    onSuccess: ({ res, effectiveMode, snapshotItems, snapshotScene, original, suggestion }, signal) => {
      if (signal.aborted) return;
      const entry: LookbookItem = {
        id: `look_${Date.now()}`,
        result: res,
        items: snapshotItems,
        scene: snapshotScene,
        mode: effectiveMode,
        original, suggestion,
      };
      setLookbook((prev) => [entry, ...prev].slice(0, 12));
      setActiveLookId(entry.id);
      setShowNote(false);
      screen.current?.scrollTo({ y: 0, animated: !reduced });
      confirmHaptic();
    },
    onError: (err, signal) => {
      if (signal.aborted) return;
      setToast({
        text: err instanceof Error ? err.message : 'Chưa tạo được ảnh mặc thử. Hãy thử lại.',
        isError: true,
      });
    },
    onSettled: () => { request.current = null; },
  });

  function generate() {
    if (request.current || generateMutation.isPending) return;
    request.current = new AbortController();
    screen.current?.scrollTo({ y: 0, animated: !reduced });
    generateMutation.mutate(request.current.signal);
  }

  useEffect(() => {
    setActiveLookId(null);
    setShowNote(false);
  }, [gender, heightCm, weightKg, customNote, photo]);


  const maxRack = mode === 'COMPARE_AB' ? 2 : 3;

  const toggleRackItem = useCallback(
    (item: Product) => {
      setActiveLookId(null);
      void Haptics.selectionAsync();
      setRack((prev) => {
        if (prev.some((p) => p.id === item.id)) return prev.filter((p) => p.id !== item.id);
        if (prev.length >= maxRack) return [...prev.slice(1), item];
        return [...prev, item];
      });
    },
    [maxRack],
  );

  function handleAutoOutfit() {
    setActiveLookId(null);
    const safeCatalog = fashionCatalog.filter(isOuterwearTryOnItem);
    const basePool = safeCatalog.length >= 3 ? safeCatalog : fashionCatalog;
    if (!basePool.length) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const genderPool =
      gender === 'UNISEX'
        ? basePool
        : basePool.filter((p) => !p.targetGender || p.targetGender === gender || p.targetGender === 'UNISEX');
    const pool = genderPool.length >= 3 ? genderPool : basePool;
    const tops = pool.filter((p) => inferSlot(p) === 'TOP');
    const bottoms = pool.filter((p) => inferSlot(p) === 'BOTTOM' || inferSlot(p) === 'DRESS');
    const outers = pool.filter((p) => inferSlot(p) === 'OUTER');
    const pick = <T,>(arr: T[]) => (arr.length ? arr[Math.floor(Math.random() * arr.length)] : undefined);

    if (mode === 'COMPARE_AB') {
      const shuffled = [...(tops.length >= 2 ? tops : pool)].sort(() => Math.random() - 0.5);
      setRack(shuffled.slice(0, 2));
      setToast({ text: 'Đã chọn nhanh 2 mẫu đối chiếu A vs B!' });
      return;
    }

    const next: Product[] = [];
    const top = pick(tops) ?? pick(pool);
    if (top) next.push(top);
    const bot = pick(bottoms.filter((b) => !next.some((x) => x.id === b.id)));
    if (bot) next.push(bot);
    const out = pick(outers.filter((o) => !next.some((x) => x.id === o.id)));
    if (out && next.length < 3) next.push(out);
    setRack(next.slice(0, 3));
    setToast({ text: `Đã chọn ngẫu nhiên ${next.length} món để bạn phối thử.` });
  }

  async function handlePickPhoto(useCamera: boolean) {
    setPickingPhoto(true);
    try {
      const picked = await selectImage(useCamera);
      if (picked) {
        setPhoto(picked);
        setActiveLookId(null);
        setProfileSheetOpen(false);
        setToast({ text: 'Đã chọn ảnh. Ảnh chỉ được gửi khi bạn nhấn mặc thử.' });
        confirmHaptic();
      }
    } catch (err) {
      setToast({ text: err instanceof Error ? err.message : 'Không chọn được ảnh.', isError: true });
    } finally {
      setPickingPhoto(false);
    }
  }

  function removePhoto() {
    setPhoto(null);
    setLookbook(prev => prev.filter(look => !look.original));
  }

  const activeLook = useMemo(
    () => lookbook.find((l) => l.id === activeLookId) ?? null,
    [lookbook, activeLookId],
  );

  const addOutfitItem = useMutation({
    scope: cartWriteScope(buyer.accountId),
    mutationFn: (payload: ItemKey) => writeCart(queryClient, buyer.accountId, () =>
      api<Cart>('/cart/items', { token: buyer.token, data: payload })),
  });

  function chooseOutfit(items: Product[]) {
    if (items.length && buyer.requireToken('/try-on')) {
      setCheckout({ items, sizes: Object.fromEntries(rows.map(r => [r.item.id, r.size])) });
    }
  }

  const activeResultImg = activeLook?.result.imageDataUrl ?? activeLook?.result.imageUrl ?? null;
  const mirrorWidth = width - 20;
  const mirrorHeight = activeLook ? Math.min(480, Math.max(314, mirrorWidth * (activeLook.mode === 'COMPARE_AB' ? .78 : 1.05))) : Math.min(366, Math.max(280, mirrorWidth * .82));
  const scan = useMotionLoop(1500, generateMutation.isPending, true);
  const beam = useAnimatedStyle(() => ({
    transform: [{ translateY: 18 + scan.get() * (Math.max(80, mirrorHeight - 30) - 18) }],
  }));
  const needsPair = mode === 'COMPARE_AB' && rack.length !== 2;
  const compareResult = activeLook?.mode === 'COMPARE_AB';
  const canGenerate = rack.length > 0 && !needsPair && !generateMutation.isPending;
  const note = activeLook?.result.stylistNote?.replace(/\*\*/g, '').split('\n')
    .filter(line => !/Đã tạo ảnh|gợi ý chọn size/i.test(line)).join('\n').trim();
  const sizeAdvice = activeLook?.result.sizeRecommendation?.replace(/\*\*/g, '').trim();
  const sizes = [...(sizeAdvice ?? '').matchAll(/khuyên chọn size\s+(\w+)\b/gi)].map(match => match[1].toUpperCase());
  const rows = activeLook?.items.map((item, i) => {
    const size = sizes.length === activeLook.items.length ? sizes[i] : activeLook.suggestion;
    return { item, size, available: item.variants.some(v => matchesSize(v, size)) };
  }) ?? [];
  const pending = generateMutation.isPending;

  return (
    <View style={t.page}>
      <StatusBar style="dark" />

      <View style={[t.header, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/')} accessibilityLabel="Quay lại" style={t.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.navy} />
        </Pressable>
        <View style={styles.flex}>
          <Text style={t.headerTitle} numberOfLines={1}>Phòng thử đồ</Text>
          <Text style={t.byline}>MIXI AI Studio</Text>
        </View>
        <Pressable disabled={pending} onPress={() => setProfileSheetOpen(true)} style={t.profilePillBtn}>
          <Ionicons name="body-outline" size={16} color={colors.blueDeep} />
          <Text style={t.profilePillText}>{heightCm} cm · {targetSize}</Text>
        </Pressable>
        <Pressable accessibilityLabel="Giỏ hàng" onPress={() => router.push('/cart')} style={t.iconBtn}>
          <Ionicons name="bag-handle-outline" size={21} color={colors.navy} />
          {cartCount > 0 && <Text style={t.cartBadge}>{cartCount > 99 ? '99+' : cartCount}</Text>}
        </Pressable>
      </View>

      {!!toast && (
        <View style={[t.toastBar, toast.isError && { backgroundColor: '#9F1239' }]}>
          <Ionicons name={toast.isError ? 'alert-circle' : 'checkmark-circle'} size={15} color="#FDE047" />
          <Text numberOfLines={2} style={t.toastText}>{toast.text}</Text>
          {toast.showCart && (
            <Pressable onPress={() => router.push('/cart')} hitSlop={8}>
              <Text style={t.toastLink}>Xem Giỏ →</Text>
            </Pressable>
          )}
        </View>
      )}

      <ScrollView
        ref={screen} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + 84 }}
      >
        <View style={t.modeRow} pointerEvents={pending ? 'none' : 'auto'}>
          <View style={t.modeSwitch}>
            {(['OUTFIT', 'COMPARE_AB'] as const).map(key => {
              const active = key === mode;
              return <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: active }}
                disabled={pending} onPress={() => {
                  if (active) return;
                  void Haptics.selectionAsync();
                  setActiveLookId(null);
                  setMode(key);
                  if (key === 'COMPARE_AB') setRack(prev => prev.slice(0, 2));
                }} style={[t.modeBtn, active && t.modeBtnActive]}>
                <Ionicons name={key === 'OUTFIT' ? 'shirt-outline' : 'git-compare-outline'} size={16} color={active ? 'white' : '#415783'} />
                <Text style={[t.modeText, active && t.modeTextActive]}>{key === 'OUTFIT' ? 'Phối trang phục' : 'So sánh A/B'}</Text>
              </Pressable>;
            })}
          </View>
        </View>

        {/* FULL-LENGTH SMART MIRROR 3:4 STAGE */}
        <View style={[t.mirrorBox, { height: mirrorHeight }]}>
          <StudioArt />
          <View style={[t.mirrorTopRow, compareResult && { justifyContent: 'flex-end' }]} pointerEvents={pending ? 'none' : 'box-none'}>
            {!compareResult && <View style={t.mirrorTag}>
              <Ionicons name="sparkles" size={13} color="#FFE79A" />
              <Text style={t.mirrorTagText}>{activeLook ? 'Kết quả mặc thử' : photo ? 'Ảnh cá nhân' : 'Ảnh sản phẩm'}</Text>
            </View>}
            {activeResultImg ? <Pressable style={t.mirrorChipBtn} hitSlop={7} onPress={() => setZoomUrl(activeResultImg)}>
              <Ionicons name="expand-outline" size={15} color={colors.navy} />
              <Text style={t.mirrorChipText}>{compareResult ? 'Phóng to' : 'Trước / Sau'}</Text>
            </Pressable> : <Pressable style={t.mirrorChipBtn} hitSlop={7} onPress={() => photo ? removePhoto() : setProfileSheetOpen(true)}>
              <Ionicons name={photo ? 'close' : 'camera-outline'} size={15} color={colors.blueDeep} />
              <Text style={t.mirrorChipText}>{photo ? 'Dùng người mẫu' : 'Dùng ảnh tôi'}</Text>
            </Pressable>}
          </View>
          {activeResultImg ? <Reveal key={activeLookId} style={StyleSheet.absoluteFill} enabled distance={6}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setZoomUrl(activeResultImg)} accessibilityLabel="Xem ảnh toàn màn hình">
              <Image source={activeResultImg} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="none" />
            </Pressable>
          </Reveal> : photo ? <Image source={photo.uri} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="none" />
            : <StudioRack items={rack} compare={mode === 'COMPARE_AB'} open={setZoomUrl} />}
          {!activeResultImg && !photo && <View style={t.captionBar}>
            <Text style={t.caption}>{needsPair ? 'Chọn đủ 2 mẫu để xem cạnh nhau' :
              mode === 'COMPARE_AB' ? 'Hai mẫu trên cùng một người mẫu' : 'Thử với người mẫu theo số đo của bạn'}</Text>
          </View>}
          {/* Generation progress */}
          {generateMutation.isPending && (
            <View style={t.scanOverlay}>
              {!reduced && <Animated.View style={[t.scanBeam, beam]} />}
              <View style={t.scanIconRing}>
                <Ionicons name="sparkles" size={28} color="#FDE047" />
              </View>
              <Text style={t.scanTitle} accessibilityLiveRegion="polite">MIXI AI đang tạo ảnh mặc thử</Text>
              <Text style={t.scanStep}>Bạn có thể dừng chờ và giữ lại trang phục đã chọn.</Text>
            </View>
          )}
        </View>

        <View pointerEvents={pending ? 'none' : 'auto'}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={t.sceneRail}
        >
          {SCENES.map((s) => {
            const active = scene === s.code;
            return (
              <Pressable
                key={s.code}
                onPress={() => {
                  void Haptics.selectionAsync();
                  if (scene !== s.code) setActiveLookId(null);
                  setScene(s.code);
                }}
                style={[t.sceneChip, active && t.sceneChipActive]}
              >
                <Ionicons name={s.icon} size={13} color={active ? '#FFFFFF' : colors.blueDeep} />
                <Text style={[t.sceneChipText, active && t.sceneChipTextActive]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {activeLook && (
          <View style={t.resultCard}>
            <View style={styles.between}>
              <View style={styles.row}>
                <Ionicons name="sparkles" size={17} color={colors.blueDeep} />
                <Text style={t.sectionHead}>Tư vấn mặc thử</Text>
              </View>
              <Pressable accessibilityLabel="Chia sẻ trang phục" style={t.shareSmallBtn} onPress={() => void Share.share({
                message: 'Bộ phối trên MIXI · https://muala.me/try-on?ids=' + activeLook.items.map(i => i.id).join(','),
              })}><Ionicons name="share-social-outline" size={17} color={colors.blueDeep} /></Pressable>
            </View>
            {rows.map(({ item, size, available }, i) => <View key={item.id} style={t.adviceLine}>
              <View style={[t.sampleChip, compareResult && i === 1 && t.sampleB]}>
                <Text style={t.buyOutfitText}>{compareResult ? 'AB'[i] : String(i + 1)}</Text>
              </View>
              <View style={styles.flex}>
                <Text numberOfLines={1} style={t.adviceName}>{item.name.replace(/^\[[^\]]+\]\s*/, '')}</Text>
                <Text style={t.sizeRecText}>{available ? 'Cỡ gợi ý · ' + size : 'Xem bảng cỡ của shop'}</Text>
              </View>
              <Text style={t.advicePrice}>{item.variants.some(v => v.stock > 0) ? vnd(productPrice(item).amount) : 'Hết hàng'}</Text>
            </View>)}
            <Text style={t.stylistNote}>Ảnh và cỡ gợi ý chỉ để tham khảo. Hãy kiểm tra bảng cỡ của shop trước khi mua.</Text>
            {!!(note || sizeAdvice) && <Pressable hitSlop={6} accessibilityRole="button" accessibilityState={{ expanded: showNote }} onPress={() => setShowNote(!showNote)}>
              <Text style={t.clearLink}>{showNote ? 'Thu gọn' : 'Xem thêm tư vấn'}</Text>
              {showNote && <Text style={t.stylistNote}>{[sizeAdvice, note].filter(Boolean).join('\n\n')}</Text>}
            </Pressable>}
          </View>
        )}

        {/* Session Lookbook Strip */}
        {lookbook.length > 0 && (
          <View style={t.lookbookWrap}>
            <View style={styles.between}>
              <Text style={t.sectionHead}>Lookbook đã thử ({lookbook.length})</Text>
              <Pressable onPress={() => setActiveLookId(null)}>
                <Text style={t.clearLink}>Về gương chuẩn bị</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {lookbook.map((entry) => {
                const uri = entry.result.imageDataUrl ?? entry.result.imageUrl;
                const active = entry.id === activeLookId;
                return (
                  <Pressable
                    key={entry.id}
                    onPress={() => {
                      void Haptics.selectionAsync();
                       setMode(entry.mode === 'COMPARE_AB' ? 'COMPARE_AB' : 'OUTFIT');
                       setScene(entry.scene);
                       setShowNote(false);
                       setActiveLookId(entry.id);
                       setRack(entry.items);
                       screen.current?.scrollTo({ y: 0, animated: !reduced });
                    }}
                    style={[t.lookThumb, active && t.lookThumbActive]}
                  >
                    {!!uri && <Image source={uri} style={t.lookThumbImg} cachePolicy="none" contentFit="cover" />}
                    <Text numberOfLines={1} style={t.lookThumbMeta}>
                      {SCENES.find((s) => s.code === entry.scene)?.label || entry.scene}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* ACTIVE GARMENT RACK STRIP */}
        <View style={t.rackCard}>
          <View style={styles.between}>
            <Text style={t.sectionHead}>
              {mode === 'COMPARE_AB' ? `Đang đối chiếu (${rack.length}/2)` : `Đã chọn (${rack.length}/3)`}
            </Text>
            <View style={styles.row}>
              <SpringPressable onPress={handleAutoOutfit} scaleTo={0.94} style={t.miniAutoBtn}>
                <Ionicons name="color-wand" size={12} color={colors.blueDeep} />
                <Text style={t.miniAutoText}>Phối ngẫu nhiên</Text>
              </SpringPressable>
              {rack.length > 0 && (
                <Pressable onPress={() => { setActiveLookId(null); setRack([]); }} hitSlop={6}>
                  <Text style={t.clearLink}>Xóa</Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={t.rackChipRow}>
            {rack.length > 0 ? (
              rack.map((item, idx) => (
                <View key={item.id} style={t.rackChip}>
                  {coverPhoto(item) && <Image source={coverPhoto(item)} style={t.rackChipImg} contentFit="cover" />}
                  <View style={{ flex: 1 }}>
                    <Text style={t.rackChipSlot}>
                      {mode === 'COMPARE_AB' ? `Mẫu ${idx === 0 ? 'A' : 'B'}` : slotLabel(inferSlot(item))}{item.variants.some(v => matchesSize(v, targetSize)) ? ' · Có cỡ ' + targetSize : ''}
                    </Text>
                    <Text numberOfLines={1} style={t.rackChipName}>{item.name}</Text>
                  </View>
                  <Pressable onPress={() => toggleRackItem(item)} accessibilityLabel="Bỏ trang phục" hitSlop={12}>
                    <Ionicons name="close-circle" size={18} color={colors.muted} />
                  </Pressable>
                </View>
              ))
            ) : (
              <Text style={styles.muted}>Chạm chọn 1–3 món Thời trang ở Tủ đồ bên dưới để treo lên kệ.</Text>
            )}
          </View>
        </View>

        {/* SMART WARDROBE PICKER (All 277 Fashion + Cart + Saved + Search + Slot Filters) */}
        <View style={t.wardrobeCard}>
          <View style={t.sourceRow}>
            {(
              [
                { key: 'ALL', label: `Toàn sàn (${fashionCatalog.length})` },
                { key: 'CART', label: `Giỏ hàng (${cartProductIds.length})` },
                { key: 'SAVED', label: `Đã lưu (${favorites.items.length})` },
              ] as const
            ).map((s) => (
              <Pressable
                key={s.key}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSource(s.key);
                }}
                style={[t.sourcePill, source === s.key && t.sourcePillActive]}
              >
                <Text style={[t.sourcePillText, source === s.key && t.sourcePillTextActive]}>{s.label}</Text>
              </Pressable>
            ))}
          </View>

          <View style={t.searchRow}>
            <Ionicons name="search-outline" size={16} color={colors.muted} />
            <TextInput
              value={queryText}
              onChangeText={setQueryText}
              placeholder="Tìm áo thun, sơ mi, quần jeans, váy đầm..."
              placeholderTextColor={colors.muted}
              style={t.searchInput}
            />
            {!!queryText && (
              <Pressable onPress={() => setQueryText('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.muted} />
              </Pressable>
            )}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {SLOT_FILTERS.map((sf) => (
              <Pressable
                key={sf.key}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSlotFilter(sf.key);
                }}
                style={[t.slotPill, slotFilter === sf.key && t.slotPillActive]}
              >
                <Text style={[t.slotPillText, slotFilter === sf.key && t.slotPillTextActive]}>{sf.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {catalogQuery.isError ? <Pressable onPress={() => void catalogQuery.refetch()}>
            <Text style={t.clearLink}>Chưa tải được tủ đồ · Thử lại</Text>
          </Pressable> : catalogQuery.isPending ? (
            <Loading />
          ) : filteredCatalog.length === 0 ? (
            <Text style={[styles.muted, { textAlign: 'center', paddingVertical: 14 }]}>
              Chưa có món Thời trang phù hợp trong mục này.
            </Text>
          ) : (
            <FlatList
              horizontal
              data={filteredCatalog.slice(0, 36)}
              keyExtractor={(item) => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingTop: 2 }}
              initialNumToRender={4}
              maxToRenderPerBatch={4}
              windowSize={3}
              renderItem={({ item }) => {
                const pickedIdx = rack.findIndex((r) => r.id === item.id);
                const picked = pickedIdx !== -1;
                return (
                  <SpringPressable
                    onPress={() => toggleRackItem(item)}
                    scaleTo={0.95}
                    style={[t.garmentTile, picked && t.garmentTilePicked]}
                  >
                    <View style={t.garmentImgBox}>
                      {coverPhoto(item) ? (
                        <Image
                          source={coverPhoto(item)}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={140}
                        />
                      ) : (
                        <Ionicons name="shirt-outline" size={22} color={colors.muted} />
                      )}
                      <View style={t.garmentSlotTag}>
                        <Text style={t.garmentSlotText}>{slotLabel(inferSlot(item))}</Text>
                      </View>
                      {picked && (
                        <View style={t.garmentCheck}>
                          <Text style={t.garmentCheckText}>
                            {mode === 'COMPARE_AB' ? (pickedIdx === 0 ? 'A' : 'B') : '✓'}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text numberOfLines={2} style={t.garmentName}>{item.name}</Text>
                    <Text style={t.garmentPrice}>{vnd(productPrice(item).amount)}</Text>
                  </SpringPressable>
                );
              }}
            />
          )}
        </View>
        </View>
      </ScrollView>

      <View style={[t.stickyFooter, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Pressable disabled={pending} style={t.footerPhotoBtn}
          onPress={() => activeLook ? setActiveLookId(null) : setProfileSheetOpen(true)}>
          <Ionicons name={activeLook ? 'refresh' : 'options-outline'} size={18} color={colors.blueDeep} />
          <Text style={t.footerPhotoText}>{activeLook ? 'Đổi đồ' : 'Số đo'}</Text>
        </Pressable>
        {compareResult && !pending ? rows.map(({ item }, i) => (
          <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Chọn phân loại mẫu ' + 'AB'[i] + ', ' + item.name}
            style={[t.buyOutfitBtn, i === 1 && t.sampleB]} onPress={() => chooseOutfit([item])}>
            <Text style={t.buyOutfitText}>Chọn mẫu {'AB'[i]}</Text>
            <Text style={t.samplePrice}>{item.variants.some(v => v.stock > 0) ? vnd(productPrice(item).amount) : 'Hết hàng'}</Text>
          </Pressable>
        )) : <Pressable accessibilityRole="button" disabled={!pending && !canGenerate}
          onPress={() => {
            if (pending) request.current?.abort();
            else if (activeLook) chooseOutfit(activeLook.items);
            else generate();
          }} style={[t.footerGenerateBtn, !pending && !canGenerate && {opacity: .6}]}>
          <GradientFill horizontal colors={pending ? ['#253354', '#465372'] : ['#0B55DA', '#3B46E7', '#6334C6']} />
          <Ionicons name={pending ? 'stop' : activeLook ? 'bag-add-outline' : 'sparkles'} size={18} color="#FFE79F" />
          <Text style={t.footerGenerateText}>{pending ? 'Dừng chờ' : needsPair ? 'Chọn đủ 2 mẫu' : !rack.length ? 'Chọn trang phục' :
            activeLook ? 'Chọn phân loại để mua' : mode === 'COMPARE_AB' ? 'Thử hai mẫu A/B' :
            photo ? 'Mặc thử trên ảnh của tôi' : `Mặc thử ngay · ${rack.length} món`}</Text>
        </Pressable>}
      </View>
      {checkout && <OutfitPicker items={checkout.items} suggestions={checkout.sizes} close={() => setCheckout(undefined)}
        add={payload => addOutfitItem.mutateAsync(payload)} complete={text => {
          setCheckout(undefined);
          setToast({ text, showCart: true });
          confirmHaptic();
        }} />}

      {/* BODY PROFILE & PERSONAL PHOTO BOTTOM SHEET MODAL */}
      <SheetModal
        visible={profileSheetOpen}
        transparent
        onRequestClose={() => setProfileSheetOpen(false)}
      >
        <View style={t.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setProfileSheetOpen(false)} />
          <SheetPanel style={[t.sheetBox, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={t.sheetHandle} />
            <View style={styles.between}>
              <Text style={t.sheetTitle}>Hồ sơ dáng & Ảnh cá nhân</Text>
              <Pressable onPress={() => setProfileSheetOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
            <View style={t.profileSummaryBox}>
              <View style={{ flex: 1 }}>
                <Text style={t.profileSummaryTitle}>Tự lưu trên máy · Thử đồ 1 chạm</Text>
                <Text style={t.profileSummarySub}>
                  {build} · {heightCm}cm · {weightKg}kg
                </Text>
              </View>
              <View style={t.sizeBadge}>
                <Text style={t.sizeBadgeText}>Size {targetSize}</Text>
              </View>
            </View>

            {/* Gender */}
            <View style={t.genderRow}>
              {(
                [
                  { code: 'MALE', label: 'Nam', h: 173, w: 65 },
                  { code: 'FEMALE', label: 'Nữ', h: 160, w: 49 },
                  { code: 'UNISEX', label: 'Unisex', h: 170, w: 60 },
                ] as const
              ).map((g) => (
                <Pressable
                  key={g.code}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setGender(g.code);
                    setHeightCm(g.h);
                    setWeightKg(g.w);
                  }}
                  style={[t.genderBtn, gender === g.code && t.genderBtnActive]}
                >
                  <Text style={[t.genderText, gender === g.code && t.genderTextActive]}>{g.label}</Text>
                </Pressable>
              ))}
            </View>

            {/* Height & Weight Steppers */}
            <View style={t.stepperGrid}>
              <View style={t.stepperCard}>
                <Text style={t.stepperLabel}>Chiều cao</Text>
                <Text style={t.stepperVal}>{heightCm} cm</Text>
                <View style={t.stepperBtnRow}>
                  <Pressable onPress={() => setHeightCm((h) => Math.max(140, h - 2))} style={t.stepBtn}>
                    <Text style={t.stepBtnText}>−2</Text>
                  </Pressable>
                  <Pressable onPress={() => setHeightCm((h) => Math.min(200, h + 2))} style={t.stepBtn}>
                    <Text style={t.stepBtnText}>+2</Text>
                  </Pressable>
                </View>
              </View>

              <View style={t.stepperCard}>
                <Text style={t.stepperLabel}>Cân nặng</Text>
                <Text style={t.stepperVal}>{weightKg} kg</Text>
                <View style={t.stepperBtnRow}>
                  <Pressable onPress={() => setWeightKg((w) => Math.max(35, w - 2))} style={t.stepBtn}>
                    <Text style={t.stepBtnText}>−2</Text>
                  </Pressable>
                  <Pressable onPress={() => setWeightKg((w) => Math.min(120, w + 2))} style={t.stepBtn}>
                    <Text style={t.stepBtnText}>+2</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Quick Style Notes */}
            <View style={{ gap: 6 }}>
              <Text style={t.stepperLabel}>Phong cách mặc nhanh</Text>
              <View style={styles.wrap}>
                {QUICK_NOTES.map((n) => {
                  const active = customNote === n;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => setCustomNote(active ? '' : n)}
                      style={[t.noteChip, active && t.noteChipActive]}
                    >
                      <Text style={[t.noteChipText, active && t.noteChipTextActive]}>{n}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Personal Photo Upload (Camera + Gallery) */}
            <View style={{ gap: 6 }}>
              <Text style={t.stepperLabel}>Ảnh toàn thân</Text>
              <Text style={t.stylistNote}>Khi bạn bấm mặc thử, ảnh sẽ được gửi cho dịch vụ AI để tạo ảnh mới. Bạn cũng có thể dùng người mẫu có sẵn.</Text>
              <View style={t.photoBtnRow}>
                <SpringPressable
                  disabled={pickingPhoto}
                  onPress={() => void handlePickPhoto(true)}
                  haptic
                  style={t.photoPickBtn}
                >
                  <Ionicons name="camera" size={16} color={colors.blueDeep} />
                  <Text style={t.photoPickText}>Chụp ảnh mới</Text>
                </SpringPressable>
                <SpringPressable
                  disabled={pickingPhoto}
                  onPress={() => void handlePickPhoto(false)}
                  haptic
                  style={t.photoPickBtn}
                >
                  <Ionicons name="images" size={16} color={colors.blueDeep} />
                  <Text style={t.photoPickText}>Chọn từ thư viện</Text>
                </SpringPressable>
              </View>
              {photo && (
                <Pressable onPress={removePhoto} style={{ alignSelf: 'center', paddingTop: 4 }}>
                  <Text style={t.clearLink}>Xóa ảnh cá nhân · Quay lại dùng người mẫu AI</Text>
                </Pressable>
              )}
            </View>
            </ScrollView>
          </SheetPanel>
        </View>
      </SheetModal>

      {zoomUrl && <StudioZoom after={zoomUrl} close={() => setZoomUrl(null)}
        personal={!!activeLook?.original}
        before={activeLook && !compareResult && zoomUrl === activeResultImg ? activeLook.original || coverPhoto(activeLook.items[0]) : undefined} />}
    </View>
  );
}

const t = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F5F7FB' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingBottom: 9,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    elevation: 2,
  },
  iconBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: colors.navy, fontSize: 16, fontWeight: '800' },
  byline: { color: '#2C58C8', fontWeight: '700', fontSize: 11, marginTop: 1 },
  profilePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
  },
  profilePillText: { color: colors.blueDeep, fontSize: 11, fontWeight: '800' },
  cartBadge: {
    position: 'absolute',
    top: 0,
    right: -1,
    minWidth: 16,
    paddingHorizontal: 3.5,
    textAlign: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.red,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.navy,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  toastText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600', flex: 1 },
  toastLink: { color: '#FDE047', fontSize: 12, fontWeight: '800' },

  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 7,
  },
  modeSwitch: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#E8EEF8',
    borderRadius: 10,
    padding: 2.5,
    gap: 2,
  },
  modeBtn: {
    flex: 1, minHeight: 40, justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 8,
  },
  modeBtnActive: { backgroundColor: colors.blueDeep, elevation: 2 },
  modeText: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
  modeTextActive: { color: '#FFFFFF', fontWeight: '800' },
  mirrorBox: {
    marginHorizontal: 10,
    borderRadius: 23, overflow: 'hidden', backgroundColor: '#173482',
    boxShadow: '0 6px 12px #163AD524',
  },
  mirrorTopRow: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mirrorTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0F172ACC',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 99,
  },
  mirrorTagText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' },
  mirrorChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFFF0',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 99,
    elevation: 2,
  },
  mirrorChipText: { color: colors.navy, fontSize: 11, fontWeight: '800' },

  captionBar: { position: 'absolute', bottom: 16, left: 12, right: 12, alignItems: 'center' },
  caption: { fontSize: 12, color: 'white', fontWeight: '600', textAlign: 'center' },
  scanOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10,
    backgroundColor: '#091536CC',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 10,
  },
  scanBeam: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3.5,
    backgroundColor: '#60A5FA',
    elevation: 6,
  },
  scanIconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#2563EB66',
    borderWidth: 2,
    borderColor: '#93C5FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  scanStep: { color: '#BFDBFE', fontSize: 12, fontWeight: '600', textAlign: 'center' },

  sceneRail: { paddingHorizontal: 10, paddingVertical: 9, gap: 6 },
  sceneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 11,
    paddingVertical: 8, minHeight: 40,
    borderRadius: 99,
  },
  sceneChipActive: { backgroundColor: colors.blueDeep, borderColor: colors.blueDeep },
  sceneChipText: { color: colors.ink, fontSize: 11.5, fontWeight: '700' },
  sceneChipTextActive: { color: '#FFFFFF' },

  resultCard: {
    marginHorizontal: 10,
    marginBottom: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 11,
    gap: 8,
  },
  sizeRecRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  sizeRecText: { color: '#1542AD', fontSize: 12.5, lineHeight: 18, fontWeight: '600' },
  adviceLine: { flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#DFE8F9', paddingTop: 8 },
  adviceName: { color: colors.navy, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  advicePrice: { color: colors.navy, fontSize: 13, fontWeight: '700' },
  sampleChip: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1F56D5' },
  sampleB: { backgroundColor: '#B9460A' },
  samplePrice: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '600' },
  stylistNote: { color: '#4A5F81', fontSize: 13, lineHeight: 19 },
  buyOutfitBtn: { flex: 1, minHeight: 52, borderRadius: 13, gap: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1F56D5' },
  buyOutfitText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  shareSmallBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },

  lookbookWrap: {
    marginHorizontal: 10,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 8,
  },
  lookThumb: {
    width: 72,
    borderRadius: 9,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: '#F8FAFC',
  },
  lookThumbActive: { borderColor: colors.blueDeep },
  lookThumbImg: { width: 68, height: 86 },
  lookThumbMeta: { fontSize: 9.5, fontWeight: '700', color: colors.muted, padding: 3, textAlign: 'center' },

  rackCard: {
    marginHorizontal: 10,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 8,
  },
  sectionHead: { color: colors.navy, fontSize: 13.5, fontWeight: '800' },
  miniAutoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  miniAutoText: { color: colors.blueDeep, fontSize: 11, fontWeight: '800' },
  clearLink: { color: colors.blueDeep, fontSize: 11.5, fontWeight: '700' },
  rackChipRow: { gap: 6 },
  rackChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 6,
  },
  rackChipImg: { width: 38, height: 42, borderRadius: 6 },
  rackChipSlot: { color: colors.blueDeep, fontSize: 10, fontWeight: '800' },
  rackChipName: { color: colors.ink, fontSize: 12, fontWeight: '600' },

  wardrobeCard: {
    marginHorizontal: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 8,
  },
  sourceRow: { flexDirection: 'row', gap: 6 },
  sourcePill: {
    flex: 1,
    paddingVertical: 6.5,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  sourcePillActive: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: colors.blueDeep },
  sourcePillText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  sourcePillTextActive: { color: colors.blueDeep, fontWeight: '800' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 38,
  },
  searchInput: { flex: 1, color: colors.ink, fontSize: 12.5, paddingVertical: 0 },
  slotPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  slotPillActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  slotPillText: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
  slotPillTextActive: { color: '#FFFFFF' },

  garmentTile: {
    width: 116,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 5,
    gap: 4,
  },
  garmentTilePicked: { borderColor: colors.blueDeep, backgroundColor: '#F8FAFF' },
  garmentImgBox: {
    width: '100%',
    height: 106,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  garmentSlotTag: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    backgroundColor: '#0F172ACC',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  garmentSlotText: { color: '#FFFFFF', fontSize: 8.5, fontWeight: '800' },
  garmentCheck: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: colors.blueDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  garmentCheckText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' },
  garmentName: { color: colors.ink, fontSize: 11, lineHeight: 14.5, fontWeight: '600', minHeight: 29 },
  garmentPrice: { color: colors.blueDeep, fontSize: 12, fontWeight: '800' },

  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 8,
    backgroundColor: '#FFFFFFF8',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    elevation: 10,
  },
  footerPhotoBtn: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1.2,
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  footerPhotoText: { color: colors.blueDeep, fontSize: 12, fontWeight: '800' },
  footerGenerateBtn: {
    flex: 1,
    minHeight: 48, paddingVertical: 9, paddingHorizontal: 8,
    borderRadius: 11,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    elevation: 3,
  },
  footerGenerateText: { color: 'white', fontSize: 14, fontWeight: '800', flexShrink: 1, textAlign: 'center' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: '#0F172A80',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    maxHeight: '91%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
  },
  sheetTitle: { color: colors.navy, fontSize: 16, fontWeight: '800' },
  profileSummaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 10,
    gap: 10,
  },
  profileSummaryTitle: { color: colors.navy, fontSize: 12.5, fontWeight: '800' },
  profileSummarySub: { color: colors.muted, fontSize: 11.5, marginTop: 2 },
  sizeBadge: {
    backgroundColor: colors.blueDeep,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  sizeBadgeText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },
  genderRow: { flexDirection: 'row', gap: 8 },
  genderBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  genderBtnActive: { backgroundColor: colors.blueDeep },
  genderText: { color: colors.ink, fontSize: 12.5, fontWeight: '700' },
  genderTextActive: { color: '#FFFFFF', fontWeight: '800' },
  stepperGrid: { flexDirection: 'row', gap: 10 },
  stepperCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    gap: 5,
  },
  stepperLabel: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
  stepperVal: { color: colors.blueDeep, fontSize: 18, fontWeight: '900' },
  stepperBtnRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  stepBtn: {
    width: 44,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { color: colors.navy, fontSize: 13, fontWeight: '800' },
  noteChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noteChipActive: { backgroundColor: colors.blueDeep, borderColor: colors.blueDeep },
  noteChipText: { color: colors.ink, fontSize: 11.5, fontWeight: '600' },
  noteChipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  photoBtnRow: { flexDirection: 'row', gap: 8 },
  photoPickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    paddingVertical: 11,
    borderRadius: 11,
  },
  photoPickText: { color: colors.blueDeep, fontSize: 12.5, fontWeight: '800' },
});
