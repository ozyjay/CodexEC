const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ChatSession } = require('../src/conversations/chat-session.cjs');

function streamingChat() {
  const turns = [];
  const updates = [];
  const saves = [];
  const connection = {
    chatModel: { id: 'model', efforts: ['low'] },
    reply(model, history, effort, signal, delta, research) {
      return new Promise((resolve, reject) => turns.push({ delta, research, resolve, reject }));
    },
  };
  const chat = new ChatSession(connection,
    () => updates.push(structuredClone(chat.snapshot())),
    record => saves.push(structuredClone(record)));
  chat.send('First', 'low');
  return { chat, turns, updates, saves };
}

test('Chat accumulates fragments immediately and publishes at most once per streaming interval', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { chat, turns, updates, saves } = streamingChat();
  const [turn] = turns;
  turn.delta('A');
  t.mock.timers.tick(32);
  turn.delta('B');
  turn.research.report({ url: 'https://example.org/' });
  assert.equal(chat.snapshot().entries[0].reply, 'AB');
  assert.equal(updates.length, 1);
  t.mock.timers.tick(1);
  assert.equal(updates.length, 2);
  assert.equal(updates[1].entries[0].reply, 'AB');
  assert.equal(updates[1].entries[0].references.length, 1);

  // One fragment per millisecond for 30 intervals.
  for (let i = 0; i < 990; i++) {
    turn.delta('c');
    t.mock.timers.tick(1);
  }
  assert.equal(updates.length, 2 + 30);
  assert.equal(updates.at(-1).entries[0].reply, 'AB' + 'c'.repeat(990));
  t.mock.timers.tick(1000);
  assert.equal(updates.length, 2 + 30);
  assert.equal(saves.length, 1);
  turn.resolve('');
  await Promise.resolve();
});

test('Chat publishes completion immediately and ignores stale updates during the next turn', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { chat, turns, updates, saves } = streamingChat();
  const [turn] = turns;
  turn.delta('Partial');
  turn.resolve('Final reply');
  await Promise.resolve();
  assert.equal(updates.length, 2);
  assert.equal(updates[1].busy, false);
  assert.equal(updates[1].entries[0].status, 'completed');
  assert.equal(updates[1].entries[0].reply, 'Final reply');
  assert.equal(saves.length, 2);
  assert.deepEqual(saves[1].entries, updates[1].entries);

  chat.send('Next', 'low');
  turn.delta('late');
  t.mock.timers.tick(1000);
  assert.equal(updates.length, 3);
  assert.equal(chat.snapshot().entries[0].reply, 'Final reply');
  turns[1].delta('New reply');
  t.mock.timers.tick(33);
  assert.equal(updates[3].entries[1].reply, 'New reply');
  turns[1].resolve('Done');
  await Promise.resolve();
});

test('Chat publishes stopping and interruption immediately even when the provider takes time to stop', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { chat, turns, updates, saves } = streamingChat();
  const [turn] = turns;
  turn.delta('Partial');
  chat.stop();
  assert.equal(updates.length, 2);
  assert.equal(updates[1].stopping, true);
  assert.equal(updates[1].entries[0].reply, 'Partial');
  turn.delta('late');
  t.mock.timers.tick(1000);
  assert.equal(updates.length, 2);
  turn.resolve('Ignored');
  await Promise.resolve();
  assert.equal(updates.length, 3);
  assert.equal(updates[2].busy, false);
  assert.equal(updates[2].entries[0].status, 'interrupted');
  assert.equal(updates[2].entries[0].reply, 'Partial');
  assert.deepEqual(saves[1].entries, updates[2].entries);
  t.mock.timers.tick(1000);
  assert.equal(updates.length, 3);
});

test('a failed Chat reply publishes unsent progress immediately and cancels the pending update', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { turns, updates, saves } = streamingChat();
  turns[0].delta('Partial');
  turns[0].reject(new Error('Failed'));
  await Promise.resolve();
  assert.equal(updates.length, 2);
  assert.equal(updates[1].busy, false);
  assert.equal(updates[1].entries[0].status, 'failed');
  assert.equal(updates[1].entries[0].reply, 'Partial');
  assert.deepEqual(saves[1].entries, updates[1].entries);
  t.mock.timers.tick(1000);
  assert.equal(updates.length, 2);
});

