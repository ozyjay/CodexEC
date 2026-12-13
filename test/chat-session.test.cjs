const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ChatSession } = require('../src/chat-session.cjs');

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
