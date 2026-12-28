import assert from 'node:assert/strict';
import test from 'node:test';
import { chatPreview, readChatStream } from '../src/chat-stream';
import { conversationScope, questionFields } from '../src/chat-context';
import { isSimilarComparison, nearestPeer, compareShopProducts } from '../src/chat-comparison';
import type { Product } from '../src/api';
import { inlineText, recentCards, replyBlocks } from '../src/chat-content';

test('Inline product placement preserves 1-based indexes, skips invalid references and groups remaining cards', () => {
  const cards = ['a', 'b', 'b', 'c', 'd'].map(id => ({id}));
  assert.deepEqual(replyBlocks('Gợi ý [[CARD:2]] [[card : 2]] [[CARD:10]]Và [[CARD:1]]', cards), [
    { type: 'text', value: 'Gợi ý' }, { type: 'cards', indexes: [1] },
    { type: 'text', value: 'Và' }, { type: 'cards', indexes: [0, 3, 4] },
  ]);
  assert.deepEqual(replyBlocks('[[CARD:0]]', []), []);
});
test('Group an explicit product with its own heading, preserve the intro and any extra products', () => {
  const cards = [{id:'coat'}, {id:'shoes'}, {id:'bag'}];
  const answer = 'Buổi tối.\r\n\r\n**Áo khoác**\r\nChọn **size M**.\r\n[[CARD:1]]\n## Phụ kiện\n[Xem túi](card:3)\n[[CARD:3]]';
  assert.deepEqual(replyBlocks(answer, cards), [
    { type: 'text', value: 'Buổi tối.' },
    { type: 'pick', index: 0, title: 'Áo khoác', advice: 'Chọn **size M**.' },
    { type: 'pick', index: 2, title: 'Phụ kiện', advice: '[Xem túi](card:3)' },
    { type: 'cards', indexes: [1] },
  ]);
});

test('Never attach headings to fallback cards, invalid references or plain inline emphasis', () => {
  for (const body of ['**Lưu ý**\nGiặt nhẹ.', '**Lưu ý**\nGiặt nhẹ.[[CARD:7]]', 'Mặc **áo** này.[[CARD:1]]']) {
    const blocks = replyBlocks(body, [{ id: 'a' }]);
    assert.deepEqual(blocks.map(b => b.type), ['text', 'cards']);
  }
});

test('Comparison table stays between its caption and advice', () => {
  assert.deepEqual(replyBlocks('So sánh\n| Kiểu | Giá |\n|:---|---:|\n| A | 200k |\nGợi ý', []), [
    {type: 'text', value: 'So sánh'}, {type: 'table', rows: [['Kiểu', 'Giá'], ['A','200k']]}, {type: 'text', value: 'Gợi ý'},
  ]);
  assert.deepEqual(replyBlocks('A | B\nhoặc C', []), [{ type: 'text', value: 'A | B\nhoặc C' }]);
});
test('Comparison links preserve bracketed shop tags in product names', () => {
  assert.deepEqual(inlineText('[[BEST SELLER] Áo sơ mi](card:3)'), [
    { text: '[BEST SELLER] Áo sơ mi', bold: false, cardIndex: 2 },
  ]);
});

test('Product links inside bold text keep their targets and headings stay readable', () => {
  assert.deepEqual(inlineText('## Gợi ý\n**[Áo](card:2)**'), [
    {text:'Gợi ý', bold:true, cardIndex:undefined}, {text:'\n', bold:false, cardIndex:undefined},
    {text:'Áo', bold:true, cardIndex:1},
  ]);
});
test('Suggestion shelf uses the latest data per product, without mutating the conversation', () => {
  const older = {id:'a', price: 99};
  const newer = {id:'a', price: 80};
  const turns = [{reply: {recommendedProducts:[older,{id:'b',price:110}]}},{reply:{recommendedProducts:[newer]}},{}];
  assert.deepEqual(recentCards(turns), [newer, {id:'b',price:110}]);
  assert.equal(turns[0].reply?.recommendedProducts[0].price,99);
});

