const assert = require('node:assert/strict');
const {test} = require('node:test');
const {previousText} = require('../src/workflow/patch-content.cjs');

test('patch verification keeps untouched lines, line endings and exact hunk offsets', () => {
  const diff = '@@ -1,0 +2 @@\n+new\r\n@@ -4,2 +5 @@\n same\n-removed\n';
  assert.equal(previousText('first\nnew\r\noutside\nunchanged\nsame\nlast\n',diff),
    'first\noutside\nunchanged\nsame\nremoved\nlast\n');
  assert.equal(previousText('new\n','@@ -0,0 +1 @@\n+new\n'),'');
  assert.equal(previousText('','@@ -1 +0,0 @@\n-old\n'),'old\n');
});

test('patch verification rejects missing evidence, mismatched context, counts and output', () => {
  for (const diff of [
    '', 'not a patch\n', '@@ -1 +1 @@\n-old\n+different\n',
    '@@ -1,2 +1,2 @@\n-old\n+new\n wrong\n',
    '@@ -1,2 +1 @@\n-old\n+new\n', '@@ -2 +1 @@\n-old\n+new\n',
    '@@ -1 +1 @@\n-old\n+new\n@@ -1 +1 @@\n-other\n+new\n',
    '@@ -1 +1 @@\n-old\n\\ No newline at end of file\n+new\n',
  ]) assert.throws(() => previousText('new\nsame\n',diff),/patch/i);
});
