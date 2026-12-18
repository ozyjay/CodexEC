const {test} = require('node:test');
const assert = require('node:assert/strict');
const {WorkflowStore} = require('../src/workflow/workflow-store.cjs');

const key = 'guide.workflow';
const current = {id:'one',chat:'guide',codex:'work',link:'link',task:'task',review:'review',
  stage:'reviewing',goal:'Build a tracker',effort:'low',adaptive:true,count:1,counted:true,logged:'task'};
const project = {name:'tracker.md',hash:'original'};
const plan = {pending:['List entries'],completed:[{title:'Store entries',evidence:'Tests passed'}],notes:'Local only'};

function fixture() {
  const values = new Map();
  const documents = new Map();
  const warnings = [];
  const storage = {
    get:name => values.get(name),
    async update(name, value) {
      assert.equal(name,key);
      if (value === undefined) values.delete(name);
      else values.set(name,structuredClone(value));
    },
  };
  const plans = {read(name) {
    if (!documents.has(name)) throw Error('Unavailable');
    return documents.get(name);
  }};
  const open = () => new WorkflowStore(storage,plans,message => warnings.push(message));
  return {values,documents,warnings,storage,open};
}

test('workflow progress round-trips without retaining execution authority', async () => {
  const f = fixture();
  assert.deepEqual(f.open().load(),{state:undefined,otherPlans:[]});
  await f.open().save({...current,authorised:true,runUntilComplete:true,commitMilestones:true,
    git:{commit:assert.fail},controller:new AbortController(),recovery:{summaries:['private']}});
  assert.deepEqual(f.values.get(key),current);
  const {state,otherPlans} = f.open().load();
  assert.deepEqual(state,{...current,stage:'paused',reason:'Review settings to resume this session.'});
  assert.deepEqual(otherPlans,[]);
  assert.deepEqual(f.values.get(key),current);
  f.values.set(key,{...current,authorised:true,runUntilComplete:true,commitMilestones:true,git:{root:'old'}});
  assert.deepEqual(f.open().load().state,state);
  await f.open().save(undefined);
  assert.equal(f.values.has(key),false);
});

test('legacy inline plans and records containing only other plans remain detached and resumable', async () => {
  const f = fixture();
  const legacy = {...current,plan};
  f.values.set(key,legacy);
  const store = f.open();
  const {state} = store.load();
  assert.equal(state.stage,'paused');
  assert.deepEqual(state.plan,plan);
  state.plan.pending.push('Export entries');
  assert.deepEqual(legacy.plan.pending,['List entries']);
  await store.save(undefined,[state]);
  assert.deepEqual(f.values.get(key),{otherPlans:[state]});
  assert.deepEqual(f.open().load(),{state:undefined,otherPlans:[state]});
  await store.save({...current,stage:'complete'});
  assert.equal(f.open().load().state.stage,'complete');
  assert.deepEqual(f.warnings,[]);
});

test('current and secondary project plans persist references and reload fresh Markdown content', async () => {
  const f = fixture();
  const second = {name:'second.md',hash:'old'};
  const other = {...current,id:'two',chat:'other',codex:'other-work',project:second,plan};
  await f.open().save({...current,project,plan},[other]);
  const saved = f.values.get(key);
  for (const record of [saved,...saved.otherPlans]) {
    assert.ok(!('plan' in record));
    assert.ok(!('goal' in record));
  }
  assert.deepEqual(saved.project,project);
  assert.deepEqual(saved.otherPlans[0].project,second);
  f.documents.set(project.name,{project:{...project,hash:'new'},goal:'Updated',plan});
  f.documents.set(second.name,{project:{...second,archived:true},goal:'Done',plan:{...plan,pending:[]}});
  const {state,otherPlans} = f.open().load();
  assert.equal(state.stage,'paused');
  assert.equal(state.goal,'Updated');
  assert.equal(state.project.hash,'new');
  assert.equal(otherPlans[0].stage,'complete');
  assert.equal(otherPlans[0].project.archived,true);
  state.plan.completed[0].evidence = 'Changed';
  assert.equal(plan.completed[0].evidence,'Tests passed');
  assert.deepEqual(f.warnings,[]);
});

test('a missing project remains reconnectable without trusting stale inline progress', () => {
  const f = fixture();
  f.values.set(key,{...current,stage:'complete',project,plan,otherPlans:[{...current,id:'two',stage:'complete'}]});
  const {state,otherPlans} = f.open().load();
  assert.equal(state.unavailable,true);
  assert.equal(state.stage,'paused');
  assert.equal(state.plan,undefined);
  assert.deepEqual(state.project,project);
  assert.equal(state.task,current.task);
  assert.equal(otherPlans[0].stage,'complete');
  assert.match(f.warnings[0],/tracker\.md/);
});

test('restart between Markdown and workspace writes honours the newly archived checklist', async () => {
  const f = fixture();
  await f.open().save({...current,project,plan});
  const archived = {...project,hash:'final',archived:true};
  f.documents.set(project.name,{project:archived,goal:current.goal,plan:{...plan,pending:[]}});
  const before = structuredClone(f.values);
  for (let i = 0; i < 2; i++) {
    const {state} = f.open().load();
    assert.equal(state.stage,'complete');
    assert.deepEqual(state.project,archived);
    assert.deepEqual(f.values,before);
  }
});

test('interruption during queued saves exposes only completed writes in submission order', async () => {
  const f = fixture();
  const store = f.open();
  await store.save(current);
  const update = f.storage.update;
  const writes = [];
  const releases = [];
  f.storage.update = async (name,value) => {
    writes.push(value.count);
    await new Promise(resolve => releases.push(() => resolve(undefined)));
    await update(name,value);
  };
  const live = {...current,count:2,plan:structuredClone(plan)};
  const first = store.save(live);
  live.count++;
  live.plan.pending.push('Export');
  const second = store.save(live);
  live.plan.pending.length = 0;
  await Promise.resolve();
  assert.deepEqual(writes,[2]);
  assert.equal(f.open().load().state.count,1);
  releases.shift()();
  await first;
  await Promise.resolve();
  assert.deepEqual(writes,[2,3]);
  const interrupted = f.open().load().state;
  assert.equal(interrupted.count,2);
  assert.equal(interrupted.stage,'paused');
  assert.deepEqual(interrupted.plan.pending,['List entries']);
  releases.shift()();
  await second;
  assert.equal(f.open().load().state.count,3);
  assert.deepEqual(f.open().load().state.plan.pending,['List entries','Export']);
});

test('a rejected write warns, rejects its caller and leaves the queue usable', async () => {
  const f = fixture();
  const store = f.open();
  await store.save(current);
  const update = f.storage.update;
  f.storage.update = async () => { throw Error('Disk full'); };
  await assert.rejects(store.save({...current,count:2}),/Disk full/);
  assert.deepEqual(f.warnings,['Unable to save workflow progress.']);
  assert.deepEqual(f.values.get(key),current);
  assert.equal(f.open().load().state.stage,'paused');
  f.storage.update = update;
  await store.save({...current,count:3});
  assert.equal(f.open().load().state.count,3);
});
