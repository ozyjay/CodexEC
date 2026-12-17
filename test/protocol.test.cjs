const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {AppServer} = require('../src/codex/app-server.cjs');
const {CodexClient,validEvent} = require('../src/codex/codex-client.cjs');
const {RuntimeResolver} = require('../src/runtime/runtime.cjs');
const {RequestCoordinator,promptRequest} = require('../src/codex/requests.cjs');

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(tmpdir(),'conatus-protocol-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const file = path.join(dir,'codex');
  await fs.writeFile(file,`#!/usr/bin/env node
if (process.argv.includes('--version')) { console.log('codex-cli 0.137.0'); process.exit(0); }
const send = message => console.log(JSON.stringify(message));
require('node:readline').createInterface({input:process.stdin}).on('line', line => {
  const {method,id,error} = JSON.parse(line);
  if (method === 'initialize') send({id,result:{userAgent:'fixture'}});
  if (method === 'account/read') send({id,result:{account:null,requiresOpenaiAuth:true}});
  if (method === 'bad') console.log('invalid');
  if (method === 'quit') process.exit(1);
  if (method === 'unknown') send({method:'future/request',params:{},id:'test'});
  if (id === 'test') send({method:'received',params:error});
});`,{mode:0o755});
  return {file,dir};
}

test('resolver respects explicit override and skips incompatible discovered runtimes', async t => {
  const {file,dir} = await fixture(t);
  const resolver = new RuntimeResolver(dir);
  assert.deepEqual(resolver.candidates(file,'official'),[['Override',file]]);
  await assert.rejects(resolver.resolve(dir,'relative','',()=>{}),/absolute/);
  await assert.rejects(resolver.resolve(dir,file,'',()=>{throw Error('bad handshake');}),/codexPath/);
  resolver.candidates = () => [['Official extension',file],['Standalone',file]];
  let probes = 0;
  await resolver.resolve(dir,'','',()=>{ if (!probes++) throw Error('incompatible'); });
  assert.equal(resolver.selected?.source,'Standalone');
  assert.match(resolver.failures?.[0] ?? '',/incompatible/);
});

for (const method of ['bad','quit']) test('stdio closes pending requests once on ' + method, async t => {
  const {file,dir} = await fixture(t);
  let closes=0;
  /** @type {{code:number} | undefined} */
  let error;
  const server = new AppServer(file,dir,{
    onRequest:()=>undefined, onNotification:(method,p)=>{error=p;}, onClose:()=>closes++,
  });
  t.after(()=>server.close());
  await server.initialise('test');
  assert.equal((await new CodexClient(server).account()).requiresOpenaiAuth,true);
  const pending = server.request('unknown',{});
  for(let n=0;!error && n<100;n++) await new Promise(r=>setTimeout(r,5));
  assert.ok(error);
  assert.equal(error.code,-32601);
  await Promise.all([assert.rejects(pending),assert.rejects(server.request(method,{}))]);
  assert.equal(server.pending.size,0);
  assert.equal(closes,1);
});

test('typed client also validates responses and notifications at runtime', async () => {
  const client = new CodexClient({async request(){return {turn:{status:'completed'}};}});
  await assert.rejects(client.turn('thread','model','draft','low'),/Invalid/);
  assert.equal(validEvent('item/started',{item:{id:'1',type:'fileChange',changes:[null]}}),false);
  // @ts-expect-error Exercise an unknown method from a newer server.
  assert.equal(validEvent('future/notification',{}),false);
});

test('request coordinator serialises, ignores duplicates and cancels late decisions', async () => {
  const requests = new RequestCoordinator();
  const method = 'item/commandExecution/requestApproval';
  let calls=0;
  /** @type {((response:object)=>void) | undefined} */
  let release;
  const prompt = () => {calls++; return new Promise(resolve=>{release=resolve;});};
  const run = id => requests.handle(id,method,()=>true,prompt);
  const first=run(1), second=run(2);
  assert.deepEqual(await run(1),{decision:'cancel'});
  assert.equal(calls,1);
  requests.clear();
  assert.ok(release);
  release({decision:'accept'});
  assert.deepEqual(await first,{decision:'cancel'});
  assert.deepEqual(await second,{decision:'cancel'});
  assert.equal(calls,1);
});

