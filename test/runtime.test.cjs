const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {existsSync} = require('node:fs');
const managed = require('../src/runtime/managed-runtime.cjs');
const {RuntimeResolver} = require('../src/runtime/runtime.cjs');

async function temporary(t) {
  const dir = await fs.mkdtemp(path.join(tmpdir(),'conatus-cache-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  return dir;
}

test('only macOS arm64 has a pinned download matching the checked-in protocol',async () => {
  assert.match(managed.version,/^\d+\.\d+\.\d+$/);
  assert.equal(managed.supported('darwin','arm64'),true);
  for (const [os,arch] of [['linux','arm64'],['darwin','x64'],['win32','arm64']])
    assert.equal(managed.supported(os,arch),false);
  assert.equal((await fs.readFile('protocol/VERSION','utf8')).trim(),managed.version);
});

test('automatic discovery skips prereleases before probing and honours an explicit override',
  {skip:process.platform === 'win32'}, async t => {
    const root = await temporary(t);
    const resolver = new RuntimeResolver(root,assert.fail);
    const candidates = [];
    for (const [source,version] of [
      ['Standalone','0.178.0-beta.1'],
      ['Standalone','0.178.0-rc.1+build'],
      ['Official extension','0.178.0-alpha.5'],
      ['Official extension','0.137.0+build.1'],
    ]) {
      const file = path.join(root,version);
      await fs.writeFile(file,'#!/bin/sh\necho codex-cli ' + version + '\n',{mode:0o755});
      candidates.push([source,file]);
    }
    const original = resolver.candidates.bind(resolver);
    resolver.candidates = configured => configured ? original(configured) : candidates;
    const probes = [];
    const probe = ({executable}) => probes.push(executable);
    await resolver.resolve(root,'','',probe);
    assert.deepEqual(probes,[candidates.at(-1)?.[1]]);
    assert.equal(resolver.failures?.length,3);
    assert.equal(resolver.selected?.source,'Official extension');
    await resolver.resolve(root,candidates[2][1],'',probe);
    assert.equal(resolver.selected?.source,'Override');
    assert.equal(resolver.selected?.version,'0.178.0-alpha.5');
    await assert.rejects(resolver.resolve(root,path.join(root,'missing'),'',probe),/codexPath/);
    assert.equal(resolver.selected,undefined);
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
  assert.match(resolver.failures?.[0] ?? '',/integrity/);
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
      await managed.install(root,new AbortController().signal,()=>{},async () => new Response(await require('node:fs').openAsBlob(archive)));
      return true;
    };
    for (const callback of [offer,assert.fail]) {
      const resolver = new RuntimeResolver(root,callback);
      resolver.candidates = () => [];
      await resolver.resolve(root,'','',({executable})=>fs.access(executable,fs.constants.X_OK));
      assert.equal(resolver.selected?.source,'Verified cache');
      assert.equal(resolver.selected?.version,managed.version);
    }
    assert.deepEqual(await fs.readdir(root),[managed.name]);
  });
