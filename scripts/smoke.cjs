// Run against an isolated VS Code installation. No user account or workspace required.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {CodexSession} = require('../src/codex/codex-session.cjs');
const {RuntimeResolver} = require('../src/runtime/runtime.cjs');

const official = process.argv[2] && path.resolve(process.argv[2]);
const home = fs.mkdtempSync(path.resolve('out/smoke-'));
const workspace = path.join(home,'project');
fs.mkdirSync(workspace);
process.env.CODEX_HOME = home;
delete process.env.OPENAI_API_KEY;
delete process.env.CODEX_API_KEY;

let pause = false;
const provider = http.createServer((req,res) => {
  req.resume();
  if (!req.url?.endsWith('/responses')) return res.writeHead(404).end();
  if (pause) return;
  const item = {type:'message',role:'assistant',id:'msg_1',content:[{type:'output_text',text:'Fixture reply'}]};
  res.writeHead(200, {'Content-Type':'text/event-stream'});
  for (const event of [
    {type:'response.created',response:{id:'resp_1'}},
    {type:'response.output_item.added',item:{...item,content:[]}},
    {type:'response.output_text.delta',delta:'Fixture reply'},
    {type:'response.output_item.done',item},
    {type:'response.completed',response:{id:'resp_1',output:[item]}},
  ]) res.write('data: ' + JSON.stringify(event) + '\n\n');
  res.end();
});
provider.listen(0,'127.0.0.1',async () => {
  fs.writeFileSync(path.join(home,'config.toml'), `model = "fixture"
model_provider = "fixture"
[model_providers.fixture]
name = "Fixture"
base_url = "http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (provider.address()).port}/v1"
wire_api = "responses"
`);
  const resolver = new RuntimeResolver(home);
  if (official) {
    const candidates = resolver.candidates('',official).filter(([source]) => source === 'Official extension');
    resolver.candidates = () => candidates;
  }
  const session = new CodexSession({
    locate: probe => resolver.resolve(workspace, '', official, probe), canUseWorkspace:cwd => cwd === workspace,
    onChange(){}, version:require('../package.json').version,
  });
  try {
    console.time('Connect');
    await session.connect();
    console.timeEnd('Connect');
    assert.equal(resolver.selected?.source,official ? 'Official extension' : 'Standalone',session.error);
    console.log(resolver.selected.source, resolver.selected.version);
    assert.equal(session.model.id,'fixture');
    for (let i=0;i<2;i++) {
      if (i) session.restoreConversation({threadId:session.threadId, cwd:workspace, entries:session.entries});
      const id = require('node:crypto').randomUUID();
      assert.ok(session.send('Reply OK', '', undefined, {id, persist(){}, beforeTurn(){}, running(){}, finish(){}}));
      for (let n=0;session.active && n<150;n++) await new Promise(resolve=>setTimeout(resolve,100));
      const last = session.entries.at(-1);
      assert.equal(last.status,'completed',last.error || session.error);
      assert.equal(last.reply,'Fixture reply');
      const {thread} = await session.client.read(session.threadId);
      assert.equal(thread.turns.length,i+1);
      assert.ok(thread.turns.at(-1)?.items.some(item=>'clientId' in item && item.clientId === id));
    }
    pause = true;
    assert.ok(session.send('Wait for cancellation', ''));
    for (let n=0;!session.active?.turnId && n<50;n++) await new Promise(resolve=>setTimeout(resolve,100));
    assert.ok(session.active?.turnId);
    await session.stop();
    for (let n=0;session.active && n<50;n++) await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(session.entries.at(-1).status,'interrupted');
    console.log('Installed runtime start, turn, resume, read and interruption passed.');
  } finally {
    session.dispose();
    provider.close();
  }
});
