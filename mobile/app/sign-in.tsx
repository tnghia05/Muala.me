import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { MotionPress as Pressable, useChangePhase } from '../src/motion';
import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import {
  ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, type Session } from '../src/api';
import { GradientFill } from '../src/gradient';
import { useBuyer } from '../src/session';
import { MixiWordmark, WelcomeArt } from '../src/sign-in-art';
import { fieldErrors, type SignInField } from '../src/sign-in-fields';
import type { Icon } from '../src/ui';

function safeReturn(value: string | undefined): Href {
  if (value === '/' || value === '/search' || value === '/mall') return value;
  if (value?.startsWith('/search?')) return value as Href;
  if (value && /^\/(?:account|cart|orders|checkout|products\/[a-z0-9-]+|shops\/[a-z0-9-]+|campaigns\/[a-z0-9-]+|payment\/[a-z0-9-]+)(?:\?[^#]*)?$/i.test(value)) return value as Href;
  return '/account';
}

type InputProps = TextInputProps & {
  fieldRef: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  icon: Icon;
  error?: string;
  reveal?: () => void;
};

function Input({ fieldRef, label, icon, error, reveal, onBlur, ...input }: InputProps) {
  const [focused, setFocused] = useState(false);
  const tint = error ? '#C33B4E' : focused ? blue : '#687E9F';
  const eye = input.secureTextEntry ? 'Hiện mật khẩu' : 'Ẩn mật khẩu';
  return <View style={s.group}>
    <Text style={s.label}>{label}</Text>
    <View style={[s.field, focused && s.focused, !!error && s.invalid]}>
      <Ionicons name={icon} size={21} color={tint} />
      <TextInput {...input} ref={fieldRef} accessibilityLabel={label} style={s.input}
        selectionColor={blue} placeholderTextColor="#788AA4" autoCorrect={false}
        onFocus={() => setFocused(true)} onBlur={event => { setFocused(false); onBlur?.(event); }} />
      {reveal ? <Pressable accessibilityLabel={eye} accessibilityRole="button" disabled={!input.editable} onPress={reveal}
        style={({ pressed }) => [s.iconButton, pressed && s.pressed]}>
        <Ionicons name={input.secureTextEntry ? 'eye-outline' : 'eye-off-outline'} size={21} color={tint} />
      </Pressable> : focused && !!input.value && <Pressable accessibilityLabel={'Xóa ' + label.toLowerCase()}
        accessibilityRole="button" style={s.iconButton} onPress={() => input.onChangeText?.('')}>
        <Ionicons name="close-circle" size={18} color="#7A8CA8" />
      </Pressable>}
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" style={s.validation}>{error}</Text>}
  </View>;
}

export default function SignIn() {
  const router = useRouter();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const { expired, loading, setSession } = useBuyer();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const login = useMutation({
    mutationFn: async () => {
      const data = register ? { email: email.trim(), password, fullName: name.trim(), role: 'BUYER' } : { email: email.trim(), password };
      const session = await api<Session>(register ? '/auth/register' : '/auth/login', { data });
      await setSession(session);
    },
    onSuccess: () => router.replace(safeReturn(returnTo)),
  });
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const fullName = useRef<ComponentRef<typeof TextInput>>(null);
  const address = useRef<ComponentRef<typeof TextInput>>(null);
  const secret = useRef<ComponentRef<typeof TextInput>>(null);
  const revealForm = useChangePhase(register, 160);
  const formStyle = useAnimatedStyle(() => ({
    opacity: .4 + .6 * revealForm.get(), transform: [{ translateY: 7 * (1 - revealForm.get()) }],
  }));
  const [keyboard, setKeyboard] = useState(Keyboard.isVisible());
  const [touched, setTouched] = useState<Partial<Record<SignInField, boolean>>>({});
  const errors = fieldErrors(register, name, email, password);
  const busy = loading || login.isPending;
  const artWidth = Math.min(width - 18, 420, Math.max(194, (height - (register ? 548 : 468)) * 1.57));
  const compact = keyboard || height < 560;

  useEffect(() => {
    const on = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const off = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { on.remove(); off.remove(); };
  }, []);

  function toggleMode() {
    Keyboard.dismiss();
    setShowPassword(false);
    setPassword('');
    setTouched({});
    login.reset();
    setRegister(!register);
    scroller.current?.scrollTo({ y: 0, animated: false });
  }

  function submit() {
    if (busy) return;
    setTouched({ name: true, email: true, password: true });
    if (errors.name) return fullName.current?.focus();
    if (errors.email) return address.current?.focus();
    if (errors.password) return secret.current?.focus();
    Keyboard.dismiss();
    login.mutate();
  }

  function field(key: SignInField, value: string, update: (next: string) => void) {
    return {
      value,
      editable: !busy,
      error: touched[key] ? errors[key] : undefined,
      onBlur: () => { if (value) setTouched(prev => ({ ...prev, [key]: true })); },
      onChangeText: (next: string) => {
        if (login.isError) login.reset();
        update(next);
      },
    };
  }

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  const heading = register ? 'Tạo tài khoản MIXI' : 'Chào mừng trở lại!';
  const intro = register ? 'Lưu món bạn thích và theo dõi đơn mua.' :
    expired ? 'Phiên đã hết hạn. Đăng nhập lại để tiếp tục.' : 'Đăng nhập bằng tài khoản trên muala.me.';
  const action = register ? 'Tạo tài khoản' : 'Đăng nhập';
  return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <StatusBar style="dark" />
    <ScrollView ref={scroller} showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentInsetAdjustmentBehavior="never">
      <View style={[s.hero, { paddingTop: insets.top + 3 }]}>
        <GradientFill colors={['#F0F8FF', '#DDEEFF', '#C5E2FF']} />
        <View style={s.toolbar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={back} disabled={login.isPending}
            style={({ pressed }) => [s.back, pressed && s.pressed]}>
            <Ionicons name="arrow-back" size={22} color="#19335A" />
          </Pressable>
          <MixiWordmark />
        </View>
        {!compact && <WelcomeArt width={artWidth} register={register} />}
      </View>
      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 12), paddingTop: compact ? 15 : 25 }]}>
        <Animated.View style={[s.content, formStyle]}>
          <View style={s.heading}>
            <Text accessibilityRole="header" style={[s.title, compact && s.smallTitle]}>{heading}</Text>
            {(!compact || expired) && <Text style={[s.intro, expired && !register && s.expired]}>{intro}</Text>}
          </View>
          <View style={[s.form, compact && s.tight]}>
            {register && <Input {...field('name', name, setName)} fieldRef={fullName} label="Họ và tên"
              placeholder="Nguyễn Minh Anh" icon="person-outline" autoCapitalize="words" autoComplete="name"
              returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => address.current?.focus()} />}
            <Input {...field('email', email, setEmail)} fieldRef={address} label="Email"
              placeholder="ban@example.com" icon="mail-outline" keyboardType="email-address" autoCapitalize="none"
              autoComplete="email" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => secret.current?.focus()} />
            <Input {...field('password', password, setPassword)} fieldRef={secret} label="Mật khẩu"
              icon="lock-closed-outline" placeholder={register ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu của bạn'}
              autoCapitalize="none" autoComplete={register ? 'new-password' : 'current-password'}
              secureTextEntry={!showPassword} reveal={() => setShowPassword(v => !v)}
              returnKeyType="done" submitBehavior="submit" onSubmitEditing={submit} />
          </View>
          {!!login.error && <View style={s.alert} accessibilityLiveRegion="polite">
            <Ionicons size={18} name="alert-circle-outline" color="#B72C42" />
            <Text style={[s.validation, s.flex]}>{login.error.message}</Text>
          </View>}
          <Pressable accessibilityRole="button" accessibilityLabel={action} accessibilityState={{ busy, disabled: busy }}
            disabled={busy} onPress={submit} style={({ pressed }) => [s.primary, compact && s.primaryTight,
              pressed && s.pressed, busy && s.working]}>
            <GradientFill horizontal colors={['#176BFF', '#1749DE']} />
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.primaryText}>{action}</Text>}
          </Pressable>
          <View style={s.switch}>
            <Text style={s.hint}>{register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={register ? 'Đăng nhập ngay' : 'Đăng ký ngay'}
              onPress={toggleMode} disabled={busy} style={({ pressed }) => [s.link, pressed && s.pressed]}>
              <Text style={s.linkText}>{register ? 'Đăng nhập' : 'Đăng ký ngay'}</Text>
            </Pressable>
          </View>
          {!compact && <View style={s.browseWrap}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => router.replace('/')}
              style={({ pressed }) => [s.browse, pressed && s.pressed]}>
              <Ionicons name="compass-outline" size={19} color="#536887" />
              <Text style={s.browseText}>Tiếp tục khám phá</Text>
            </Pressable>
          </View>}
        </Animated.View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const blue = '#1658E8';
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  scroll: { flexGrow: 1, backgroundColor: '#C5E2FF' },
  hero: { alignItems: 'center', paddingBottom: 29, overflow: 'hidden' },
  toolbar: { width: '100%', alignItems: 'center', justifyContent: 'center', height: 49 },
  back: { position: 'absolute', left: 13, height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  sheet: { flexGrow: 1, backgroundColor: 'white', marginTop: -25, paddingHorizontal: 24,
    borderTopLeftRadius: 30, borderTopRightRadius: 30, alignItems: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 460 },
  heading: { gap: 5 },
  title: { fontSize: 28, fontWeight: '800', color: '#102143', letterSpacing: -.85 },
  smallTitle: { fontSize: 22 },
  intro: { color: '#596B86', fontSize: 14, lineHeight: 21 },
  expired: { color: '#9B5218' },
  form: { marginTop: 23, gap: 16 },
  tight: { marginTop: 14, gap: 11 },
  group: { gap: 7 },
  label: { color: '#203250', fontWeight: '600', fontSize: 14 },
  field: { flexDirection: 'row', alignItems: 'center', paddingLeft: 15, borderRadius: 14, minHeight: 53,
    borderWidth: 1.2, borderColor: '#DBE3EF', backgroundColor: '#F8FAFE', gap: 11 },
  input: { flex: 1, color: '#102143', minHeight: 50, fontSize: 15, paddingHorizontal: 0, paddingVertical: 11 },
  iconButton: { width: 48, height: 50, alignItems: 'center', justifyContent: 'center' },
  focused: { borderColor: '#2975FF', backgroundColor: '#F3F8FF' },
  invalid: { borderColor: '#D85467', backgroundColor: '#FFF8F9' },
  validation: { fontSize: 13, color: '#B72C42', lineHeight: 18 },
  flex: { flex: 1 },
  alert: { marginTop: 12, borderRadius: 10, padding: 10, gap: 7, backgroundColor: '#FFF3F4', flexDirection: 'row', alignItems: 'center' },
  primary: { minHeight: 55, marginTop: 24, borderRadius: 15, overflow: 'hidden', justifyContent: 'center', alignItems: 'center',
    backgroundColor: blue, elevation: 3, shadowColor: '#1553E9' },
  primaryTight: { minHeight: 51, marginTop: 18 },
  primaryText: { fontSize: 16, fontWeight: '700', color: 'white', letterSpacing: .05 },
  pressed: { opacity: .78, transform: [{ scale: .985 }] },
  working: { opacity: .65 },
  switch: { minHeight: 53, marginTop: 5, gap: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' },
  hint: { color: '#586985', fontSize: 14 },
  link: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 3 },
  linkText: { fontWeight: '700', color: blue, fontSize: 14 },
  browseWrap: { flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center', paddingTop: 10 },
  browse: { minHeight: 46, paddingHorizontal: 16, gap: 7, alignItems: 'center', flexDirection: 'row' },
  browseText: { fontSize: 14, color: '#536887', fontWeight: '500' },
});
