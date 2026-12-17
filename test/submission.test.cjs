const assert = require('node:assert/strict');
const { test } = require('node:test');
const { submit } = require('../src/submission.cjs');

const chat = { id: 'reply' };
const codex = { id: 'task' };
const request = { type: 'chatSend', modelId: chat.id, draft: '  Explain  ', effort: 'low', requestId: 1 };

test('routes each submission unchanged to the selected mode and returns its decision', () => {
  for (const mode of ['chat', 'codex']) {
    const message = { ...request, type: mode + 'Send', modelId: mode === 'chat' ? chat.id : codex.id,
      effort: mode === 'chat' ? '' : 'high', attachmentId: 'context', recommendation: 'medium', applied: false };
    for (const accepted of [true, false]) {
      let calls = 0;
      const result = submit(message, chat, codex, {
        send(destination, received) {
          calls++;
          assert.equal(destination, mode);
          assert.equal(received, message);
          assert.equal(received.draft, request.draft);
          assert.equal(received.effort, mode === 'chat' ? '' : 'high');
          return accepted;
        },
      });
      assert.equal(calls, 1);
      assert.equal(result, accepted);
    }
  }
});

test('ignores malformed submissions without sending or acknowledging them', () => {
  for (const fields of [
    { type: 'unknown' }, { draft: ' \n ' }, { draft: 42 }, { effort: null },
    { requestId: undefined }, { requestId: '1' }, { requestId: 1.5 }, { requestId: 2 ** 53 },
  ]) {
    assert.equal(submit({ ...request, ...fields }, chat, codex, { send: assert.fail }), undefined);
  }
});

test('rejects stale or unavailable models without sending to either mode', () => {
  const never = { send: assert.fail };
  assert.equal(submit({ ...request, modelId: codex.id }, chat, codex, never), false);
  assert.equal(submit({ ...request, type: 'codexSend' }, chat, codex, never), false);
  assert.equal(submit({ ...request, modelId: undefined }, chat, codex, never), false);
  assert.equal(submit(request, undefined, codex, never), false);
  assert.equal(submit({ ...request, type: 'codexSend' }, chat, null, never), false);
});
