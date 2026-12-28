import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionProvider, useReducedMotion } from '../src/motion';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BuyerProvider } from '../src/session';
import { colors } from '../src/ui';

export default function RootLayout() {
  return <GestureHandlerRootView style={{ flex: 1 }}><MotionProvider><BuyerNavigation /></MotionProvider></GestureHandlerRootView>;
}

function BuyerNavigation() {
  // Retain the same client as mounted query observers when Fast Refresh re-evaluates this module.
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: 1, staleTime: 25_000 }, mutations: { retry: false } },
  }));
  const reduced = useReducedMotion();
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <BuyerProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              animation: reduced ? 'none' : 'default',
              headerTintColor: colors.blueDeep,
              headerStyle: { backgroundColor: colors.paper },
              headerTitleStyle: { color: colors.navy, fontWeight: '700', fontSize: 17 },
              headerShadowVisible: false,
              headerBackTitle: 'Quay lại',
              contentStyle: { backgroundColor: colors.canvas },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="products/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="shops/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="campaigns/[slug]" options={{ headerShown: false }} />
            <Stack.Screen name="search" options={{ headerShown: false }} />
            <Stack.Screen name="cart" options={{ headerShown: false }} />
            <Stack.Screen name="orders" options={{ headerShown: false }} />
            <Stack.Screen name="assistant" options={{ headerShown: false }} />
            <Stack.Screen name="try-on" options={{ headerShown: false }} />
            <Stack.Screen name="sign-in" options={{ headerShown: false }} />
            <Stack.Screen name="checkout" options={{ title: 'Thanh toán' }} />
            <Stack.Screen name="payment/[id]" options={{ title: 'Thanh toán SePay' }} />
            <Stack.Screen name="payments/sepay/return" options={{ title: 'Về MIXI' }} />
            <Stack.Screen name="compare" options={{ headerShown: false }} />
          </Stack>
        </BuyerProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
