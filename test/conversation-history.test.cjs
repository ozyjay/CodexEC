const assert = require('node:assert/strict');
const { test } = require('node:test');
const { historyItems, matchesProvider } = require('../src/conversations/conversation-history.cjs');

test('history keeps store order and marks only the current conversation', () => {
  const records = [
    { id: 'z', entries: [{ draft: '  First\n\t question  ' }, { draft: 'Follow-up' }] },
    { id: 'local', entries: [{ draft: 'Local question', ollama: 'small' }] },
    { id: 'a', entries: [{ draft: 'Older question' }] },
  ];
  assert.deepEqual(historyItems(records, 'a', false), [
    { id: 'z', label: 'First question', description: undefined },
    { id: 'a', label: 'Older question', description: 'Current conversation' },
  ]);
});

test('history normalises whitespace before truncating the label to 80 characters', () => {
  const draft = '  A   \n' + 'b'.repeat(90);
  const record = { id: 'long', entries: [{ draft }] };
  assert.deepEqual(historyItems([record], undefined, false), [
    { id: 'long', label: 'A ' + 'b'.repeat(78), description: undefined },
  ]);
  assert.equal(record.entries[0].draft, draft);
});

test('provider checks use the first turn and allow different Ollama models', () => {
  const cloud = { id: 'cloud', entries: [{ draft: 'First' }, { draft: 'Later', ollama: 'small' }] };
  const local = { id: 'local', entries: [{ draft: 'Local', ollama: 'small' }] };
  const other = { id: 'other', entries: [{ draft: 'Other', ollama: 'large' }] };
  const records = [cloud, local, other];
  assert.deepEqual(historyItems(records, undefined, true).map(item => item.id), ['local', 'other']);
  assert.equal(matchesProvider(local, false), false);
  assert.equal(matchesProvider(cloud, true), false);
  assert.deepEqual(historyItems([local], undefined, false), []);
});