test('Chat sends the selected effort and completed Chat history, discarding stopped replies from context', async () => {
  const calls = [];
  let turnFinished;
  const connection = {
    chatModel: { id: 'gpt-6.3-astra', efforts: ['low', 'high'] },
    reply(model, history, effort, signal, onDelta) {
      onDelta('Partial reply');
      return new Promise((resolve, reject) => {
        calls.push({ model, history, effort, resolve });
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    },
  };
  const chat = new ChatSession(connection, () => {
    if (!chat.snapshot().busy) turnFinished?.();
  });
  const nextCompletion = () => new Promise(resolve => { turnFinished = resolve; });
  assert.equal(chat.send('First prompt', 'medium'), false);
  let done = nextCompletion();
  assert.equal(chat.send('First prompt', 'low'), true);
  assert.equal(chat.send('Concurrent prompt', 'low'), false);
  assert.equal(chat.snapshot().entries[0].reply, 'Partial reply');
  assert.equal(chat.snapshot().historyRevision, 0);
  calls[0].resolve('First full reply');
  await done;
  assert.equal(chat.snapshot().historyRevision, 1);

  done = nextCompletion();
  assert.equal(chat.send('Stopped prompt', 'high'), true);
  chat.stop();
  await done;
  assert.equal(chat.snapshot().entries[1].status, 'interrupted');
  assert.equal(chat.snapshot().historyRevision, 1);

  done = nextCompletion();
  assert.equal(chat.send('Follow-up prompt', 'high'), true);
  assert.equal(calls[2].effort, 'high');
  assert.deepEqual(calls[2].history, [
    { role: 'user', content: 'First prompt' },
    { role: 'assistant', content: 'First full reply' },
    { role: 'user', content: 'Follow-up prompt' },
  ]);
  calls[2].resolve('A follow-up reply');
  await done;
  chat.newConversation();
  assert.deepEqual(chat.snapshot().entries, []);
  assert.equal(chat.snapshot().historyRevision, 3);
});

test('Continue restores a partial turn, preserves streamed progress and rejects stale requests', async () => {
  const calls = [];
  const failures = [];
  const connection = {
    chatModel: { id: 'model', efforts: ['low', 'high'] },
    async reply(model, history, effort, signal, delta) {
      calls.push({ history, effort });
      if (calls.length === 1) {
        delta(' a');
        throw new DOMException('Expired', 'TimeoutError');
      }
      delta(' choice');
      return ' choice.';
    },
  };
  const chat = new ChatSession(connection, () => {}, undefined, reason => failures.push(reason));
  const entry = { draft: 'Explain', effort: 'low', reply: 'Make', status: 'failed', error: 'Failed' };
  chat.restoreConversation({ entries: [entry] });
  const request = { continuationId: chat.snapshot().continuationId, modelId: 'model', effort: 'high' };
  assert.equal(chat.continueReply({ ...request, modelId: 'old' }), false);
  assert.equal(chat.continueReply({ ...request, effort: 'max' }), false);
  assert.equal(chat.continueReply(request), true);
  assert.equal(chat.continueReply(request), false);
  await new Promise(setImmediate);
  assert.equal(entry.reply, 'Make a');
  assert.match(entry.error, /two minutes/);
  assert.deepEqual(failures, ['timeout']);
  assert.equal(chat.continueReply(request), false);
  assert.equal(chat.continueReply({ ...request, continuationId: chat.snapshot().continuationId }), true);
  await new Promise(setImmediate);
  assert.equal(calls[1].effort, 'high');
  assert.deepEqual(calls[1].history.slice(0, 2), [
    { role: 'user', content: 'Explain' }, { role: 'assistant', content: 'Make a' },
  ]);
  assert.match(calls[1].history[2].content, /Continue/);
  assert.equal(entry.reply, 'Make a choice.');
  assert.equal(entry.status, 'completed');
  assert.equal(chat.snapshot().entries.length, 1);
  assert.equal(chat.snapshot().continuationId, undefined);
  assert.equal(chat.historyRevision, 2);
});
