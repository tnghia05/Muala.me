import Animated, { useAnimatedReaction, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SheetModal, SheetPanel } from './motion-sheet';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, coverPhoto, productPrice, segment, vnd, type ChatReply, type Product } from './api';
import { MotionPress as Pressable, Reveal, useMotionLoop, useReducedMotion } from './motion';
import { ChatProgress, ReplyActivity, SendGlyph } from './chat-progress';
import { chatHistoryKey, loadChatHistory, rememberChatTurn, resetChatHistory } from './chat-history';
import { GradientFill } from './gradient';
import { catalogImage, selectImage } from './media';
import { PhotoSources, type ChatImageSource } from './chat-photos';
import { useBuyer } from './session';
import { sendShoppingQuestion } from './shopping-chat';
import { Recommendation, ShoppingAnswer } from './chat-answer';
import { conversationScope } from './chat-context';
import { recentCards } from './chat-content';
import { ChatBackdrop, ChatSky } from './chat-backdrop';
import { Mixi, Questions, starterQuestions, Welcome } from './chat-welcome';
import { colors, Loading, Notice, styles, type Icon } from './ui';

interface Turn {
  id: string;
  question: string;
  photo?: ImagePickerAsset;
  hadPhoto?: boolean;
  recentProductId?: string;
  reply?: ChatReply;
  progress?: string;
  preview?: string;
  sentAt?: number;
  receivedAt?: number;
  error?: unknown;
}

// Local timestamps are never persisted. Recycled rows and restored history start at rest.
function isFresh(timestamp?: number) {
  return timestamp !== undefined && Date.now() - timestamp < 800;
}

export function AssistantExperience({
  productId,
  shopName,
  shopId,
  prompt,
  embeddedTab = false,
}: {
  productId?: string;
  shopName?: string;
  shopId?: string;
  prompt?: string;
  embeddedTab?: boolean;
}) {
  const { accountId, loading } = useBuyer();
  const historyKey = chatHistoryKey(accountId);
  const scope = conversationScope(productId, shopId);
  if (loading) return <View style={s.page}><Loading /></View>;
  return (
    <AssistantConversation
      key={historyKey + ':' + scope}
      productId={productId}
      shopId={shopId}
      shopName={shopName}
      initialMessage={prompt?.slice(0, 250) ?? ''}
      historyKey={historyKey}
      scope={scope}
      embeddedTab={embeddedTab}
    />
  );
}

