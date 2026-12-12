import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessDraft } from '../media/assessment.mjs';
import { Composer } from '../media/composer.mjs';

const model = { efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' };
const rename = 'Rename the Retry button to Try again in the failed-job dialog.';
const diagnose = 'Find out why queue jobs sometimes run twice after a worker restarts.';
const recommendHigh = assessDraft({ draft: diagnose, mode: 'codex', model });

test('recognises the sample requests and respects available efforts', () => {
  assert.equal(assessDraft({ draft: rename, mode: 'codex', model }).effort, 'low');
  assert.equal(recommendHigh.effort, 'high');
  assert.match(assessDraft({ draft: 'Improve the queue worker.', mode: 'codex', model }).question, /reliability/);
  assert.equal(assessDraft({
    draft: 'Compare two ways to explain this concept to a beginner.',
    mode: 'chat',
    model,
  }).effort, 'medium');
  assert.equal(assessDraft({ draft: rename, mode: 'chat', model }), null);
  assert.equal(assessDraft({ draft: 'Find out', mode: 'codex', model }), null);
  assert.equal(assessDraft({
    draft: diagnose,
    mode: 'codex',
    model: { efforts: ['low'], defaultEffort: 'low' },
  }), null);
});

test('Chat assesses starter drafts, focused questions and decisions using Chat effort options', () => {
  const draft = 'Help me draft a short project update that covers progress, blockers and next steps.';
  const decision = 'Compare these plans and recommend one given the deadline and budget.';
  assert.equal(assessDraft({ draft, mode: 'chat', model }).effort, 'low');
  assert.equal(assessDraft({ draft, mode: 'codex', model }), null);
  assert.equal(assessDraft({ draft: 'Define caching.', mode: 'chat', model }).effort, 'low');
  assert.match(assessDraft({ draft: 'Help me write an email.', mode: 'chat', model }).question, /who will read it/);
  assert.equal(assessDraft({ draft: decision, mode: 'chat', model }).effort, 'high');
  assert.equal(assessDraft({
    draft: decision,
    mode: 'chat',
    model: { efforts: ['low', 'medium'] },
  }), null);
  assert.equal(assessDraft({ draft: 'Could you help me', mode: 'chat', model }), null);
});

function delayedAssessment(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = [];
  const composer = new Composer({
    mode: 'codex',
    model,
    assess: (context, signal) => new Promise(resolve => pending.push({ resolve, signal })),
    onChange() {},
    delay: 450,
  });
  return { composer, pending };
}

test('ignores pending results after draft, model and mode changes', async t => {
  const { composer, pending } = delayedAssessment(t);
  composer.edit(diagnose);
  t.mock.timers.tick(449);
  assert.equal(pending.length, 0);
  t.mock.timers.tick(1);
  const previous = pending.shift();
  composer.edit(rename);
  assert.equal(previous.signal.aborted, true);
  previous.resolve(recommendHigh);
  await Promise.resolve();
  assert.equal(composer.advice, null);

  t.mock.timers.tick(450);
  const nextModel = { efforts: ['medium', 'high'], defaultEffort: 'medium' };
  composer.select('low');
  composer.setContext('codex', nextModel);
  pending.shift().resolve(recommendHigh);
  await Promise.resolve();
  assert.equal(composer.advice, null);
  assert.equal(composer.effort, 'medium');

  t.mock.timers.tick(450);
  composer.setContext('chat', nextModel);
  pending.shift().resolve(recommendHigh);
  await Promise.resolve();
  assert.equal(composer.advice, null);
  assert.equal(composer.apply(recommendHigh), false);
  composer.edit('');
});

test('submits the selected effort while advice is pending and applies only current advice', async t => {
  const { composer, pending } = delayedAssessment(t);
  composer.edit(diagnose);
  composer.select('low');
  t.mock.timers.tick(450);
  const first = composer.prepareSubmission();
  composer.acceptSubmission(first);
  assert.deepEqual(first.turn, { mode: 'codex', draft: diagnose, effort: 'low' });
  pending.shift().resolve(recommendHigh);
  await Promise.resolve();
  assert.equal(composer.draft, '');
  assert.equal(composer.advice, null);

  composer.edit(diagnose);
  t.mock.timers.tick(450);
  pending.shift().resolve(recommendHigh);
  await Promise.resolve();
  assert.equal(composer.effort, 'low');
  assert.equal(composer.apply(composer.advice), true);
  assert.equal(composer.effort, 'high');
  const second = composer.prepareSubmission();
  composer.acceptSubmission(second);
  assert.equal(second.turn.effort, 'high');
  assert.equal(composer.effort, 'low');
});

test('on-demand assessment waits for a check and cancels on edits or trigger changes', async t => {
  const { composer, pending } = delayedAssessment(t);
  composer.edit(diagnose);
  composer.configureAssessment('manual');
  t.mock.timers.tick(1000);
  assert.equal(pending.length, 0);
  const check = composer.checkDraft();
  assert.equal(composer.assessmentState, 'checking');
  await composer.checkDraft();
  assert.equal(pending.length, 1);

  const first = pending.shift();
  composer.edit(rename);
  assert.equal(first.signal.aborted, true);
  first.resolve(recommendHigh);
  await check;
  assert.equal(composer.advice, null);
  assert.equal(composer.assessmentState, 'idle');
  t.mock.timers.tick(1000);
  assert.equal(pending.length, 0);

  const secondCheck = composer.checkDraft();
  const second = pending.shift();
  const revision = composer.revision;
  composer.configureAssessment('automatic');
  assert.equal(composer.revision, revision);
  assert.equal(second.signal.aborted, true);
  second.resolve(null);
  await secondCheck;
  t.mock.timers.tick(450);
  pending.shift().resolve(assessDraft({ draft: rename, mode: 'codex', model }));
  await Promise.resolve();
  assert.equal(composer.advice.effort, 'low');
  assert.equal(composer.effort, 'medium');
});

test('a late acceptance preserves a suggestion applied to the next draft', async () => {
  const composer = new Composer({ mode: 'codex', model, assess: assessDraft, onChange() {}, trigger: 'manual' });
  composer.edit(rename);
  const first = composer.prepareSubmission();
  composer.edit(diagnose);
  await composer.checkDraft();
  composer.apply(composer.advice);
  composer.acceptSubmission(first);
  assert.equal(composer.draft, diagnose);
  assert.equal(composer.effort, 'high');
  assert.equal(composer.preferredEffort, 'medium');
});

test('local checks use a single attached task for a short follow-up without sending the brief', async () => {
  const { AssessmentController } = await import('../media/assessment-controller.mjs');
  const sent = [];
  const checks = new AssessmentController(message => sent.push(message));
  const assess = (draft, text, format = 'brief') => checks.assess({ draft, mode: 'codex', model },
    new AbortController().signal, 'manual', false, { format, text, source: 'chat' });
  assert.equal(assess('Go ahead', rename).effort, 'low');
  assert.equal(checks.result.contextSource, 'chat');
  assert.equal(assess('Implement it.', diagnose).effort, 'high');
  assert.equal(assess('Go ahead', rename + '\n' + diagnose), null);
  assert.equal(assess('Go ahead', rename, 'original'), null);
  assert.equal(assess(diagnose, rename).effort, 'high');
  assert.ok(sent.every(m => m.type === 'assessmentLocal' && !m.text && !m.draft));
});