test('Product and shop questions use the web shop scope, including the selected product when present', () => {
  assert.deepEqual(questionFields('Giá?', 'abc', 'shop1', 'shirt'), {
    message: 'Giá?', sessionId: 'abc', contextScope: 'SHOP_SCOPED', shopId: 'shop1', productId: 'shirt',
  });
  assert.deepEqual(questionFields('Gợi ý', 'abc', 'shop1'), {
    message: 'Gợi ý', sessionId: 'abc', contextScope: 'SHOP_SCOPED', shopId: 'shop1',
  });
  assert.deepEqual(questionFields('Gợi ý', 'abc'), {
    message: 'Gợi ý', sessionId: 'abc', contextScope: 'PLATFORM_WIDE',
  });
  assert.throws(() => questionFields('Giá?', 'abc', undefined, 'shirt'), /gian hàng/);
});

test('History is isolated per shop and product without moving previous platform chats', () => {
  assert.equal(conversationScope(), 'platform');
  assert.equal(conversationScope('shirt', 'shop1'), 'product.shirt');
  assert.notEqual(conversationScope(undefined, 'shop1'), conversationScope(undefined, 'shop2'));
  assert.notEqual(conversationScope(undefined, 'shop1'), conversationScope('shop1'));
});

const product = (id: string, kind: string, price: number, stock = 1): Product => ({
  id, shopId: 'torano', shopName: 'Torano', name: kind + ' ' + id,
  category: 'FASHION', categoryPath: ['Thời Trang Nam', 'Áo khoác', kind],
  variants: [{ id: id + '-sku', skuCode: id, sellingPrice: price, stock }],
});
const jacket = product('jacket', 'Áo khoác gió', 499000);
const jeans = product('jeans', 'Quần Jeans Slim', 449000);
const next = product('next', 'Áo Khoác Gió', 449000);
test('TORANO does not compare an only jacket to jeans or widen scope without a choice', async () => {
  const result = await compareShopProducts(jacket, [jacket, jeans], async () => assert.fail('should not compare'));
  assert.equal(result.comparison, 'no-peer');
  assert.equal(result.recommendedProducts.length, 0);
  assert.doesNotMatch(result.reply, /jeans/i);
});
test('Comparison respects shop, type, availability and current price before sorting by price distance', () => {
  const options = [
    jacket, jeans, { ...next, id: 'other', shopId: 'other' }, product('sold', 'Áo khoác gió', 499000, 0),
    product('expensive', 'Áo khoác gió', 600000), next,
  ];
  assert.equal(nearestPeer(jacket, options)?.id, next.id);
  assert.equal(nearestPeer(jacket, options.slice(0, 4)), undefined);
  assert.equal(nearestPeer({ ...jacket, categoryPath: [] }, [next]), undefined);
});
test('Only focused similar-product comparisons use the matching shortcut', () => {
  assert.equal(isSimilarComparison('So sánh với mẫu áo khoác gió cùng tầm giá trong shop', jacket), true);
  assert.equal(isSimilarComparison('So với các mẫu cùng tầm giá thì sao?', jacket), true);
  assert.equal(isSimilarComparison('So sánh với jeans', jacket), false);
  assert.equal(isSimilarComparison('Gợi ý một áo gió khác', jacket), false);
});
test('Comparison excludes unsupported confidence claims for unrated products', async () => {
  const reviewed = { ...jacket, reviewSummary: { reviewCount: 4, avgRating: 4.5 } };
  const mixed = await compareShopProducts(reviewed, [next], async () => ({
    products: [reviewed, next], aiVerdict: 'Hai mẫu có độ tin cậy 100%',
  }));
  assert.doesNotMatch(mixed.reply, /100%/);
  assert.match(mixed.reply, /Chưa đủ đánh giá/);
  const complete = await compareShopProducts(reviewed, [next], async () => ({
    products: [reviewed, { ...next, reviewSummary: reviewed.reviewSummary }], aiVerdict: 'Gợi ý hợp lệ',
  }));
  assert.match(complete.reply, /Gợi ý hợp lệ/);
});

test('Comparison binds cards to both requested IDs even when the response order changes', async () => {
  const result = await compareShopProducts(jacket, [next], async ids => {
    assert.deepEqual(ids, ['jacket', 'next']);
    return { products: [next, jacket], aiVerdict: 'Chọn theo nhu cầu' };
  });
  assert.deepEqual(result.recommendedProducts.map(card => card.id), ['jacket','next']);
  assert.equal(result.comparison, 'matched');
  assert.equal(replyBlocks(result.reply, result.recommendedProducts).some(block => block.type === 'table'), true);
  await assert.rejects(compareShopProducts(jacket, [next], async () => ({ products: [jacket, jeans] })), /mẫu/);
});

