const assert = require('node:assert/strict');
const { test } = require('node:test');
const { startNewConversation } = require('../src/conversations/new-conversation.cjs');

test('an idle session resets the store, then the session, then notifies handover once', () => {
  const calls = [];
  startNewConversation(
    { startNew() { calls.push('store'); } },
    { active: undefined, newConversation() { calls.push('session'); } },
    { changed() { calls.push('handover'); } },
  );
  assert.deepEqual(calls, ['store', 'session', 'handover']);
});

test('an active Chat or Codex turn blocks all new conversation side effects', () => {
  for (const active of [new AbortController(), { turnId: 'running' }]) {
    startNewConversation(
      { startNew: assert.fail },
      { active, newConversation: assert.fail },
      { changed: assert.fail },
    );
  }
});
