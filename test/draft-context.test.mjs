import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approvalMilestone, assessmentInputs, draftContext } from '../media/composer/draft-context.mjs';

const step = 'Verify retries';
const phrase = '  Please proceed to the next milestone!  ';

test('only the first pending milestone of an active approval is eligible', () => {
  const workflow = { stage: 'approval', plan: { pending: [step, 'Update docs'] } };
  assert.equal(approvalMilestone({ active: true, workflow }), step);
  assert.equal(approvalMilestone({ active: false, workflow }), '');
  assert.equal(approvalMilestone({ active: true, workflow: { ...workflow, stage: 'paused' } }), '');
  assert.equal(approvalMilestone({ active: true, workflow: { stage: 'approval' } }), '');
});

test('scope explicit next-step phrases while preserving the original submission text', () => {
  const context = draftContext(phrase, step);
  assert.equal(context.milestone, step);
  assert.equal(context.assessmentDraft, step);
  assert.equal(context.submission.draft, phrase + '\n\nCurrent milestone · ' + step);
  for (const draft of ['Explain the next step', 'Next step and update docs', step, '']) {
    const plain = draftContext(draft, step);
    assert.equal(plain.milestone, '');
    assert.equal(plain.assessmentDraft, draft);
    assert.equal(plain.submission.draft, draft);
  }
});

test('assessment uses the active history, Guide permissions and correction hint independently of Send', () => {
  const model = { id: 'model' };
  const chat = { access: { web: true }, entries: [
    { status: 'completed', reply: 'Guide' }, { status: 'failed', reply: 'Partial' },
  ] };
  const codex = { entries: [{ status: 'completed', reply: 'Work' }] };
  const context = draftContext(phrase, step);
  const guide = assessmentInputs(context, { mode: 'chat', model }, chat, codex, true);
  assert.deepEqual(guide, { mode: 'chat', model, draft: step, access: chat.access,
    history: [{ assistant: 'Guide' }], correction: true });
  const work = assessmentInputs(context, { mode: 'codex', model }, chat, codex, false);
  assert.deepEqual(work.history, [{ assistant: 'Work' }]);
  assert.equal(work.access, undefined);
  const attached = draftContext(phrase, step, { id: 'reviewed' });
  const check = assessmentInputs(attached, { mode: 'chat', model }, chat, codex, false);
  assert.deepEqual(check.history, []);
  assert.equal(check.draft, phrase);
  assert.deepEqual(attached.submission, { draft: phrase, attachmentId: 'reviewed' });
});
