import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mobileStorageKey } from './api';
import { normalizeVoucherCode } from './checkout-flow';

type ShopVoucherWallet = Record<string, string[]>;
type WalletChange = { shopId: string; code: string; save: boolean };

function walletKey(accountId: string) {
  return mobileStorageKey('muala.shop-voucher-wallet.' + accountId);
}

function shopCodes(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((item): item is string => typeof item === 'string')
    .map(normalizeVoucherCode).filter(Boolean))];
}

export async function readShopVoucherWallet(accountId: string): Promise<ShopVoucherWallet> {
  const wallet = await AsyncStorage.getItem(walletKey(accountId));
  if (wallet !== null) {
    const data: unknown = JSON.parse(wallet);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Không đọc được kho voucher trên thiết bị.');
    }
    return Object.fromEntries(Object.entries(data)
      .map(([shopId, codes]) => [shopId, shopCodes(codes)] as const)
      .filter(([, codes]) => codes.length));
  }

  const legacyList = await AsyncStorage.getItem(mobileStorageKey('muala.voucher-shops.' + accountId));
  let legacy: unknown;
  try {
    legacy = JSON.parse(legacyList ?? '[]');
  } catch {
    return {};
  }
  if (!Array.isArray(legacy)) return {};
  const ids = [...new Set(legacy.filter((id): id is string => typeof id === 'string' && !!id))];
  const entries = await Promise.all(ids.map(async (shopId) => {
    const code = await AsyncStorage.getItem(mobileStorageKey('muala.shop-voucher.' + accountId + '.' + shopId));
    return [shopId, shopCodes([code])] as const;
  }));
  return Object.fromEntries(entries.filter(([, codes]) => codes.length));
}

async function writeShopVoucher(accountId: string, change: WalletChange) {
  const wallet = await readShopVoucherWallet(accountId);
  const code = normalizeVoucherCode(change.code);
  if (!change.shopId || !code) throw new Error('Không xác định được mã voucher.');
  const previous = wallet[change.shopId] ?? [];
  const codes = change.save ? [...new Set([...previous, code])] : previous.filter((item) => item !== code);
  const next = { ...wallet, [change.shopId]: codes };
  if (!codes.length) delete next[change.shopId];
  await AsyncStorage.setItem(walletKey(accountId), JSON.stringify(next));
  return next;
}

export function useShopVoucherWallet(accountId?: string) {
  return useQuery({
    queryKey: ['shop-voucher-wallet', accountId],
    enabled: Boolean(accountId),
    queryFn: () => readShopVoucherWallet(accountId!),
    staleTime: Infinity,
  });
}

export function useChangeShopVoucher(accountId?: string) {
  const client = useQueryClient();
  return useMutation({
    scope: { id: 'shop-voucher-wallet-' + accountId },
    mutationFn: (change: WalletChange) => {
      if (!accountId) throw new Error('Đăng nhập để quản lý voucher.');
      return writeShopVoucher(accountId, change);
    },
    onSuccess: (wallet) => client.setQueryData(['shop-voucher-wallet', accountId], wallet),
  });
}
