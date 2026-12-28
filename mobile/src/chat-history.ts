import AsyncStorage from '@react-native-async-storage/async-storage';
import { mobileStorageKey, type ChatReply } from './api';

export interface SavedChatTurn {
  id: string;
  question: string;
  hadPhoto?: boolean;
  reply: ChatReply;
}

interface SavedConversation {
  scope: string;
  sessionId: string;
  turns: SavedChatTurn[];
}

const maxConversations = 8;
const maxTurns = 18;
const maxStorageCharacters = 250_000;
const writes = new Map<string, Promise<void>>();

export function chatHistoryKey(accountId?: string) {
  return mobileStorageKey('muala.chat-history.' + (accountId ?? 'guest'));
}

async function read(key: string): Promise<SavedConversation[]> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter((entry): entry is SavedConversation =>
      entry && typeof entry.scope === 'string' && typeof entry.sessionId === 'string'
      && Array.isArray(entry.turns) && entry.turns.every((turn: Partial<SavedChatTurn> | null) =>
        turn && typeof turn.id === 'string' && typeof turn.question === 'string' && typeof turn.reply?.reply === 'string'));
  } catch {
    return [];
  }
}

export async function loadChatHistory(key: string, scope: string) {
  await writes.get(key);
  return (await read(key)).find((entry) => entry.scope === scope);
}

function write(key: string, scope: string, sessionId: string, turn?: SavedChatTurn) {
  const change = (writes.get(key) ?? Promise.resolve()).then(async () => {
    const previous = await read(key);
    const history = previous.find((entry) => entry.scope === scope);
    if (turn && history && history.sessionId !== sessionId) return;
    const turns = turn ? [...(history?.turns ?? []).filter((entry) => entry.id !== turn.id), turn].slice(-maxTurns) : [];
    const next = [{ scope, sessionId, turns }, ...previous.filter((entry) => entry.scope !== scope)].slice(0, maxConversations);
    let serialized = JSON.stringify(next);
    while (serialized.length > maxStorageCharacters && next.length > 1) {
      next.pop();
      serialized = JSON.stringify(next);
    }
    while (serialized.length > maxStorageCharacters && turns.length > 1) {
      turns.shift();
      serialized = JSON.stringify(next);
    }
    if (serialized.length > maxStorageCharacters) throw new Error('Cuộc trò chuyện quá dài để lưu trên thiết bị.');
    await AsyncStorage.setItem(key, serialized);
  });
  const settled = change.catch(() => undefined).finally(() => {
    if (writes.get(key) === settled) writes.delete(key);
  });
  writes.set(key, settled);
  return change;
}

export function rememberChatTurn(key: string, scope: string, sessionId: string, turn: SavedChatTurn) {
  const { reply, recommendedProducts, followUpPrompts, compareHighlights } = turn.reply;
  return write(key, scope, sessionId, {
    id: turn.id,
    question: turn.question,
    hadPhoto: turn.hadPhoto,
    reply: {
      comparison: turn.reply.comparison,
      reply: reply.slice(0, 12_000),
      recommendedProducts: (recommendedProducts ?? []).slice(0, 10).map(({ id, name, shopName, minPrice, imageUrl }) => ({
        id, name, shopName, minPrice, imageUrl: imageUrl?.startsWith('https://') ? imageUrl : undefined,
      })),
      followUpPrompts: (followUpPrompts ?? []).slice(0, 3),
      compareHighlights: compareHighlights?.slice(0, 6),
    },
  });
}

export function resetChatHistory(key: string, scope: string, newSessionId: string) {
  return write(key, scope, newSessionId);
}
