const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setImmediate: nextTurn } = require('node:timers/promises');
const { ConversationStore } = require('../src/conversations/conversation-store.cjs');

test('workspace archives retain separate conversations, current selection and the Codex thread', async () => {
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
  await nextTurn();

  const reopenedChat = new ConversationStore(storage, 'chat', onError);
  assert.equal(reopenedChat.current().entries[0].status, 'interrupted');
  assert.equal(reopenedChat.list().length, 2);
  assert.equal(reopenedChat.open(first).entries[0].reply, 'Original reply.');
  await nextTurn();
  assert.equal(new ConversationStore(storage, 'chat', onError).current().id, first);
  assert.equal(new ConversationStore(storage, 'codex', onError).current().threadId, 'codex-thread');
});

function controlledStore() {
  /** @type {{value: any, resolve: () => void, reject: (error: Error) => void}[]} */
  const writes = [];
  /** @type {Error[]} */
  const errors = [];
  const storage = {
    get() {},
    update(key, value) {
      return new Promise((resolve, reject) => writes.push({
        value: structuredClone(value), resolve: () => resolve(undefined), reject,
      }));
    },
  };
  const store = new ConversationStore(storage, 'chat', error => errors.push(error));
  return { store, writes, errors };
}

test('saves and clear reach storage one at a time in invocation order', async () => {
  const { store, writes } = controlledStore();
  store.save({ entries: [{ draft: 'first' }] });
  const first = store.activeId;
  store.save({ entries: [{ draft: 'second' }] });
  const cleared = store.clear();
  assert.equal(store.current(), undefined);
  store.save({ entries: [{ draft: 'after clear' }] });
  await nextTurn();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].value.activeId, first);
  assert.equal(writes[0].value.records[0].entries[0].draft, 'first');

  writes[0].resolve();
  await nextTurn();
  assert.equal(writes.length, 2);
  assert.equal(writes[1].value.records[0].entries[0].draft, 'second');
  writes[1].resolve();
  await nextTurn();
  assert.equal(writes.length, 3);
  assert.equal(writes[2].value, undefined);
  writes[2].resolve();
  await cleared;
  await nextTurn();
  assert.equal(writes.length, 4);
  assert.equal(writes[3].value.activeId, store.activeId);
  assert.deepEqual(writes[3].value.records, store.list());
  writes[3].resolve();
});

test('failed saves report once and failed clears reject without blocking the next flush', async () => {
  const { store, writes, errors } = controlledStore();
  store.save({ entries: [{ draft: 'first' }] });
  const cleared = store.clear();
  const flushed = store.flush();
  await nextTurn();
  assert.equal(writes.length, 1);
  const failure = new Error('save failed');
  writes[0].reject(failure);
  await nextTurn();
  assert.equal(writes.length, 2);
  writes[1].reject(new Error('clear failed'));
  await assert.rejects(cleared, /clear failed/);
  await nextTurn();
  writes[2].resolve();
  await flushed;
  assert.deepEqual(errors, [failure]);
});

test('switching conversations during recovery preserves the recovered entry in storage', async () => {
  const { store, writes } = controlledStore();
  store.save({ entries: [{ status: 'interrupted' }] });
  const [saved] = store.list();
  const entry = { status: 'completed', reply: 'Recovered' };
  const recovered = store.replaceEntry(saved, 0, entry);
  store.startNew();
  await nextTurn();
  assert.equal(writes.length, 1);
  writes[0].resolve();
  await nextTurn();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].value.records[0].entries, [entry]);
  assert.equal(store.list()[0], saved);
  writes[1].resolve();
  assert.equal(await recovered, true);
  await nextTurn();
  assert.equal(writes[2].value.activeId, undefined);
  assert.deepEqual(writes[2].value.records[0].entries, [entry]);
  writes[2].resolve();
});

test('a newer save supersedes an in-flight recovery in memory and storage', async () => {
  const { store, writes } = controlledStore();
  store.save({ entries: [{ status: 'interrupted' }] });
  await nextTurn();
  writes[0].resolve();
  const recovered = store.replaceEntry(store.list()[0], 0, { reply: 'Recovered' });
  await nextTurn();
  store.save({ entries: [{ reply: 'Newer' }] });
  writes[1].resolve();
  assert.equal(await recovered, false);
  await nextTurn();
  assert.equal(store.current().entries[0].reply, 'Newer');
  assert.deepEqual(writes[2].value.records, store.list());
  writes[2].resolve();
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
