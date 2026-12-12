import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { renderReply } from '../media/reply-markdown.mjs';

test('Chat and Codex render assistant Markdown as each reply streams', async t => {
  const html = await readFile(new URL('../media/index.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html);
  const { document } = window;
  Object.assign(globalThis, {
    window,
    document,
    Option: window.Option,
    acquireVsCodeApi: () => ({ getState: () => ({ mode: 'chat' }), setState() {}, postMessage() {} }),
  });
  t.after(() => {
    window.close();
    for (const key of ['window', 'document', 'Option', 'acquireVsCodeApi']) delete globalThis[key];
  });
  await import('../media/view.mjs');
  const receive = data => window.dispatchEvent(new window.MessageEvent('message', { data }));
  const entry = { draft: '**Keep this literal**', effort: 'low', status: 'inProgress' };
  const chatState = reply => receive({ type: 'chatState', entries: [{ ...entry, reply }], busy: true });

  chatState('## Example\n\n```js\nconst value =');
  const rendered = document.querySelector('.turn-reply');
  assert.equal(rendered.querySelector('h2').textContent, 'Example');
  assert.equal(rendered.querySelector('pre code').textContent.trim(), 'const value =');
  assert.equal(rendered.querySelector('pre').tabIndex, 0);
  assert.equal(document.querySelector('.turn-draft').textContent, entry.draft);
  assert.equal(document.querySelector('.turn-draft strong'), null);

  const finalReply = '## Example\n\n```js\nconst value = 42;\n```\n\n- **Done** with `value`.';
  chatState(finalReply);
  assert.equal(rendered.querySelector('code.language-js').textContent.trim(), 'const value = 42;');
  assert.equal(rendered.querySelector('ul li strong').textContent, 'Done');
  const previousCode = rendered.querySelector('pre');
  chatState(finalReply);
  assert.equal(rendered.querySelector('pre'), previousCode);

  document.querySelector('input[name="mode"][value="codex"]').click();
  receive({ type: 'codexState', entries: [{ ...entry, reply: '| Option | Count |\n| --- | ---: |\n| A | 4 |' }] });
  const table = document.querySelector('.turn-reply .reply-table');
  assert.equal(table.tabIndex, 0);
  assert.equal(table.querySelector('thead th').textContent, 'Option');
  assert.equal(table.querySelector('tbody .reply-align-right').textContent, '4');
  assert.equal(table.querySelector('th[style], td[style]'), null);
});

test('Markdown renders web links and text without activating embedded HTML, images or command links', t => {
  const { window } = new JSDOM('<div id="reply"></div>');
  t.after(() => window.close());
  const reply = window.document.getElementById('reply');
  renderReply(reply, [
    '> A quotation with *emphasis*.',
    '',
    '[Documentation](https://example.test/docs) and https://example.test/more',
    '',
    '<script>alert(1)</script>',
    '<img src="https://example.test/html.png" onerror="alert(1)">',
    '',
    '![Diagram description](https://example.test/image.png)',
    '',
    '[Command](command:workbench.action.reloadWindow) [Script](javascript&#x3a;alert%281%29)',
    '[File](file:///tmp/example) [Relative](../example)',
  ].join('\n'));
  assert.equal(reply.querySelector('blockquote em').textContent, 'emphasis');
  assert.deepEqual([...reply.querySelectorAll('a')].map(link => link.href), [
    'https://example.test/docs', 'https://example.test/more',
    'https://example.test/html.png',
  ]);
  assert.equal(reply.querySelector('script, img, [onerror]'), null);
  assert.match(reply.textContent, /<script>alert\(1\)<\/script>/);
  assert.match(reply.textContent, /Diagram description/);
});

test('browser status directives render as text and absolute workspace links remain actionable', t => {
  const { window } = new JSDOM('<div id="reply"></div>');
  t.after(() => window.close());
  const reply = window.document.getElementById('reply');
  renderReply(reply, [
    '::browser-complete{title="Encountered unavailable browser host"}',
    '',
    '[README.md](/Users/example/project/README.md)',
    '',
    '`::browser-complete{title="Example"}`',
    '',
    '~~~text',
    '::browser-complete{title="Code example"}',
    '~~~',
  ].join('\n'));
  assert.equal(reply.querySelector('.browser-status').textContent, 'Encountered unavailable browser host');
  assert.equal(reply.querySelector('a').textContent, 'README.md');
  assert.equal(reply.querySelector('a').dataset.workspaceFile, '/Users/example/project/README.md');
  assert.equal(reply.querySelector('a').getAttribute('href'), '#');
  assert.match(reply.querySelector('code').textContent, /^::browser-complete/);
  assert.match(reply.querySelector('pre code').textContent, /^::browser-complete/);
});
