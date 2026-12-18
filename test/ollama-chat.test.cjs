const {test} = require('node:test');
const assert = require('node:assert/strict');
const {localChatModel, replyLocal} = require('../src/providers/ollama-chat.cjs');
const {Research} = require('../src/workspace/research.cjs');
const {CodexSession} = require('../src/codex/codex-session.cjs');
const {ChatSession} = require('../src/conversations/chat-session.cjs');

const tag = 'example:local';
const info = {capabilities:['completion','tools'], thinking:{values:[false,'low','high'],default:'high'}};

test('local Chat streams selected effort, restricts tools and rechecks each round', async t => {
  const signal = new AbortController().signal;
  const requests = [];
  let calls = 0;
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.equal(body.model, tag);
    requests.push(url);
    if (url.endsWith('/show')) return Response.json(info);
    assert.equal(body.think,'low');
    assert.match(body.messages[0].content, /Plan title: .*\nGoal: /);
    assert.deepEqual(body.tools.map(tool => tool.function.name), ['local_time']);
    if (!calls++) return Response.json({message:{tool_calls:[{function:{name:'local_time',arguments:{}}}]},done:true});
    assert.equal(body.messages.at(-1).role,'tool');
    return new Response('{"message":{"content":"A"}}\n{"message":{"content":"B"},"done":true}\n');
  });
  const model = await localChatModel(tag, signal);
  assert.deepEqual(model.efforts,['low','high']);
  const research = new Research({web:true,files:false},undefined,()=>true,()=>{});
  const chunks = [];
  assert.equal(await replyLocal(model, [], 'low',signal,d => chunks.push(d), research,'balanced'), 'AB');
  assert.deepEqual(chunks,['A','B']);
  assert.deepEqual(requests,['show','show','chat','show','chat'].map(path=>'http://127.0.0.1:11434/api/'+path));
});

test('a tag redirected to cloud blocks Chat and Codex before dispatch', async t => {
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url,'http://127.0.0.1:11434/api/show');
    assert.deepEqual(JSON.parse(options.body), {model:tag});
    return Response.json({...info,remote_host:'cloud'});
  });
  await assert.rejects(replyLocal({tag},[{role:'user',content:'private'}],'',new AbortController().signal,()=>{}), /local completion/);
  const session = new CodexSession({onChange(){},canUseWorkspace:()=>true});
  session.ollama = tag;
  session.model = {id:tag,efforts:[]};
  assert.ok(session.send('private',''));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(session.entries[0].status,'failed');
  assert.match(session.entries[0].error,/local completion/);
  assert.equal(session.threadId,undefined);
});

test('local Codex rejects an unexpected endpoint, provider or model', async () => {
  const session = new CodexSession({onChange(){}});
  session.ollama = tag;
  session.server = {request:async () => ({config:{model:tag,model_provider:'conatus_ollama',
    model_providers:{conatus_ollama:{base_url:'https://example.com'}}}})};
  await assert.rejects(session.refresh(),/local Ollama endpoint/);
  assert.throws(()=>session.checkProvider({model:tag,modelProvider:'openai'}));
  assert.throws(()=>session.checkProvider({model:'different',modelProvider:'conatus_ollama'}));
  session.checkProvider({model:tag,modelProvider:'conatus_ollama'});
});

test('Ollama never enables Chat web access, even with saved permissions', () => {
  const chat = new ChatSession({local:{tag}},()=>{});
  chat.preferences = () => ({web:true});
  chat.resetAccess('test');
  assert.equal(chat.access.web,false);
  chat.setAccess({web:true});
  assert.equal(chat.access.web,false);
});
