const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ConversationStore } = require('../src/conversation-store.cjs');

test('workspace archives retain separate conversations, current selection and the Codex thread', () => {
  const values = new Map();
  const storage = {
    get(key) { return structuredClone(values.get(key)); },
    async update(key, value) { values.set(key, structuredClone(value)); },
  };
  const onError = error => assert.fail(error);
  const chat = new ConversationStore(storage, 'chat', onError);
  const codex = new ConversationStore(storage, 'codex', onError);
  const entries = [{ draft: 'Original prompt.', reply: 'Original reply.', status: 'completed' }];
  chat.save({ entries });
  const first = chat.current().id;
  entries[0].reply = 'A later mutation.';
  chat.startNew();
  assert.equal(chat.current(), undefined);
  chat.save({ entries: [{ draft: 'New prompt.', reply: '', status: 'inProgress' }] });
  codex.save({ entries, cwd: '/workspace', threadId: 'codex-thread' });

  const reopenedChat = new ConversationStore(storage, 'chat', onError);
  assert.equal(reopenedChat.current().entries[0].status, 'interrupted');
  assert.equal(reopenedChat.list().length, 2);
  assert.equal(reopenedChat.open(first).entries[0].reply, 'Original reply.');
  assert.equal(new ConversationStore(storage, 'chat', onError).current().id, first);
  assert.equal(new ConversationStore(storage, 'codex', onError).current().threadId, 'codex-thread');
});

test('recovery backfills missing IDs and interrupts only unfinished work on a copy', () => {
  const record = {
    id: 'conversation',
    entries: [
      { id: 'existing', status: 'inProgress', activities: [{ status: 'completed' }, { status: 'inProgress' }] },
      { status: 'completed', activities: [{ status: 'inProgress' }] },
    ],
  };
  const original = structuredClone(record);
  const storage = { get: () => ({ activeId: record.id, records: [record] }) };
  const store = new ConversationStore(storage, 'codex', assert.fail);

  assert.deepEqual(store.current().entries, [
    { id: 'existing', status: 'interrupted', activities: [{ status: 'completed' }, { status: 'interrupted' }] },
    { id: 'conversation/1', status: 'completed', activities: [{ status: 'inProgress' }] },
  ]);
  assert.deepEqual(store.list(), [original]);
});
