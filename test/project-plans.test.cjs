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
  plans.recordWork(edited,{summary:'Observed · npm run check · exit 1'});
  const fresh = plans.read(doc.project.name);
  assert.match(fresh.activity,/Keep the public API/);
  assert.match(fresh.activity,/exit 1/);
  plans.save({goal:doc.goal,plan:doc.plan});
  assert.equal(plans.list().length,2);
  assert.throws(()=>parseDocument(fs.readFileSync(doc.file,'utf8').replace('[ ] Restore','[x] Restore')),/checklist/);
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
