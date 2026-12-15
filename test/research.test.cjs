const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {Research, researchReply} = require('../src/research.cjs');
const {ChatSession} = require('../src/chat-session.cjs');

const signal = new AbortController().signal;
const read = file => ({type:'function_call',namespace:'workspace',name:'read',call_id:'id', arguments:JSON.stringify({path:file,line:1})});
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(tmpdir(),'conatus-read-'));
  t.after(() => fs.rm(root,{recursive:true,force:true}));
  await fs.writeFile(path.join(root,'main.js'),'source text');
  return root;
}

test('research blocks escapes, private files, non-text files, writes and revoked permissions', async t => {
  const root = await fixture(t);
  await fs.symlink(tmpdir(),path.join(root,'escape'));
  for (const file of ['.env','credentials.json','private.pem','id_rsa']) await fs.writeFile(path.join(root,file),'sensitive');
  await fs.writeFile(path.join(root,'binary'),'hello\0');
  let allowed = true;
  const r = new Research({files:true},root,()=>allowed,()=>{});
  for (const file of ['../main.js','escape','.env','credentials.json','private.pem','id_rsa','binary','/etc/hosts']) {
    assert.match(await r.execute(read(file),signal),/excluded/);
  }
  assert.match(await r.execute({...read('main.js'),name:'write'},signal),/excluded/);
  assert.equal(await r.execute(read('main.js'),signal),'source text');
  allowed = false;
  await assert.rejects(r.execute(read('main.js'),signal),/changed/);
});

test('read results are bounded and stateless continuation retains reasoning only within a request', async t => {
  const root = await fixture(t);
  const refs = [];
  const r = new Research({files:true},root,()=>true,ref=>refs.push(ref));
  const history = [{role:'user',content:'Explain'}];
  let rounds = 0;
  const reply = await researchReply(async params => {
    assert.equal(params.tools[0].type,'namespace');
    if (!rounds++) return {text:'',output:[{type:'reasoning', encrypted_content:'opaque'},read('main.js')]};
    assert.equal(params.input[1].encrypted_content,'opaque');
    assert.equal(params.input.at(-1).output,'source text');
    return {text:'OK',output:[]};
  },{input:history},r,signal,()=>{},()=>{});
  assert.equal(reply,'OK');
  assert.equal(history.length,1);
  assert.deepEqual(refs,[{file:'main.js',line:1,end:1}]);
  await fs.writeFile(path.join(root,'main.js'),'a'.repeat(50000));
  for (let i=0;i<10;i++) assert.ok(Buffer.byteLength(await r.execute(read('main.js'),signal))<=16384);
  assert.ok(r.remaining>=0 && r.remaining<128);
});

test('Read does not persist raw results, web is independent and reopening resets access', async t => {
  const root = await fixture(t);
  let saved;
  const chat = new ChatSession({chatModel:{efforts:[]}, async reply(model,history,effort,signal,delta,r) {
    await r.execute(read('main.js'),signal);
    return 'A concise reply.';
  }},()=>{},record=>{saved=structuredClone(record);});
  chat.workspace=()=>root;
  chat.setAccess({mode:'read',files:true});
  chat.send('Explain','');
  while (chat.active) await new Promise(resolve=>setImmediate(resolve));
  assert.doesNotMatch(JSON.stringify(saved),/source text/);
  assert.equal(saved.entries[0].references[0].file,'main.js');
  chat.restoreConversation(saved);
  assert.equal(chat.access.mode,'chat');
  chat.setAccess({mode:'read',web:true});
  assert.deepEqual(new Research(chat.access).tools,[{type:'web_search'}]);
});

test('web citations are visible and tools stop after eight rounds', async () => {
  const refs = [];
  const r = new Research({web:true},undefined,()=>true,ref=>refs.push(ref));
  let rounds = 0;
  const cite = {type:'url_citation',url:'https://example.org/',title:'Example'};
  await researchReply(async params => {
    rounds++;
    if (rounds <= 8) return {text:'', output:[read('unavailable')]};
    assert.deepEqual(params.tools,[]);
    return {text:'Web result',output:[{type:'message',content:[{annotations:[cite]}]}]};
  },{input:[]},r,signal,()=>{},()=>{});
  assert.deepEqual(refs,[{url:cite.url,title:cite.title}]);
  assert.equal(rounds,9);
});

test('Chat diagnostics distinguish disabled, unused and invoked tools without recording content', async t => {
  const root = await fixture(t);
  const events = [];
  let invoke = false;
  const chat = new ChatSession({chatModel:{efforts:[]}, async reply(model,history,effort,signal,delta,r) {
    if (invoke) {
      await r.execute(read('main.js'),signal);
      await r.execute(read('private.pem'),signal);
      await r.execute({...read('main.js'),name:'untrusted-name'},signal);
    }
    return 'private answer';
  }}, () => {}, undefined, undefined, (event, details) => events.push({event, ...details}));
  chat.workspace = () => root;
  async function send() {
    assert.ok(chat.send('private draft',''));
    while (chat.active) await new Promise(resolve => setImmediate(resolve));
  }
  chat.setAccess({mode:'read'});
  await send();
  chat.setAccess({mode:'read',files:true});
  await send();
  invoke = true;
  await send();
  chat.restoreConversation({entries:[]});
  const starts = events.filter(e => e.event === 'Chat reply started');
  assert.deepEqual(starts.map(e => [e.mode,e.tools]), [
    ['read',[]], ['read',['workspace']], ['read',['workspace']],
  ]);
  const tools = events.filter(e => e.event === 'Chat research tool');
  assert.ok(tools.every(e => e.attempt === starts[2].attempt));
  assert.deepEqual(tools.map(e => [e.tool,e.outcome]), [
    ['read','completed'], ['read','unavailable'], ['unknown','rejected'],
  ]);
  assert.deepEqual(events.filter(e => e.event === 'Chat reply finished').map(e => e.toolCalls),[0,0,3]);
  assert.deepEqual(events.at(-1), {event:'Chat access reset', reason:'conversation restored',
    previous:'read', mode:'chat', web:false, files:false});
  assert.doesNotMatch(JSON.stringify(events), /conatus-read-|main\.js|private|source text|untrusted-name/);
});
