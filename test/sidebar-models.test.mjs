import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

test('the sidebar independently switches Chat replies and Effort Check models', async t => {
  const html = await readFile(new URL('../media/index.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html);
  const messages = [];
  Object.assign(globalThis, {
    window,
    document: window.document,
    Option: window.Option,
    acquireVsCodeApi: () => ({
      getState: () => ({ mode: 'chat' }),
      setState() {},
      postMessage: message => messages.push(message),
    }),
  });
  t.after(() => {
    window.close();
    for (const key of ['window', 'document', 'Option', 'acquireVsCodeApi']) delete globalThis[key];
  });
  await import('../media/view.mjs');

  const astra = { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' };
  const sol = { ...astra, id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' };
  const mini = { id: 'gpt-5.4-mini', name: 'GPT-5.4 mini', efforts: ['low'], defaultEffort: 'low' };
  const state = {
    type: 'assessmentState', enabled: true, modelOptions: [astra, sol, mini],
    automaticModel: mini.name, modelPreference: astra.id, modelId: astra.id, model: astra.name, chatModel: astra,
  };
  const receive = data => window.dispatchEvent(new window.MessageEvent('message', { data }));
  const element = id => document.getElementById(id);
  const change = (node, value) => {
    node.value = value;
    node.dispatchEvent(new window.Event('change'));
  };
  receive({ ...state });
  const checker = element('assessment-model');
  const replyModel = element('chat-model');
  assert.match(checker.labels[0].textContent, /Effort Check model/);
  assert.match(replyModel.labels[0].textContent, /Chat reply model/);
  assert.equal(replyModel.value, astra.id);
  assert.equal(checker.value, astra.id);
  assert.equal(element('assessment-source').textContent, 'Effort Check · GPT-6.3 Astra');
  assert.equal(element('effort').hidden, true);
  change(element('effort-selection'), 'manual');
  assert.equal(element('effort').hidden, false);
  change(element('effort-selection'), 'recommendations');
  assert.equal(element('effort').hidden, true);
  element('conversation-history').click();
  assert.deepEqual(messages.at(-1), { type: 'conversationHistory', mode: 'chat' });
  const draft = element('draft');
  draft.value = 'Suggest a way to compare the options.';
  draft.dispatchEvent(new window.Event('input'));
  const chip = element('effort-check');
  chip.click();
  const previous = messages.at(-1);
  assert.equal(previous.type, 'assessmentRequest');
  assert.equal(chip.textContent, 'Checking…');

  change(checker, sol.id);
  assert.ok(messages.some(message => message.type === 'assessmentCancel' && message.requestId === previous.requestId));
  assert.deepEqual(messages.at(-1), { type: 'assessmentModel', id: sol.id });
  const switched = { ...state, modelPreference: sol.id, modelId: sol.id, model: sol.name };
  receive({ ...switched });
  assert.equal(checker.value, sol.id);
  assert.equal(replyModel.value, astra.id);
  assert.equal(element('assessment-source').textContent, 'Effort Check · GPT-6.2 Sol');
  const advice = { effort: 'low', purpose: 'Compare options.', work: 'Identify the criteria.', reason: 'The scope is small.' };
  receive({ type: 'assessmentResult', requestId: previous.requestId,
    result: { advice, requestedModel: astra, responseModel: astra.id } });
  assert.equal(chip.textContent, 'Check draft');
  assert.equal(element('assessment-model-used').textContent, '');

  chip.click();
  const beforeCompletion = messages.at(-1).requestId;
  receive({ type: 'chatState', historyRevision: 0, busy: true, entries: [] });
  assert.equal(chip.textContent, 'Checking…');
  assert.equal(messages.at(-1).requestId, beforeCompletion);
  receive({ type: 'chatState', historyRevision: 1, busy: false, entries: [] });
  assert.deepEqual(messages.at(-1), { type: 'assessmentCancel', requestId: beforeCompletion });
  receive({ type: 'assessmentResult', requestId: beforeCompletion,
    result: { advice, requestedModel: sol, responseModel: sol.id, contextTurns: 0 } });
  assert.equal(chip.textContent, 'Check draft');
  chip.click();
  receive({ type: 'assessmentResult', requestId: messages.at(-1).requestId,
    result: { advice, requestedModel: sol, responseModel: sol.id, contextTurns: 1 } });
  await Promise.resolve();
  assert.equal(chip.textContent, 'Suggest Low');
  chip.click();
  assert.equal(element('effort-model-used').textContent, 'Checked by GPT-6.2 Sol · 1 recent turn');

  change(replyModel, mini.id);
  assert.deepEqual(messages.at(-1), { type: 'chatModel', id: mini.id });
  receive({ ...switched, chatModel: mini });
  assert.equal(replyModel.value, mini.id);
  assert.equal(checker.value, sol.id);
  assert.equal(element('effort-details').hidden, true);
  assert.deepEqual([...element('effort').options].map(option => option.value), ['low']);
  assert.equal(chip.textContent, 'Check draft');

  document.querySelector('input[name="mode"][value="codex"]').click();
  receive({ type: 'codexState', model: sol, entries: [], loading: false, error: '', busy: false });
  assert.equal(element('codex-notice').textContent, 'Codex task model · GPT-6.2 Sol');
  change(checker, astra.id);
  receive({ ...state, chatModel: mini });
  assert.equal(element('assessment-source').textContent, 'Effort Check · GPT-6.3 Astra');
  assert.equal(element('codex-notice').textContent, 'Codex task model · GPT-6.2 Sol');

  draft.value = 'Improv the worker.';
  draft.dispatchEvent(new window.Event('input'));
  chip.click();
  receive({ type: 'assessmentResult', requestId: messages.at(-1).requestId, result: {
    advice: { question: 'Which outcome should take priority?' },
    requestedModel: astra, responseModel: astra.id, contextTurns: 0,
  } });
  await Promise.resolve();
  assert.equal(chip.textContent, 'Clarify goal');
  chip.click();
  assert.equal(element('effort-clarify-next').textContent, 'Edit your draft, then select Check draft again.');
  draft.value = 'Improve the worker so it retries safely.';
  draft.dispatchEvent(new window.Event('input'));
  assert.equal(element('effort-details').hidden, true);
  assert.equal(chip.textContent, 'Check draft');
  assert.equal(element('effort').value, 'medium');

  t.mock.timers.enable({ apis: ['setTimeout'] });
  chip.click();
  const revised = messages.at(-1);
  assert.equal(revised.draft, draft.value);
  t.mock.timers.tick(50000);
  await Promise.resolve();
  assert.deepEqual(messages.at(-1), { type: 'assessmentCancel', requestId: revised.requestId, reason: 'timeout' });
  assert.equal(chip.textContent, 'Check again');
  assert.equal(element('effort-check-status').textContent, 'The check timed out. You can check again.');
  assert.equal(element('send').disabled, false);

  chip.click();
  receive({ type: 'assessmentResult', requestId: messages.at(-1).requestId, result: {
    advice, requestedModel: astra, responseModel: astra.id, contextTurns: 0,
  } });
  await Promise.resolve();
  assert.equal(chip.textContent, 'Suggest Low');
  assert.equal(element('effort').value, 'medium');

  const fallback = { ...mini, unavailableModel: sol.id };
  const failed = {
    draft: 'Build the first playable match.', effort: 'high', status: 'failed',
    error: 'This task model is unavailable for your Codex account.',
  };
  receive({ type: 'codexState', model: fallback, entries: [failed], loading: false, error: '', busy: false });
  assert.equal(element('codex-notice').textContent, 'Codex task model · GPT-5.4 mini (gpt-6.2-sol unavailable)');
  assert.deepEqual([...element('effort').options].map(option => option.value), ['low']);
  assert.equal(chip.textContent, 'Check draft');
  const restore = document.querySelector('.restore-draft');
  assert.equal(restore.hidden, false);
  assert.equal(restore.disabled, true);
  draft.value = '';
  draft.dispatchEvent(new window.Event('input'));
  assert.equal(restore.disabled, false);
  restore.click();
  assert.equal(draft.value, failed.draft);
  assert.equal(document.activeElement, draft);
  assert.ok(!messages.some(message => message.type === 'codexSend'));
  receive({ type: 'codexState', model: fallback, entries: [failed], busy: true,
    taskStatus: 'OpenAI servers are busy. Codex will retry automatically.' });
  assert.equal(element('codex-task-status').hidden, false);
  assert.match(element('codex-task-status').textContent, /retry automatically/);
  receive({ type: 'codexState', model: fallback, entries: [failed], busy: false });
  assert.equal(element('codex-task-status').hidden, true);
});