test('MCP form answers preserve primitive types and require submit', async () => {
  const vscode = {
    CancellationTokenSource:class {dispose(){}},
    window:{
      showQuickPick:async opts=>opts.at(-1),
      showInputBox:async ()=>'3',
    },
  };
  const result = await promptRequest(vscode,'mcpServer/elicitation/request',{
    mode:'form',message:'Confirm',serverName:'fixture',requestedSchema:{
      properties:{count:{type:'integer'},enabled:{type:'boolean'}},required:['count','enabled']},
  },null,new AbortController().signal);
  assert.ok(result);
  assert.equal(result.action,'accept');
  assert.deepEqual({...result.content},{count:3,enabled:true});
});

test('stopping an active turn dismisses its prompt and rejects a late approval', async () => {
  const {CodexSession} = require('../src/codex/codex-session.cjs');
  /** @type {((response:object)=>void) | undefined} */
  let finish;
  /** @type {AbortSignal | undefined} */
  let signal;
  const session = new CodexSession({
    onChange(){}, canUseWorkspace:()=>true,
    approve(method,params,item,s) {
      signal = s;
      return new Promise(resolve=>{finish=resolve;});
    },
  });
  session.threadId='t';
  session.server={request:async method=>{assert.equal(method,'turn/interrupt');return {};}};
  const entry = {id:require('node:crypto').randomUUID(), draft:'test', effort:'low', reply:'', status:'inProgress',
    activities:[], error:'', taskId:undefined, attachment:undefined, ollama:undefined};
  session.active = {turnId:'turn', entry, approvalItems:new Map(), task:undefined, options:{}, model:session.model,
    parts:new Map(), started:Date.now(), taskStatus:''};
  const method = 'item/commandExecution/requestApproval';
  const params = {threadId:'t',turnId:'turn',itemId:'item',command:'echo test'};
  const decision = session.serverRequest(method,params,1);
  await new Promise(resolve=>setImmediate(resolve));
  await session.stop();
  assert.ok(signal);
  assert.ok(signal.aborted);
  assert.ok(finish);
  finish({decision:'accept'});
  assert.deepEqual(await decision,{decision:'cancel'});
  assert.deepEqual(await session.serverRequest(method,params,2),{decision:'cancel'});
});

test('denied permissions grant nothing and tool questions honour selected answers', async () => {
  const vscode = {
    CancellationTokenSource:class {dispose(){}},
    window:{showQuickPick:async opts=>opts[0],showInputBox:async opts=>opts.value},
  };
  const signal = new AbortController().signal;
  const coordinator = new RequestCoordinator();
  const method = 'item/permissions/requestApproval';
  const result = await coordinator.handle(1,method,()=>true,()=>
    promptRequest(vscode,method,{permissions:{network:{enabled:true}}},null,signal));
  assert.deepEqual(result,{permissions:{},scope:'turn'});
  const answer = await promptRequest(vscode,'item/tool/requestUserInput',{
    questions:[{id:'q',header:'Choose',question:'Which?',options:[{label:'First'}]}],
  },null,signal);
  assert.ok(answer);
  assert.deepEqual(answer.answers.q.answers,['First']);
});

test('automatic discovery checks standalone installations before the official extension', () => {
  const resolver = new RuntimeResolver('/extension');
  if (['darwin','linux','win32'].includes(process.platform) && ['arm64','x64'].includes(process.arch)) {
    const candidates = resolver.candidates('', '/official');
    assert.equal(candidates[0][0], 'Standalone');
    assert.equal(candidates.at(-1)?.[0], 'Official extension');
  }
  if (process.platform === 'darwin' && process.arch === 'arm64') {
    assert.ok(resolver.candidates('', '').every(([source]) => source === 'Standalone'));
  }
});

test('malformed pages, events and history cannot enter the session', async () => {
  const client = value => new CodexClient({request:async () => value});
  await assert.rejects(client({data:[{model:'m',supportedReasoningEfforts:[null]}]}).models(null,false),/Invalid/);
  await assert.rejects(client({data:[{name:'server',tools:null}]}).tools(null),/Invalid/);
  await assert.rejects(client({thread:{id:'t',turns:[{status:'completed',id:'u'}]}}).read('t'),/Invalid/);
  const ids = {threadId:'t',turnId:'u'};
  assert.equal(validEvent('item/completed',{...ids,item:{id:'x',type:'fileChange',changes:[null]}}),false);
  assert.equal(validEvent('item/agentMessage/delta',{itemId:'x',delta:'a'}),false);
  assert.equal(validEvent('thread/tokenUsage/updated',{...ids,tokenUsage:{total:{inputTokens:-1}}}),false);
  assert.equal(validEvent('serverRequest/resolved',{threadId:'t',requestId:0}),true);
});
