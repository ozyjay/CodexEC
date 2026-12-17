const assert = require('node:assert/strict');
const { test } = require('node:test');
const { recentAssessmentHistory } = require('../src/assessment/assessment-history.cjs');

test('assessment history takes the latest four completed exchanges in order and bounds each message', () => {
  /** @type {{status:string, draft:string, reply:string, activities?:string[]}[]} */
  const entries = Array.from({ length: 6 }, (_, index) => ({
    status: 'completed', draft: 'Prompt ' + index, reply: 'Reply ' + index, activities: ['tool output'],
  }));
  entries[5].reply = 'Agreed approach ' + 'x'.repeat(2000) + ' Final requirement';
  entries.push(
    { status: 'failed', draft: 'Failed', reply: 'Partial failure' },
    { status: 'interrupted', draft: 'Interrupted', reply: 'Old partial text' },
    { status: 'completed', draft: 'Empty.', reply: ' ' },
    { status: 'inProgress', draft: 'Still running', reply: 'Live text' },
  );

  const history = recentAssessmentHistory(entries);
  assert.deepEqual(history.map(turn => turn.user), ['Prompt 2', 'Prompt 3', 'Prompt 4', 'Prompt 5']);
  assert.deepEqual(Object.keys(history[0]), ['user', 'assistant']);
  assert.equal(history[3].assistant.length, 1000);
  assert.match(history[3].assistant, /^Agreed approach .*\n…\n.* Final requirement$/);
  assert.deepEqual(recentAssessmentHistory([]), []);
});
