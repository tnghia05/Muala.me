import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { useRouter, type Href } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, listenForUnauthorized, mobileStorageKey, type Profile, type Session } from './api';
import { isBuyerSession, restoreBuyerSession } from './buyer-session';

const sessionKey = mobileStorageKey('muala.buyer.session');

interface BuyerState {
  loading: boolean;
  expired: boolean;
  session: Session | null;
  setSession: (next: Session | null) => Promise<void>;
}

const Buyer = createContext<BuyerState | null>(null);

export function BuyerProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setCurrent] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [expired, setExpired] = useState(false);
  const current = useRef<Session | null>(null);
  const pending = useRef(Promise.resolve());

  useEffect(() => {
    const controller = new AbortController();
    void restoreBuyerSession(
      {
        read: () => SecureStore.getItemAsync(sessionKey),
        clear: () => SecureStore.deleteItemAsync(sessionKey),
      },
      (token, signal) => api<Profile>('/auth/me', { token, signal, timeoutMs: 5000 }),
      controller.signal,
    ).then((saved) => {
      if (!controller.signal.aborted) {
        current.current = saved;
        setCurrent(saved);
      }
    }).catch(() => undefined).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const updateSession = useCallback((next: Session | null, rejectedToken?: string) => {
    const write = pending.current.then(async () => {
      if (rejectedToken && current.current?.accessToken !== rejectedToken) return;
      if (next && !isBuyerSession(next)) throw new Error('Hãy đăng nhập bằng tài khoản người mua.');
      if (next) {
        await SecureStore.setItemAsync(sessionKey, JSON.stringify(next));
      } else {
        const deletion = SecureStore.deleteItemAsync(sessionKey);
        if (rejectedToken) await deletion.catch(() => undefined);
        else await deletion;
      }
      current.current = next;
      setCurrent(next);
      setExpired(Boolean(rejectedToken));
      const cancelling = queryClient.cancelQueries();
      queryClient.clear();
      await cancelling;
    });
    pending.current = write.catch(() => undefined);
    return write;
  }, [queryClient]);

  useEffect(() => listenForUnauthorized((token) => {
    if (current.current?.accessToken === token) void updateSession(null, token);
  }), [updateSession]);

  return <Buyer.Provider value={{ loading, expired, session, setSession: updateSession }}>{children}</Buyer.Provider>;
}

export function useBuyer() {
  const buyer = useContext(Buyer);
  if (!buyer) throw new Error('BuyerProvider is missing');
  return { ...buyer, token: buyer.session?.accessToken, accountId: buyer.session?.user.id };
}

export function useBuyerAction() {
  const router = useRouter();
  const buyer = useBuyer();
  function requireToken(returnTo: string) {
    if (!buyer.token && !buyer.loading) router.push({ pathname: '/sign-in', params: { returnTo } } as Href);
    return buyer.token;
  }
  return { ...buyer, requireToken };
}

export function useLocalList(name: string, account = 'guest', max = 60) {
  const key = mobileStorageKey('muala.' + name + '.' + account);
  const queryKey = ['device', key];
  const client = useQueryClient();
  const { data, isSuccess } = useQuery({
    queryKey,
    staleTime: Infinity,
    queryFn: async () => {
      const stored: unknown = await AsyncStorage.getItem(key).then((raw) => JSON.parse(raw ?? '[]')).catch(() => []);
      return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string').slice(0, max) : [];
    },
  });
  const items = data ?? [];

  function persist(next: string[]) {
    client.setQueryData(queryKey, next);
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
  }

  function remember(values: string[]) {
    const previous = client.getQueryData<string[]>(queryKey) ?? items;
    persist([...new Set([...values, ...previous])].slice(0, max));
  }

  function update(item: string, toggle = true, append = false) {
    const previous = client.getQueryData<string[]>(queryKey) ?? items;
    if (toggle && previous.includes(item)) persist(previous.filter((value) => value !== item));
    else if (append) persist([...new Set([...previous, item])].slice(0, max));
    else remember([item]);
  }

  return { items, update, remember, ready: isSuccess, clear: () => persist([]) };
}
