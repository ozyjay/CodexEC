const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { planStateDirectory, openStorage, prepareState } = require('../src/cli/storage.cjs');
const { main } = require('../src/cli/cona.cjs');

const cli = join(__dirname, '..', 'src', 'cli', 'cona.cjs');
const plan = '# Example\n\n## Goal\n\nCheck the CLI.\n\n## Milestones\n\n- [ ] M1 - Check the fixture\n\n' +
  '## Decisions and dependencies\n\n## Next action\n\nM1 - Check the fixture\n\n## Activity\n\n';
const workTime = '2026-01-01T00:00:01.000Z';
const guideTime = '2026-01-01T00:00:03.000Z';
const complete = plan.replace('[ ]', '[x]').replace('## Next action\n\nM1 - Check the fixture', '## Next action\n\nPlan complete') +
  '### Work · ' + workTime + '\n\n### Guide · complete · ' + guideTime + '\n';

function fixtures(t) {
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), 'cona-cli-test-')));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const state = join(workspace, 'state');
  const plans = join(workspace, 'docs', 'plans');
  mkdirSync(plans, { recursive: true });
  writeFileSync(join(plans, 'pending.md'), plan);
  writeFileSync(join(plans, 'complete.md'), complete);
  return { workspace, state, plans };
}

test('the CLI lists pending plans without mutating completed Markdown', t => {
  const { workspace, plans } = fixtures(t);
  const output = execFileSync(process.execPath, [cli, 'plans', '--workspace', workspace], { encoding: 'utf8' });
  assert.equal(output, 'pending.md\n');
  assert.ok(existsSync(join(plans, 'complete.md')));
});