function AssistantConversation({
  productId,
  shopId,
  shopName,
  initialMessage,
  historyKey,
  scope,
  embeddedTab,
}: {
  productId?: string;
  shopId?: string;
  shopName?: string;
  initialMessage: string;
  historyKey: string;
  scope: string;
  embeddedTab: boolean;
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const skyPhase = useMotionLoop(12000);
  const insets = useSafeAreaInsets();
  const sessionId = useRef<string | null>(null);
  const list = useRef<FlatList<Turn>>(null);
  const scrollAfterUpdate = useRef(false);
  const sending = useRef(false);
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  const readingEarlier = useRef(false);
  const selecting = useRef(false);

  const [message, setMessage] = useState(initialMessage);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [photo, setPhoto] = useState<ImagePickerAsset>();
  const [photoError, setPhotoError] = useState<unknown>(null);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyError, setHistoryError] = useState<string>();
  const [showScrollDown, setShowScrollDown] = useState(false);
  const farFromEnd = useSharedValue(false);
  const scrollChat = useAnimatedScrollHandler(e => {
    farFromEnd.set(e.contentSize.height - e.contentOffset.y - e.layoutMeasurement.height > 180);
  });
  useAnimatedReaction(() => farFromEnd.get(), (active, prev) => {
    if (active !== (prev ?? false)) scheduleOnRN(setShowScrollDown, active);
  });

  const active = useIsFocused();
  const lastSaved = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!active || sending.current) return;
    let mounted = true;
    void loadChatHistory(historyKey, scope).then((saved) => {
      if (!mounted || !saved) return;
      const last = saved.turns.at(-1)?.id;
      if (saved.sessionId === sessionId.current && lastSaved.current === last) return;
      lastSaved.current = last;
      sessionId.current = saved.sessionId;
      scrollAfterUpdate.current = saved.turns.length > 0;
      setTurns(saved.turns);
    }).catch(() => {
      if (mounted) setHistoryError('Chưa đọc được lịch sử trên thiết bị.');
    }).finally(() => {
      if (mounted) setHistoryReady(true);
    });
    return () => { mounted = false; };
  }, [historyKey, scope, active]);

  const product = useQuery({
    queryKey: ['product', productId],
    enabled: Boolean(productId),
    queryFn: () => api<Product>('/catalog/products/' + segment(productId!)),
  });

  const send = useMutation({
    mutationFn: async ({ turn, conversationId }: { turn: Turn; conversationId: string }) => {
      const controller = new AbortController();
      requestRef.current = controller;
      const result = await sendShoppingQuestion({
        signal: controller.signal,
        recentProductId: turn.recentProductId,
        question: turn.question,
        photo: turn.photo,
        product: product.data,
        shopId,
        sessionId: conversationId,
        onPreview: reduced ? undefined : preview => {
          if (!readingEarlier.current) scrollAfterUpdate.current = true;
          setTurns(prev => prev.map(item => item.id === turn.id && item.preview !== preview ? { ...item, preview } : item));
        },
        onProgress: progress => {
          if (!readingEarlier.current) scrollAfterUpdate.current = true;
          setTurns(prev => prev.map(item => item.id === turn.id ? { ...item, progress } : item));
        },
      });
      if (controller.signal.aborted) throw new Error('Đã dừng trả lời.');
      return result;
    },
    onSuccess: (reply, { turn: request, conversationId }) => {
      const receivedAt = Date.now();
      lastSaved.current = request.id;
      scrollAfterUpdate.current = !readingEarlier.current;
      setTurns((prev) => prev.map((t) => (t.id === request.id ? { ...t, preview: undefined, progress: undefined, receivedAt, reply } : t)));
      void rememberChatTurn(historyKey, scope, conversationId, {
        id: request.id, question: request.question, hadPhoto: Boolean(request.photo), reply,
      }).then(() => setHistoryError(undefined), () => setHistoryError('Chưa lưu được đoạn chat trên thiết bị.'));
    },
    onError: (error, { turn: request }) => {
      scrollAfterUpdate.current = !readingEarlier.current;
      const reason = requestRef.current?.signal.aborted ? new Error('Bạn đã dừng câu trả lời.') : error;
      setTurns((prev) => prev.map((t) => (t.id === request.id ? { ...t, preview: undefined, progress: undefined, error: reason } : t)));
    },
    onSettled: () => { sending.current = false; },
  });

  function ask(next = message) {
    if (!historyReady || sending.current || selecting.current) return;
    const attachment = photo;
    const question = next.trim() || (attachment ? 'Tìm giúp mình sản phẩm giống ảnh này' : '');
    if (!question) return;
    readingEarlier.current = false;
    sending.current = true;
    Keyboard.dismiss();
    const previous = turns.at(-1)?.reply?.recommendedProducts;
    const turn: Turn = { id: Crypto.randomUUID(), sentAt: Date.now(), question, photo: attachment,
      recentProductId: previous?.length === 1 ? previous[0].id : undefined };
    scrollAfterUpdate.current = true;
    setTurns((prev) => [...prev, turn]);
    setMessage('');
    setPhoto(undefined);
    setPhotoError(null);
    send.mutate({ turn, conversationId: sessionId.current ??= Crypto.randomUUID() });
  }

  function retry(turn: Turn) {
    if (sending.current) return;
    readingEarlier.current = false;
    sending.current = true;
    scrollAfterUpdate.current = true;
    setTurns((prev) => prev.map((item) => (item.id === turn.id ? { ...item, error: undefined, progress: undefined } : item)));
    send.mutate({ turn, conversationId: sessionId.current ??= Crypto.randomUUID() });
  }

  function newConversation() {
    if (!historyReady || sending.current || selecting.current) return;
    async function clear() {
      if (sending.current || selecting.current) return;
      selecting.current = true;
      const conversationId = Crypto.randomUUID();
      try {
        await resetChatHistory(historyKey, scope, conversationId);
        lastSaved.current = undefined;
        sessionId.current = conversationId;
        setTurns([]);
        setPhoto(undefined);
        setPhotoError(null);
        setHistoryError(undefined);
        setMessage('');
        send.reset();
      } catch {
        setHistoryError('Chưa xóa được lịch sử. Hãy thử lại.');
      } finally {
        selecting.current = false;
      }
    }
    if (!turns.length && !message && !photo) return;
    Alert.alert('Bắt đầu cuộc trò chuyện mới?', 'Tin nhắn và bản nháp trong cuộc trò chuyện này sẽ bị xóa khỏi thiết bị.', [
      { text: 'Quay lại', style: 'cancel' },
      { text: 'Xóa và tạo mới', style: 'destructive', onPress: () => void clear() },
    ]);
  }

  async function chooseImage(source: ChatImageSource) {
    if (!historyReady || sending.current || selecting.current) return;
    selecting.current = true;
    setPickingPhoto(true);
    setPhotoError(null);
    setSheet(undefined);
    try {
      const selected = typeof source === 'object' ? await catalogImage(source.url) : await selectImage(source === 'camera');
      if (selected) setPhoto(selected);
    } catch (error) {
      setPhotoError(error);
    } finally {
      selecting.current = false;
      setPickingPhoto(false);
    }
  }

  type Sheet = 'questions' | 'products' | 'photos';
  const [sheet, setSheet] = useState<Sheet>();
  const [focused, setFocused] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const cards = useMemo(() => recentCards(turns), [turns]);
  const latest = turns.at(-1);
  const followUps = [...new Set(latest?.reply?.followUpPrompts?.map(q => q.trim()).filter(Boolean))].slice(0, 3);
  const busy = !historyReady || send.isPending || pickingPhoto || (!!productId && !product.data?.shopId);
  const canSend = !busy && (!!message.trim() || !!photo);
  const current = product.data;
  const keyword = (current?.categoryPath?.at(-1) || current?.subCategory)?.trim();
  const tryOn = () => router.push(current?.category === 'FASHION'
    ? { pathname: '/try-on', params: { productId: current.id } } : '/try-on');
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/ai');

  function suggest(text: string) {
    setSheet(undefined);
    if (busy) return;
    if (!message.trim() && !photo) {
      ask(text);
    } else {
      // A suggested question must never silently discard a draft or send a selected photo.
      setMessage(prev => (prev.trim() ? prev.trimEnd() + '\n' + text : text).slice(0, 2000));
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  function showSheet(next: Sheet) {
    Keyboard.dismiss();
    setSheet(next);
  }

  function renderTurn({ item }: { item: Turn }) {
    const pending = !item.reply && !item.error;
    const waiting = pending && !item.preview;
    return (
      <View style={s.turn}>
        <Reveal style={s.userBubble} enabled={isFresh(item.sentAt)} distance={14} zoom={.97} duration={145}>
          <GradientFill horizontal colors={['#135EEF', '#284BD9', '#4C3BCD']} />
          <View style={s.questionBody}>
            {item.photo && <Image source={item.photo.uri} style={s.sentPhoto} contentFit="cover" />}
            {!item.photo && item.hadPhoto && <Text style={s.photoBadge}>Đã gửi ảnh đính kèm</Text>}
            <Text selectable style={s.userText}>{item.question}</Text>
          </View>
        </Reveal>
        <View style={s.assistant}>
          <View style={s.signature}>
            <View style={s.mark}><Mixi size={32} /></View>
            <Text style={s.byline}>MIXI AI</Text>
            {pending && !reduced ? <ReplyActivity /> : <>
              <Ionicons name="sparkles" size={14} color="#5863ED" />
              <View style={s.trail} />
            </>}
          </View>
          {waiting ? (
            <ChatProgress label={item.progress ?? (item.photo
              ? 'Đang phân tích hình ảnh & tìm mẫu tương tự...'
              : 'Đang phân tích nhu cầu & tìm sản phẩm phù hợp...')} />
          ) : (
            // Keep one surface mounted from the first streamed text to the final formatted answer.
            <Reveal enabled={!!item.preview || isFresh(item.receivedAt)} distance={7} duration={185}>
              {item.reply ? <ShoppingAnswer reply={item.reply} keyword={keyword} focusId={current?.id} receivedAt={item.receivedAt} />
                : <View style={s.aiCard}>
                  {item.preview ? <Text style={s.streamingText}>{item.preview}</Text> :
                    <Notice error={item.error} retry={busy ? undefined : () => retry(item)} />}
                </View>}
            </Reveal>
          )}
        </View>
      </View>
    );
  }

  function tool(icon: Icon, text: string, onPress: () => void, accent = false) {
    const [tint, fill] = icon === 'shirt-outline' ? ['#6634B8', '#F1EAFF'] :
      icon === 'git-compare-outline' ? ['#047066', '#DDF8F2'] :
      icon === 'images-outline' ? ['#A44218', '#FFF0E3'] : ['#16459E', '#E4EFFF'];
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={text} onPress={onPress}
        style={({ pressed }) => [s.tool, { backgroundColor: fill }, accent && s.accentTool, pressed && styles.pressed]}>
        {accent && <GradientFill horizontal colors={['#185BEE', '#4C40DA']} />}
        <Ionicons name={icon} size={17} color={accent ? '#FFE68D' : tint} />
        <Text style={[s.toolLabel, {color: tint}, accent && s.accentLabel]}>{text}</Text>
      </Pressable>
    );
  }

  return (
    <View style={s.page}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <View style={[s.header, { paddingTop: Math.max(insets.top, 8) + 5 }]}>
          <ChatSky phase={skyPhase} />
          {!embeddedTab && (
            <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={s.back}>
              <Ionicons name="arrow-back" size={23} color="white" />
            </Pressable>
          )}
          <View style={s.avatar}><Mixi size={44} /></View>
          <View style={s.identity}>
            <View style={s.brand}>
              <Text style={s.headerTitle}>MIXI AI</Text>
              <Ionicons name="sparkles" size={16} color="#FFDE70" />
            </View>
            <Text numberOfLines={1} style={s.headerSub}>{current?.shopName || shopName || 'Trợ lý mua sắm'}</Text>
          </View>
          {!!cards.length && <Pressable accessibilityRole="button" accessibilityLabel={'Xem ' + cards.length + ' sản phẩm đã gợi ý'}
            onPress={() => showSheet('products')} style={s.shelf} hitSlop={4}>
            <Ionicons name="bag-handle-outline" size={19} color="white" />
            <View style={s.count}><Text style={s.countLabel}>{cards.length}</Text></View>
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Tạo hội thoại mới" disabled={busy}
            onPress={newConversation} style={s.create} hitSlop={4}>
            <Ionicons name="create-outline" size={21} color={busy ? '#AFBDEE' : 'white'} />
          </Pressable>
        </View>

        {current ? (
          <Pressable accessibilityRole="button" accessibilityLabel={'Xem ' + current.name}
            onPress={() => router.push({ pathname: '/products/[id]', params: { id: current.id } })}
            style={({ pressed }) => [s.context, pressed && styles.pressed]}>
            {coverPhoto(current) ? (
              <Image source={coverPhoto(current)} style={s.contextThumb} contentFit="cover" cachePolicy="memory-disk" />
            ) : <Ionicons name="bag-outline" size={24} color={colors.blue} />}
            <View style={styles.flex}>
              <Text numberOfLines={1} style={s.contextTitle}>{current.name}</Text>
              <Text numberOfLines={1} style={s.contextBrand}>
                <Text style={s.contextPrice}>{vnd(productPrice(current).amount)}</Text>
                {'  ·  '}{current.brand || current.shopName}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#6C7C94" />
          </Pressable>
        ) : productId && product.isLoading ? <ActivityIndicator style={s.pad} color={colors.blue} />
          : productId && product.error ? <Notice error={product.error} retry={() => void product.refetch()} /> : null}

        <View style={styles.flex}>
          <ChatBackdrop phase={skyPhase} />
          <Animated.FlatList
            ref={list}
            data={turns}
            renderItem={renderTurn}
            keyExtractor={turn => turn.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={s.feed}
            onScrollBeginDrag={() => { scrollAfterUpdate.current = false; readingEarlier.current = true; }}
            onScroll={scrollChat}
            scrollEventThrottle={16}
            onScrollToIndexFailed={() => list.current?.scrollToEnd({ animated: false })}
            onContentSizeChange={() => {
              if (!scrollAfterUpdate.current || !turns.length) return;
              scrollAfterUpdate.current = false;
              // Align the new question at the top for long responses. Never jump past an unread answer.
              requestAnimationFrame(() => list.current?.scrollToIndex({
                index: turns.length - 1, viewPosition: 0, viewOffset: 14, animated: !reduced && (!latest?.reply || isFresh(latest.receivedAt)),
              }));
            }}
            ListEmptyComponent={historyReady && !product.isLoading ? <Welcome product={current} inShop={!!shopId} select={suggest} /> : <Loading />}
            ListFooterComponent={latest?.reply ? (
              <View style={s.next}>
                <View style={s.brand}><Ionicons name="chatbubbles" color="#375FC8" size={16} />
                  <Text style={s.nextLabel}>Hỏi tiếp MIXI</Text>
                </View>
                {(followUps.length ? followUps : starterQuestions(current, !!shopId).slice(0, 3).map(([, q]) => q)).map(q => (
                  <Pressable key={q} accessibilityRole="button" onPress={() => suggest(q)}
                    style={({ pressed }) => [s.followUp, pressed && styles.pressed]}>
                    <Text style={s.followUpLabel}>{q}</Text>
                    <Ionicons name="arrow-up-outline" size={17} color="#355ADE" style={s.tilt} />
                  </Pressable>
                ))}
              </View>
            ) : latest && !latest.error && !latest.preview ? (
              <Text style={s.adviceNote}>Bạn nhớ kiểm tra chi tiết sản phẩm trước khi đặt mua.</Text>
            ) : undefined}
          />
          {showScrollDown && !!turns.length && (
            <Pressable accessibilityRole="button" accessibilityLabel="Cuộn xuống tin nhắn mới nhất" hitSlop={6}
              onPress={() => list.current?.scrollToEnd({ animated: !reduced })} style={s.scrollDown}>
              <Ionicons name="arrow-down" size={18} color={colors.blueDeep} />
            </Pressable>
          )}
        </View>

        <View style={[s.dock, { paddingBottom: embeddedTab || focused ? 8 : Math.max(insets.bottom, 10) }]}>
          <Notice error={historyError} />
          <Notice error={photoError} />
          {photo ? (
            <View style={s.photoBar}>
              <Image source={photo.uri} style={s.preview} contentFit="cover" />
              <View style={styles.flex}>
                <Text style={s.previewTitle}>Ảnh đính kèm</Text>
                <Text style={s.previewLabel}>Thêm câu hỏi hoặc gửi để tìm mẫu tương tự</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Bỏ ảnh" onPress={() => setPhoto(undefined)} style={s.icon}>
                <Ionicons name="close-circle" size={22} color="#63748C" />
              </Pressable>
            </View>
          ) : (
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
              style={s.toolScroll} contentContainerStyle={s.tools}>
              {tool('sparkles', 'Hỏi nhanh', () => showSheet('questions'), true)}
              {(!current || current.category === 'FASHION') && tool('shirt-outline', 'Thử đồ AI', tryOn)}
              {tool('git-compare-outline', 'So sánh', () => router.push({ pathname: '/compare', params: { q: keyword, focusId: current?.id } }))}
              {!!(shopId || productId) && tool('globe-outline', 'Hỏi toàn sàn', () => router.push('/ai'))}
              {tool('images-outline', 'Tìm bằng ảnh', () => { if (!busy) showSheet('photos'); })}
            </ScrollView>
          )}
          <View style={[s.inputRim, focused && s.focus]}>
            <GradientFill horizontal colors={focused ? ['#2657EB', '#8567EF', '#2E85F1'] : ['#B6CFFF', '#DAD9FF', '#C3D6FC']} />
            <View style={s.composer}>
              <Pressable accessibilityLabel="Chụp ảnh" accessibilityRole="button" disabled={busy}
                onPress={() => void chooseImage('camera')} style={s.icon}>
                <Ionicons name="camera" size={22} color="#315BE1" />
              </Pressable>
              <Pressable accessibilityLabel="Đính kèm ảnh" accessibilityRole="button" disabled={busy}
                onPress={() => showSheet('photos')} style={s.gallery}>
                <Ionicons name="image-outline" size={22} color="#315BE1" />
              </Pressable>
              <View style={s.divider} />
              <TextInput
                ref={input}
                accessibilityLabel="Tin nhắn gửi MIXI AI"
                placeholder={pickingPhoto ? 'Đang mở ảnh…' : photo ? 'Hỏi về ảnh này…' : current ? 'Hỏi về sản phẩm…' : 'Nhắn cho MIXI…'}
                placeholderTextColor="#687B96"
                style={s.input}
                value={message}
                onChangeText={setMessage}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                maxLength={2000}
                editable={historyReady}
                multiline
              />
              <Pressable accessibilityRole="button" hitSlop={5}
                accessibilityLabel={send.isPending ? 'Dừng trả lời' : 'Gửi câu hỏi'}
                disabled={!send.isPending && !canSend}
                onPress={send.isPending ? () => requestRef.current?.abort() : () => ask()}
                style={({ pressed }) => [s.send, !canSend && !send.isPending && s.inactive, pressed && styles.pressed]}>
                <SendGlyph pending={send.isPending} enabled={canSend} />
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      <SheetModal visible={!!sheet} transparent onRequestClose={() => setSheet(undefined)}>
        <View style={s.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng" style={styles.flex} onPress={() => setSheet(undefined)} />
          <SheetPanel style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={s.handle} />
            <View style={styles.between}>
              <Text style={s.sheetTitle}>{sheet === 'products' ? 'Sản phẩm đã gợi ý' : sheet === 'photos' ? 'Hỏi MIXI bằng ảnh' : 'Hỏi nhanh MIXI'}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Đóng bảng" style={s.icon} onPress={() => setSheet(undefined)}>
                <Ionicons name="close" size={23} color={colors.navy} />
              </Pressable>
            </View>
            {sheet === 'photos' ? (
              <PhotoSources current={current} cards={cards} choose={source => void chooseImage(source)} />
            ) : sheet === 'products' ? (
              <FlatList data={cards} keyExtractor={card => card.id} contentContainerStyle={s.collection}
                renderItem={({ item }) => <Recommendation card={item} open={id => {
                  setSheet(undefined);
                  router.push({ pathname: '/products/[id]', params: { id } });
                }} />} />
            ) : <ScrollView contentContainerStyle={s.collection}>
              <Questions entries={starterQuestions(current, !!shopId)} select={suggest} />
            </ScrollView>}
          </SheetPanel>
        </View>
      </SheetModal>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#E8EEFF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingBottom: 10, paddingHorizontal: 15, overflow: 'hidden', backgroundColor: '#1647C9' },
  avatar: { width: 46, height: 46, backgroundColor: '#F1F8FF', borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#FFFFFF', boxShadow: '0 0 0 3px #FFFFFF27' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  identity: { flex: 1, minWidth: 0, marginLeft: 12, marginRight: 4, gap: 1 },
  headerTitle: { fontSize: 19, lineHeight: 23, fontWeight: '800', letterSpacing: -.35, color: 'white' },
  headerSub: { color: '#ECF5FF', fontSize: 12.5, lineHeight: 17, fontWeight: '500' },
  back: { width: 35, marginLeft: -5, height: 44, justifyContent: 'center', alignItems: 'center', marginRight: 3 },
  icon: { width: 42, height: 43, justifyContent: 'center', alignItems: 'center' },
  shelf: { flexDirection: 'row', gap: 7, backgroundColor: '#122C993F', borderColor: '#FFFFFF60', borderWidth: 1, paddingHorizontal: 10,
    borderRadius: 21, height: 39, alignItems: 'center', justifyContent: 'center' },
  create: { backgroundColor: '#122C9945', borderColor: '#FFFFFF60', borderWidth: 1, borderRadius: 20, width: 39, height: 39, marginLeft: 8,
    alignItems: 'center', justifyContent: 'center' },
  count: { paddingHorizontal: 6, height: 20, minWidth: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFE580', borderRadius: 10 },
  countLabel: { fontSize: 11.5, fontWeight: '800', color: '#212F65' },
  pad: { padding: 10 },
  context: { backgroundColor: '#FFFFFF', flexDirection: 'row', paddingHorizontal: 15, alignItems: 'center', gap: 11, paddingTop: 8, paddingBottom: 11,
    borderTopColor: '#E7EDF7', borderTopWidth: StyleSheet.hairlineWidth },
  contextThumb: { height: 44, width: 44, borderRadius: 10, backgroundColor: colors.mist },
  contextTitle: { fontWeight: '600', color: colors.navy, fontSize: 14, lineHeight: 21 },
  contextBrand: { fontSize: 12, color: '#65758C', lineHeight: 19 },
  contextPrice: { fontWeight: '700', color: colors.blueDeep },
  feed: { paddingHorizontal: 13, paddingTop: 13, paddingBottom: 24, gap: 16 },
  turn: { gap: 11, marginVertical: 2 },
  userBubble: { backgroundColor: '#4C3BCD', borderRadius: 21, borderBottomRightRadius: 6, overflow: 'hidden',
    maxWidth: '86%', alignSelf: 'flex-end', boxShadow: '0 4px 10px #163CB322' },
  questionBody: { paddingVertical: 11, paddingHorizontal: 16, gap: 7 },
  sentPhoto: { width: 148, height: 152, borderRadius: 12 },
  photoBadge: { color: '#DAE7FF', fontSize: 12 },
  userText: { fontSize: 15, lineHeight: 22.5, color: colors.paper, fontWeight: '500' },
  assistant: { gap: 7 },
  aiCard: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 21, borderTopLeftRadius: 7,
    backgroundColor: colors.paper, boxShadow: '0 4px 14px #1D41830B' },
  signature: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mark: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderRadius: 17,
    borderWidth: 1, borderColor: '#F8FBFF', boxShadow: '0 2px 6px #184CAF16' },
  trail: { height: 1, flex: 1, marginHorizontal: 5, backgroundColor: '#496ED31F' },
  byline: { fontSize: 14, fontWeight: '800', color: '#183D9D', letterSpacing: -.15 },
  streamingText: { fontSize: 15, lineHeight: 23.5, color: '#20324F', letterSpacing: .03 },
  adviceNote: { color: '#536889', fontSize: 12, lineHeight: 18, marginHorizontal: 4, marginTop: 8 },
  next: { gap: 8, alignItems: 'flex-start' },
  nextLabel: { fontSize: 13, color: '#334D84', fontWeight: '700' },
  followUp: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 18, minHeight: 44,
    borderColor: '#D7E2FE', borderWidth: 1, paddingVertical: 10, paddingHorizontal: 13, backgroundColor: '#FFFFFFEB' },
  followUpLabel: { fontSize: 14, lineHeight: 20, color: '#25468F', flexShrink: 1 },
  tilt: { transform: [{ rotate: '45deg' }] },
  scrollDown: { position: 'absolute', bottom: 9, alignSelf: 'center', width: 37, height: 37, borderRadius: 19,
    borderWidth: 1, borderColor: '#D1DFFF', backgroundColor: colors.paper, justifyContent: 'center', alignItems: 'center', boxShadow: '0 3px 12px #113D8426' },
  dock: { backgroundColor: '#FFFFFF', paddingTop: 10, gap: 9, borderTopLeftRadius: 22,
    borderTopRightRadius: 22, boxShadow: '0 -5px 16px #223C810D' },
  photoBar: { flexDirection: 'row', gap: 10, alignItems: 'center', marginHorizontal: 12 },
  preview: { width: 58, height: 58, borderRadius: 12 },
  previewTitle: { color: '#19365C', fontWeight: '700', fontSize: 13, marginBottom: 2 },
  previewLabel: { color: '#465E80', fontSize: 12, lineHeight: 16 },
  toolScroll: { flexGrow: 0 },
  tools: { gap: 7, paddingHorizontal: 12, alignItems: 'center' },
  tool: { flexDirection: 'row', alignItems: 'center', minHeight: 37, gap: 5, paddingHorizontal: 10, borderRadius: 19,
    overflow: 'hidden', paddingVertical: 7 },
  toolLabel: { fontSize: 12.5, fontWeight: '600' },
  accentTool: { backgroundColor: colors.blueDeep },
  accentLabel: { color: colors.paper, fontWeight: '700' },
  inputRim: { marginHorizontal: 12, padding: 1.2, borderRadius: 25, overflow: 'hidden', backgroundColor: '#C1D3FC' },
  focus: { padding: 1.8, boxShadow: '0 2px 9px #214AF31C' },
  composer: { flexDirection: 'row', backgroundColor: '#F8FAFF', minHeight: 50, borderRadius: 24, alignItems: 'center', paddingHorizontal: 6 },
  gallery: { width: 34, height: 44, alignItems: 'center', justifyContent: 'center' },
  divider: { width: 1, backgroundColor: '#D5E0F3', height: 20, marginLeft: 5 },
  input: { flex: 1, color: '#152949', fontSize: 15, paddingHorizontal: 11, paddingVertical: 10, maxHeight: 108, minHeight: 44 },
  send: { width: 39, height: 39, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.blue, justifyContent: 'center', alignItems: 'center' },
  inactive: { backgroundColor: '#E1EAFC' },
  overlay: { flex: 1, backgroundColor: '#0A1D3E66', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.paper, maxHeight: '81%', borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 16 },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.navy, letterSpacing: -.3, flexShrink: 1 },
  handle: { width: 36, height: 4, borderRadius: 6, backgroundColor: '#D9E1F1', alignSelf: 'center', marginTop: 10, marginBottom: 6 },
  collection: { gap: 10, paddingTop: 7, paddingBottom: 12 },
});
