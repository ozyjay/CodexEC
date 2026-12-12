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
