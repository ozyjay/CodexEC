const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { CodexSession, resolveModel } = require('../src/codex-session.cjs');

const catalogue = [{
  id: 'listed',
  model: 'listed',
  displayName: 'Listed model',
  supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'high' }],
  defaultReasoningEffort: 'low',
  isDefault: true,
}];

test('an unlisted configured model keeps its identity and sends with Codex defaults', async () => {
  const model = resolveModel({ model: 'custom', model_reasoning_effort: 'medium' }, catalogue);
  assert.deepEqual(model, { id: 'custom', name: 'custom', efforts: [], defaultEffort: '' });

  let complete;
  const completed = new Promise(resolve => { complete = resolve; });
  const calls = [];
  const session = new CodexSession({
    canUseWorkspace: () => true,
    onChange() {
      if (session.entries[0]?.status === 'completed') complete();
    },
  });
  session.model = model;
  session.cwd = process.cwd();
  session.server = {
    async request(method, params) {
      calls.push({ method, params });
      if (method === 'thread/start') return { thread: { id: 'thread' } };
      return { turn: { id: 'turn', status: 'completed' } };
    },
  };

  assert.equal(session.send('Draft', 'medium'), false);
  assert.equal(session.send('Draft', ''), true);
  await completed;
  assert.deepEqual(calls, [
    { method: 'thread/start', params: { cwd: process.cwd(), model: 'custom' } },
    {
      method: 'turn/start',
      params: { threadId: 'thread', input: [{ type: 'text', text: 'Draft', text_elements: [] }] },
    },
  ]);
});

test('listed models still use their advertised effort options', () => {
  assert.deepEqual(resolveModel({ model: 'listed', model_reasoning_effort: 'high' }, catalogue), {
    id: 'listed', name: 'Listed model', efforts: ['low', 'high'], defaultEffort: 'high',
  });
  assert.equal(resolveModel({ model_reasoning_effort: 'medium' }, catalogue).defaultEffort, 'low');
});

test('an unlisted OpenAI model uses documented efforts within the App Server protocol', () => {
  const model = 'gpt-6.2-sol';
  const config = { model, model_provider: 'openai', model_reasoning_effort: 'high' };
  assert.deepEqual(resolveModel(config, catalogue), {
    id: model, name: model, efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'high',
  });
  assert.equal(resolveModel({ model }, catalogue).defaultEffort, 'medium');
  assert.deepEqual(resolveModel({ ...config, model_provider: 'custom' }, catalogue).efforts, []);
  assert.deepEqual(resolveModel(config, [{ ...catalogue[0], model }]).efforts, ['low', 'high']);
  assert.deepEqual(resolveModel(config, [{ ...catalogue[0], model, supportedReasoningEfforts: [] }]).efforts, []);
});

test('tool activity updates in place and stays scoped to the active turn', () => {
  const session = new CodexSession({ canUseWorkspace: () => true, onChange() {} });
  session.model = resolveModel({}, catalogue);
  session.cwd = process.cwd();
  session.activityDirectories = [session.cwd];
  session.threadId = 'thread';
  session.threadLoaded = true;
  session.server = { async request() { return { turn: { id: 'turn', status: 'inProgress' } }; } };
  assert.equal(session.send('Check tests.', 'low'), true);

  const command = {
    type: 'commandExecution', id: 'command', command: 'npm test', status: 'inProgress',
    exitCode: null, aggregatedOutput: 'Output remains on the server.',
  };
  const changedFile = {
    type: 'fileChange', id: 'patch', status: 'inProgress',
    changes: [{ path: path.join(process.cwd(), 'old name.js'), kind: {
      type: 'update', move_path: path.join(process.cwd(), 'new name.js'),
    } }],
  };
  const event = { threadId: 'thread', turnId: 'turn' };
  session.notify('turn/started', { threadId: 'thread', turn: { id: 'turn' } });
  session.notify('item/started', { ...event, turnId: 'old-turn', item: command });
  assert.deepEqual(session.snapshot().entries[0].activities, []);
  session.notify('item/started', { ...event, item: command });
  session.notify('item/completed', { ...event, item: { ...command, status: 'failed', exitCode: 1 } });
  session.notify('item/started', { ...event, item: changedFile });
  session.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'interrupted' } });

  assert.deepEqual(session.snapshot().entries[0].activities, [
    { id: 'command', kind: 'command', status: 'failed', lines: ['npm test'], exitCode: 1 },
    {
      id: 'patch', kind: 'files', status: 'interrupted',
      lines: ['old name.js → new name.js'], exitCode: null,
    },
  ]);
});

test('a restored Codex conversation resumes its original thread before sending', async () => {
  const calls = [];
  let finish;
  const completed = new Promise(resolve => { finish = resolve; });
  const session = new CodexSession({
    canUseWorkspace: () => true,
    onChange() {
      if (session.entries[1]?.status === 'completed') finish();
    },
  });
  const cwd = process.cwd();
  session.model = resolveModel({}, catalogue);
  session.cwd = cwd;
  session.restoreConversation({
    threadId: 'saved-thread', cwd, entries: [{ status: 'completed', draft: 'First.', reply: 'Prior reply.' }],
  });
  session.server = {
    async request(method, params) {
      calls.push({ method, params });
      return { turn: { id: 'turn', status: 'completed' } };
    },
  };
  assert.equal(session.send('Follow up.', 'low'), true);
  await completed;
  assert.deepEqual(calls, [
    { method: 'thread/resume', params: { threadId: 'saved-thread', cwd, model: 'listed' } },
    { method: 'turn/start', params: { threadId: 'saved-thread',
      input: [{ type: 'text', text: 'Follow up.', text_elements: [] }], effort: 'low' } },
  ]);
  assert.equal(session.entries[0].reply, 'Prior reply.');
});