function events(text: string, byteLength = 17) {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += byteLength) controller.enqueue(bytes.slice(i, i + byteLength));
      controller.close();
    },
  });
}

const meta = 'event: meta\ndata: {"recommendedProducts":[{"id":"shirt"}],"followUpPrompts":["Cỡ nào?"]}\n\n';

test('Streaming a product introduction keeps the reading position when cards arrive', async () => {
  const intro = 'Mix áo sơ mi với quần suông.';
  for (const tail of ['\n\n**Quần', '\n**Quần tây**\nDáng đứng.', '\r\n## Quần tây\r\nDáng đứng.', ' [[CARD:1]]\nThêm gợi ý']) {
    assert.equal(chatPreview(intro + tail, true), intro);
  }
  assert.equal(chatPreview('Chọn **size M** cho vừa.', true), 'Chọn size M cho vừa.');
  const full = intro + '\n\n**Quần tây**\nDáng đứng. [[CARD:1]]';
  const previews: string[] = [];
  const reply = await readChatStream(events(meta +
    'event: delta\ndata: ' + JSON.stringify({ text: full }) + '\n\nevent: done\ndata: {}\n\n'
  ), undefined, text => previews.push(text));
  assert.deepEqual(previews, [intro]);
  assert.equal(reply.reply, full);
});

test('Preview hides incomplete product markers and tables while the full reply retains them', async () => {
  assert.equal(chatPreview('**Áo sơ mi** [[CAR'), 'Áo sơ mi');
  assert.equal(chatPreview('Xem [áo](card:1) [[CARD:1]]\n| Giá |'), 'Xem áo');
  assert.equal(chatPreview('| Tên | Giá'), '');
  const previews: string[] = [];
  const reply = await readChatStream(events(meta +
    'event: delta\ndata: {"text":"Xem [áo](card:1) [[CARD:1]]"}\n\nevent: done\ndata: {}\n\n'
  ), undefined, text => previews.push(text));
  assert.deepEqual(previews, ['Xem áo']);
  assert.equal(reply.reply, 'Xem [áo](card:1) [[CARD:1]]');
});

test('Chat shows the actual progress before completion and reassembles split UTF-8, cards and prompts', async () => {
  const labels: string[] = [];
  const google = 'Đang tra cứu xu hướng & kiến thức mới nhất trên Google Search...';
  const stream = events(
    ': keepalive\r\n\r\nevent: status\r\ndata: {"step":"catalog","label":"Đang lọc sản phẩm"}\r\n\r\n' +
    'event: status\ndata: {"step":"web_search",\ndata: "label":"' + google + '"}\n\n' +
    'event: status\ndata: {"step":"composing","label":"Tổng hợp"}\n\n' + meta +
    'event: delta\ndata: {"text":"Áo sơ mi "}\n\nevent: delta\ndata: {"text":"[[CARD:1]] 👕"}\n\n' +
    'event: done\ndata: {"traceId":"id"}', 1,
  );
  const reply = await readChatStream(stream, label => labels.push(label));
  assert.deepEqual(labels, ['Đang lọc sản phẩm', google, 'Tổng hợp', 'Đang soạn câu trả lời…']);
  assert.equal(reply.reply, 'Áo sơ mi [[CARD:1]] 👕');
  assert.equal(reply.recommendedProducts[0].id, 'shirt');
  assert.deepEqual(reply.followUpPrompts, ['Cỡ nào?']);
});

test('Chat without a web lookup never announces Google Search', async () => {
  const labels: string[] = [];
  const reply = await readChatStream(events(
    'event: status\ndata: {"label":"  "}\n\n' + meta +
    'event: delta\ndata: {"text":"Xin chào"}\n\nevent: done\ndata: {}\n\n',
  ), label => labels.push(label));
  assert.deepEqual(labels, ['Đang soạn câu trả lời…']);
  assert.equal(reply.reply, 'Xin chào');
});

test('A broken stream or service error cannot become a saved partial answer', async () => {
  await assert.rejects(readChatStream(events(meta + 'event: delta\ndata: {"text":"Chưa xong"}\n\n')), /gián đoạn/);
  await assert.rejects(readChatStream(events('event: error\ndata: {"status":500,"detail":"internal"}\n\n')), /MIXI/);
  await assert.rejects(readChatStream(events(meta + 'event: delta\ndata: invalid\n\nevent: done\ndata: {}\n\n')), /gián đoạn/);
});
