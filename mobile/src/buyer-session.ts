import { ApiError, type Profile, type Session } from './api';

export function isBuyerSession(value: unknown): value is Session {
  if (!value || typeof value !== 'object') return false;
  const { accessToken, user } = value as Partial<Session>;
  return typeof accessToken === 'string' && accessToken.trim().length > 0 &&
    user?.role === 'BUYER' && typeof user.id === 'string' && user.id.trim().length > 0 &&
    typeof user.email === 'string' && typeof user.fullName === 'string';
}

interface SessionStorage {
  read: () => Promise<string | null>;
  clear: () => Promise<void>;
}

export async function restoreBuyerSession(
  storage: SessionStorage,
  getProfile: (token: string, signal: AbortSignal) => Promise<Profile>,
  signal: AbortSignal,
): Promise<Session | null> {
  const raw = await storage.read();
  if (signal.aborted || raw === null) return null;

  let cached: unknown;
  try {
    cached = JSON.parse(raw);
  } catch {
    cached = null;
  }
  if (!isBuyerSession(cached)) {
    await storage.clear();
    return null;
  }

  let user: Profile;
  try {
    user = await getProfile(cached.accessToken, signal);
  } catch (error) {
    if (signal.aborted) return null;
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      await storage.clear();
      return null;
    }
    return cached;
  }

  if (signal.aborted) return null;
  const refreshed = { accessToken: cached.accessToken, user };
  if (!isBuyerSession(refreshed) || user.id !== cached.user.id) {
    await storage.clear();
    return null;
  }
  return refreshed;
}