test('a headless dispatch needs explicit continuation consent before any state is created', t => {
  const { workspace, state } = fixtures(t);
  const result = spawnSync(process.execPath, [cli, 'run', 'pending.md', '--workspace', workspace, '--state-dir', state, '--chatgpt'],
    { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /explicitly select --run-until-complete/);
  const adaptive = spawnSync(process.execPath, [cli, 'run', 'pending.md', '--workspace', workspace, '--state-dir', state,
    '--chatgpt', '--adapt-work-effort'], { encoding: 'utf8' });
  assert.equal(adaptive.status, 1);
  assert.match(adaptive.stderr, /--adapt-work-effort requires --run-until-complete/);
  assert.ok(!existsSync(state));
});

test('benchmark reads the selected plan’s retained usage and emits portable JSON', async t => {
  const { workspace, state } = fixtures(t);
  const directory = planStateDirectory(state, workspace, 'complete.md');
  prepareState(directory);
  const rows = [
    { kind: 'codex', task: 'task', workflow: 'workflow', end: Date.parse(workTime), model: 'work',
      step: 1, effort: 'low', recommendation: 'low', applied: true },
    { kind: 'chat', automatic: true, workflow: 'workflow', end: Date.parse(guideTime), model: 'guide' },
  ];
  await openStorage(directory).update('usage.local.v1', { rows });
  const output = execFileSync(process.execPath,
    [cli, 'benchmark', 'complete.md', '--workspace', workspace, '--state-dir', state], { encoding: 'utf8' });
  const report = JSON.parse(output);
  assert.equal(report.kind, 'conatus');
  assert.equal(report.milestones, 1);
  assert.deepEqual(report.turns.map(turn => turn.model), ['work', 'guide']);
  assert.equal(report.turns[0].step, 1);
  assert.equal(report.turns[0].effort, 'low');
  assert.equal(report.turns[0].recommendation, 'low');
  assert.equal(report.turns[0].applied, true);
});

test('the CLI repairs a local review once and dispatches the next verified checklist item', {
  timeout: 10000, skip: process.platform === 'win32' && 'Fixture uses a POSIX executable',
}, async t => {
  const { workspace, state, plans } = fixtures(t);
  const next = 'M2 - Document the fixture in README.md';
  const log = join(workspace, 'work-requests.jsonl');
  writeFileSync(join(plans, 'pending.md'), plan.replace('fixture\n\n## Decisions', 'fixture\n- [ ] ' + next + '\n\n## Decisions'));
  const executable = join(workspace, 'codex');
  writeFileSync(executable, `#!/usr/bin/env node
const fs = require('node:fs');
const readline = require('node:readline');
if (process.argv.includes('--version')) {
  console.log('codex-cli 0.178.0');
} else {
  let count = 0;
  readline.createInterface({input:process.stdin}).on('line', line => {
    const {id, method, params} = JSON.parse(line);
    if (id === undefined) return;
    const results = {
      initialize: {userAgent:'fixture'},
      'config/read': {config:{model:'fixture',model_provider:'conatus_ollama',
        model_providers:{conatus_ollama:{base_url:'http://127.0.0.1:11434/v1'}}}},
      'thread/start': {thread:{id:'thread'}, model:'fixture', modelProvider:'conatus_ollama'},
    };
    if (method === 'turn/start') {
      fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(params.input[0].text) + '\\n');
      results[method] = {turn:{id:'turn-' + ++count, status:'completed',
        items:[{id:'reply',type:'agentMessage',text:'Tests passed.'}]}};
    }
    console.log(JSON.stringify({id,result:results[method]}));
  });
}
`, { mode: 0o700 });
  let reviews = 0;
  t.mock.method(globalThis, 'fetch', async (target, request) => {
    if (String(target) === 'http://127.0.0.1:11434/api/show') {
      return Response.json({ capabilities: ['completion','tools'] });
    }
    assert.equal(target, 'http://127.0.0.1:11434/api/chat');
    const body = JSON.parse(request.body);
    assert.match(body.messages[0].content,/reviewing completed Work/);
    assert.doesNotMatch(body.messages[0].content,/Plan title:|Response length:/);
    reviews++;
    if (reviews === 3) {
      assert.deepEqual(body.tools,[]);
      assert.deepEqual(body.format.required,['decision','review','milestoneMet','evidence','documentation']);
      assert.ok(body.messages.some(message=>message.role === 'tool' && message.tool_name === 'local_time'));
      assert.match(body.messages.at(-1).content,/documentation exceeds 600 characters/);
    } else assert.equal(body.format,undefined);
    const reply = { decision: reviews < 4 ? 'propose' : 'complete', review: 'Verified.',
      milestoneMet: true, evidence: 'Checks passed.', documentation: reviews === 2 ? 'x'.repeat(617) : 'No update required.' };
    const message = reviews === 1 ? {tool_calls:[{function:{name:'local_time',arguments:{}}}]} : {content:JSON.stringify(reply)};
    return new Response(JSON.stringify({ message, done: true, prompt_eval_count:10,
      prompt_eval_cached_count:0, eval_count:5 }) + '\n');
  });
  const status = await main(['run', 'pending.md', '--workspace', workspace, '--state-dir', state,
    '--ollama', 'fixture', '--codex-path', executable, '--run-until-complete', '--adapt-work-effort']);
  assert.equal(status, 0);
  assert.equal(reviews, 4);
  const work = readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.equal(work.length, 2);
  assert.match(work[0], /Current user request\n\nM1 - Check the fixture/);
  assert.ok(work[1].includes('Current user request\n\n' + next));
  const usage = openStorage(planStateDirectory(state, workspace, 'pending.md')).get('usage.local.v1');
  const decisions = usage.rows.filter(row => row.kind === 'codex');
  assert.deepEqual(decisions.map(row => [row.recommendation, row.applied]), [[undefined, false], ['low', false]]);
  assert.deepEqual(usage.rows.filter(row => row.kind === 'chat').map(row => [row.step,row.total]),[[1,45],[2,15]]);
  const archived = readFileSync(join(plans, 'completed', 'pending.md'), 'utf8');
  assert.equal(Array.from(archived.matchAll(/^- \[x\] M\d - /gm)).length, 2);
  assert.match(archived, /^### Guide · complete · /m);
});
