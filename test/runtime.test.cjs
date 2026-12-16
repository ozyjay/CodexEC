const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {createReadStream,existsSync} = require('node:fs');
const managed = require('../src/managed-runtime.cjs');
const {RuntimeResolver} = require('../src/runtime.cjs');

async function temporary(t) {
  const dir = await fs.mkdtemp(path.join(tmpdir(),'conatus-cache-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  return dir;
}

test('only macOS arm64 has a pinned download matching the checked-in protocol',async () => {
  assert.equal(managed.supported('darwin','arm64'),true);
  for (const [os,arch] of [['linux','arm64'],['darwin','x64'],['win32','arm64']])
    assert.equal(managed.supported(os,arch),false);
  assert.equal((await fs.readFile('protocol/VERSION','utf8')).trim(),managed.version);
});

test('automatic resolution uses the official extension before standalone or cache',async t => {
  const root = await temporary(t);
  const resolver = new RuntimeResolver(root,assert.fail);
  const official = resolver.candidates('',root)[0];
  if (official?.[0] !== 'Official extension' || process.platform === 'win32') return t.skip();
  await fs.mkdir(path.dirname(official[1]),{recursive:true});
  await fs.writeFile(official[1],'#!/bin/sh\necho codex-cli 0.178.0-alpha.5\n',{mode:0o755});
  await resolver.resolve(root,'',root,({executable})=>assert.equal(executable,official[1]));
  assert.equal(resolver.selected.source,'Official extension');
  await assert.rejects(resolver.resolve(root,path.join(root,'missing'),root,assert.fail),/codexPath/);
});

test('declining a download never launches a damaged cached binary',{skip:!managed.supported()},async t => {
  const root = await temporary(t);
  const bin = path.join(root,managed.name,'bin');
  await fs.mkdir(bin,{recursive:true});
  await fs.writeFile(path.join(bin,'codex'),'untrusted');
  let offers = 0;
  const resolver = new RuntimeResolver(root,()=>{offers++;return false;});
  resolver.candidates = () => [];
  await assert.rejects(resolver.resolve(root,'','',assert.fail),/retry/);
  assert.equal(offers,1);
  assert.match(resolver.failures[0],/integrity/);
});

test('interrupted or corrupt downloads leave no partial installation',{skip:!managed.supported()},async t => {
  const root = await temporary(t);
  const controller = new AbortController();
  await assert.rejects(managed.install(root,controller.signal,()=>{},async (url,options)=>{
    assert.equal(url,managed.url);
    assert.equal(options.redirect,'error');
    return new Response('truncated');
  }),/integrity/);
  await assert.rejects(managed.install(root,controller.signal,()=>controller.abort(),async ()=>new Response('partial')),
    {name:'AbortError'});
  assert.deepEqual(await fs.readdir(root),[]);
});

const archive = 'out/' + managed.name + '.tgz';
test('verified install from pinned archive and reuse by a second resolver without network',
  {skip:!managed.supported() || !existsSync(archive)}, async t => {
    const root = await temporary(t);
    const offer = async () => {
      await managed.install(root,new AbortController().signal,()=>{},async () => new Response(createReadStream(archive)));
      return true;
    };
    for (const callback of [offer,assert.fail]) {
      const resolver = new RuntimeResolver(root,callback);
      resolver.candidates = () => [];
      await resolver.resolve(root,'','',({executable})=>fs.access(executable,fs.constants.X_OK));
      assert.equal(resolver.selected.source,'Verified cache');
      assert.equal(resolver.selected.version,managed.version);
    }
    assert.deepEqual(await fs.readdir(root),[managed.name]);
  });
