const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {ProjectPlans,parseDocument} = require('../src/workflow/project-plans.cjs');
const {summary} = require('../src/usage/task-result.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'conatus-doc-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  const plans = new ProjectPlans(()=>root);
  const state = {goal:'Store the list',plan:{pending:['Save','Restore'],completed:[],notes:'Keep the format'}};
  plans.save(state);
  const doc = plans.read(plans.list()[0]);
  return {plans,doc,root};
}

test('living plans preserve manual notes and append evidence without replacing other plans',t => {
  const {doc,plans} = fixture(t);
  fs.appendFileSync(doc.file,'\nTeam decision · Keep the public API.\n');
  assert.throws(()=>plans.save(doc,'overwrite'),/changed/);
  const edited = plans.read(doc.project.name);
  plans.recordWork(edited,{id:'task',summary:'Observed · npm run check · exit 1'});
  const fresh = plans.read(doc.project.name);
  assert.match(fresh.activity,/Keep the public API/);
  assert.match(fresh.activity,/exit 1/);
  plans.save({goal:doc.goal,plan:doc.plan});
  assert.equal(plans.list().length,2);
  assert.throws(()=>parseDocument(fs.readFileSync(doc.file,'utf8').replace('[ ] Restore','[x] Restore')),/checklist/);
});

test('Work activity distinguishes tasks with identical summaries', t => {
  const {doc,plans} = fixture(t);
  for (const id of ['one','two','one']) plans.recordWork(doc,{id,summary:'Tests passed'});
  assert.equal(plans.read(doc.project.name).activity.match(/^> Tests passed$/gm)?.length,2);
});

test('the plans list follows saved checkboxes even when Next action is stale', t => {
  const {doc,plans,root} = fixture(t);
  fs.copyFileSync(doc.file,path.join(root,'docs','plans','other.md'));
  const partial = fs.readFileSync(doc.file,'utf8').replace('[ ] Save','[x] Save');
  fs.writeFileSync(doc.file,partial);
  assert.equal(plans.list().length,2);
  fs.writeFileSync(doc.file,partial.replace('[ ] Restore','[X] Restore'));
  fs.writeFileSync(path.join(root,'docs','plans','notes.md'),'Unrelated notes');
  const reopened = new ProjectPlans(()=>root);
  assert.deepEqual(reopened.list(),['other.md']);
  assert.equal(fs.existsSync(doc.file),false);
  const archived = reopened.read(doc.project.name);
  assert.equal(archived.file,path.join(root,'docs','plans','completed',doc.project.name));
  assert.equal(archived.plan.completed.length,2);
  assert.deepEqual(reopened.list(),['other.md']);
});

test('listing and archiving work when notes exceed the task editor limit', t => {
  const {doc,plans} = fixture(t);
  const text = fs.readFileSync(doc.file,'utf8').replace('Keep the format','a'.repeat(2001));
  fs.writeFileSync(doc.file,text);
  assert.deepEqual(plans.list(),[doc.project.name]);
  assert.throws(()=>plans.read(doc.project.name),/checklist/);
  fs.writeFileSync(doc.file,text.replaceAll('[ ]','[x]'));
  assert.deepEqual(plans.list(),[]);
  assert.equal(fs.existsSync(doc.file),false);
});

test('archiving never overwrites a file or follows a completed directory symlink', t => {
  const {doc,plans,root} = fixture(t);
  const complete = fs.readFileSync(doc.file,'utf8').replaceAll('[ ]','[x]');
  fs.writeFileSync(doc.file,complete);
  const dir = path.join(root,'docs','plans','completed');
  fs.symlinkSync(root,dir,'dir');
  assert.deepEqual(plans.list(),[]);
  assert.equal(fs.existsSync(path.join(root,doc.project.name)),false);
  fs.unlinkSync(dir);
  fs.mkdirSync(dir);
  const target = path.join(dir,doc.project.name);
  fs.writeFileSync(target,'Existing plan');
  assert.deepEqual(plans.list(),[]);
  assert.equal(fs.readFileSync(target,'utf8'),'Existing plan');
  assert.equal(fs.readFileSync(doc.file,'utf8'),complete);
});

test('plan store rejects untrusted roots, dirty buffers, traversal and symlinks', t => {
  const {doc,plans,root} = fixture(t);
  assert.throws(()=>new ProjectPlans(()=>false).save(doc),/trusted/);
  assert.throws(()=>new ProjectPlans(()=>root,()=>true).save(doc),/changed/);
  assert.throws(()=>plans.read('../escape.md'));
  const link = path.join(root,'docs','plans','link.md');
  fs.symlinkSync(doc.file,link);
  assert.throws(()=>plans.read('link.md'));
  fs.renameSync(path.join(root,'docs'),path.join(root,'original'));
  fs.symlinkSync(path.join(root,'original'),path.join(root,'docs'),'dir');
  assert.throws(()=>plans.save(doc),/symbolic links/);
});

test('verification distinguishes observed checks, unrelated failures and reported test results', () => {
  const command = (text,exitCode) => ({kind:'command',lines:[text],exitCode,status:exitCode ? 'failed' : 'completed'});
  const result = summary({status:'completed',activities:[
    command('/bin/bash -lc "npm run check"',0),command('npm run typecheck',1),
    command('rg private README.md',1),command('npm test | tail -1',0),command('echo secret',0)],
    reply:'**Verification:** All 185 tests passed, type checking passed and `git diff --check` passed. Live development-host verification was not performed.'});
  assert.match(result,/Observed · npm run check · exit 0/);
  assert.match(result,/Observed · npm run typecheck · exit 1/);
  assert.match(result,/Codex reported · 185 tests passed/);
  assert.doesNotMatch(result,/private|secret|npm test|No recognised/);
});

test('plan titles produce stable filenames and avoid active and archived names', t => {
  const {plans,doc,root} = fixture(t);
  assert.equal(doc.project.name,'store-the-list.md');
  const archive = path.join(root,'docs','plans','completed');
  fs.mkdirSync(archive);
  fs.copyFileSync(doc.file,path.join(archive,'store-the-list-2.md'));
  const state = {goal:'Please turn the review into a plan',planTitle:'Store the list',plan:doc.plan};
  plans.save(state);
  const saved = plans.read('store-the-list-3.md');
  assert.equal(saved.heading,'# Store the list');
  assert.equal(saved.goal,state.goal);
  saved.goal = 'Change the goal';
  plans.save(saved);
  assert.equal(plans.read('store-the-list-3.md').heading,'# Store the list');
  assert.equal(plans.read('store-the-list-2.md').goal,doc.goal);
  assert.equal(plans.read('store-the-list.md').goal,doc.goal);
});
