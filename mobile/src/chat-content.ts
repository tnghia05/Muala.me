// MIXI numbers product references from 1. Keep the original indexes even for duplicate cards.
export type ReplyBlock =
  | { type: 'text'; value: string }
  | { type: 'table'; rows: string[][] }
  | { type: 'cards'; indexes: number[] }
  | { type: 'pick'; index: number; title: string; advice: string };

function tableCells(line: string) {
  return line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
}

function addText(blocks: ReplyBlock[], raw: string) {
  const lines = raw.trim().split('\n');
  let start = 0;
  function flush(end: number) {
    const value = lines.slice(start, end).join('\n').trim();
    if (value) blocks.push({ type: 'text', value });
  }
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i].includes('|') || !lines[i + 1].includes('|')) continue;
    const header = tableCells(lines[i]);
    const rule = tableCells(lines[i + 1]);
    if (header.length < 2 || rule.length !== header.length || !rule.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;
    flush(i);
    const rows = [header];
    i += 2;
    while (i < lines.length && lines[i].includes('|') && tableCells(lines[i]).length === header.length) {
      rows.push(tableCells(lines[i++]));
    }
    blocks.push({ type: 'table', rows });
    start = i;
    i--;
  }
  flush(lines.length);
}

// A standalone heading before an explicit card marker belongs to that recommendation.
// Trailing cards added as a fallback must never pick up unrelated advice.
function groupPick(blocks: ReplyBlock[], index: number) {
  const last = blocks.at(-1);
  if (last?.type !== 'text') return false;
  const headings = last.value.matchAll(/^[ \t]*(?:#{1,6}[ \t]+(.+?)|\*\*([^*\n]+)\*\*)[ \t]*\r?$/gm);
  const heading = Array.from(headings).at(-1);
  if (!heading) return false;
  const title = (heading[1] || heading[2]).trim();
  const advice = last.value.slice(heading.index + heading[0].length).trim();
  if (!title || !advice || title.length > 120) return false;
  const intro = last.value.slice(0, heading.index).trim();
  if (intro) last.value = intro;
  else blocks.pop();
  blocks.push({ type: 'pick', index, title, advice });
  return true;
}

export function replyBlocks(text: string, cards: readonly { id: string }[]) {
  const blocks: ReplyBlock[] = [];
  const seen = new Set<string>();
  const addCard = (index: number, explicit = false) => {
    const card = cards[index];
    if (!card?.id || seen.has(card.id)) return;
    seen.add(card.id);
    if (explicit && groupPick(blocks, index)) return;
    const last = blocks.at(-1);
    if (last?.type === 'cards') last.indexes.push(index);
    else blocks.push({ type: 'cards', indexes: [index] });
  };
  let start = 0;
  for (const match of text.matchAll(/\[\[CARD\s*:\s*(\d+)\]\]/gi)) {
    addText(blocks, text.slice(start, match.index));
    addCard(Number(match[1]) - 1, true);
    start = match.index + match[0].length;
  }
  addText(blocks, text.slice(start));
  cards.forEach((_, index) => addCard(index));
  return blocks;
}

// A product name may include a tag like [BEST SELLER] inside its link caption.
const cardCaption = /\[(?:[^\[\]\n]|\[[^\[\]\n]*\])+\]/.source;
const cardLink = cardCaption + /\(card:\d+\)/.source;
const inlineTokens = new RegExp('(' + /\*\*[^*]+\*\*/.source + '|' + cardLink + ')', 'gi');
const linkTokens = new RegExp('(' + cardLink + ')', 'gi');
const linkTarget = new RegExp('^(' + cardCaption + ')' + /\(card:(\d+)\)$/.source, 'i');

export function inlineText(text: string) {
  return text
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+(.+)$/gm, (_, title: string) => '**' + title.replace(/\*\*/g, '') + '**')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .split(inlineTokens)
    .filter(Boolean)
    .flatMap((part) => {
      const bold = part.startsWith('**') && part.endsWith('**');
      return (bold ? part.slice(2, -2) : part).split(linkTokens).filter(Boolean).map((chunk) => {
        const link = chunk.match(linkTarget);
        return { text: link ? link[1].slice(1, -1) : chunk, bold, cardIndex: link ? Number(link[2]) - 1 : undefined };
      });
    });
}

export function recentCards<T extends { id: string }>(turns: readonly { reply?: { recommendedProducts?: T[] } }[]) {
  const products = new Map<string, T>();
  for (let i = turns.length - 1; i >= 0; i--) {
    for (const card of turns[i].reply?.recommendedProducts ?? []) {
      if (card.id && !products.has(card.id)) products.set(card.id, card);
    }
  }
  return [...products.values()];
}
