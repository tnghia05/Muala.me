import type { ChatReply } from './api';

function interrupted() {
  return new Error('Kết nối với MIXI bị gián đoạn. Bạn thử lại nhé.');
}

// Never show partial card markup, links or a cut-off table while the answer is arriving.
export function chatPreview(text: string, hasProducts = false) {
  // Product headings and their advice move into cards on completion. Stream only the
  // introduction in that case so the reader doesn't see the same content jump twice.
  const prose = hasProducts
    ? text.split(/(?:^|\n)[ \t]*(?:#{1,6}[ \t]+|\*\*[^*\n]*(?:\*\*[ \t]*\r?$|$))|\[\[CARD\s*:/im, 1)[0]
    : text;
  return prose.split(/(?:^|\n)\s*\|/, 1)[0]
    .replace(/\[\[CARD\s*:\s*\d+\]\]/gi, '')
    .replace(/\[([^\]]+)\]\(card:\d+\)/gi, '$1')
    .replace(/\[[^\n]*$/g, '')
    .replace(/^[ \t]*#{1,6}\s+/gm, '')
    .replace(/\*\*/g, '')
    .trim();
}

// Frames can span multiple native reads, including the bytes of a Vietnamese character.
export async function readChatStream(
  body: ReadableStream<Uint8Array>,
  onProgress?: (label: string) => void,
  onPreview?: (text: string) => void,
): Promise<ChatReply> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let meta: Omit<ChatReply, 'reply'> | undefined;
  let reply = '';
  let nextPreview = 0;
  let lastPreview = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = done ? '' : blocks.pop() ?? '';

      for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        if (!event || !['status', 'meta', 'delta', 'error', 'done'].includes(event)) continue;
        const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
        if (event === 'error') throw new Error('MIXI chưa trả lời được câu hỏi này. Bạn thử lại nhé.');
        if (event === 'done') {
          if (!meta || !reply.trim()) throw interrupted();
          return { ...meta, reply };
        }
        let payload;
        try {
          payload = JSON.parse(data);
        } catch {
          throw interrupted();
        }
        if (event === 'status') {
          if (!meta && typeof payload?.label === 'string' && payload.label.trim()) onProgress?.(payload.label.trim());
        } else if (event === 'meta') {
          if (!Array.isArray(payload?.recommendedProducts) || !Array.isArray(payload.followUpPrompts)) throw interrupted();
          meta = payload;
          onProgress?.('Đang soạn câu trả lời…');
        } else if (event === 'delta') {
          if (typeof payload?.text !== 'string') throw interrupted();
          reply += payload.text;
          if (onPreview && meta && Date.now() >= nextPreview) {
            nextPreview = Date.now() + 85;
            const text = chatPreview(reply, meta.recommendedProducts.length > 0);
            if (text && text !== lastPreview) {
              lastPreview = text;
              onPreview(text);
            }
          }
        }
      }
      if (done) throw interrupted();
    }
  } finally {
    reader.releaseLock();
  }
}
