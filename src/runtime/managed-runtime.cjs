const { errorCode } = require('../errors.cjs');
const path = require('node:path');
const fs = require('node:fs/promises');
const { createReadStream, createWriteStream } = require('node:fs');
const { createHash } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const run = require('node:util').promisify(require('node:child_process').execFile);

// Update these together with the generated protocol when changing the tested CLI.
const version = '0.137.0';
const name = 'codex-' + version + '-darwin-arm64';
const url = 'https://registry.npmjs.org/@openai/codex/-/' + name + '.tgz';
const bytes = 86988487;
const hash = '6232a6adeec394ab254158527e8707b1c8319ed64a6997352d0c922a1eeafa134bf2374af9cf2749649e3e2e7cdf2285348c59f19ff30a47b0b6314dbcea5089';
const files = {
  'bin/codex':'2e0cccea4a81dd7bf2c155950dab9a6c6ed9a02569d8ff07a68b7afedc1be21d',
  'codex-path/rg':'4fdf1d8365af224bc70e3c1490d8461d859c37cc70e739a11e987af0215f3e94',
  'codex-resources/zsh/bin/zsh':'db6fe1a78eaceaff3b0f0cde25fc25afe466d61b0bf76b4ebe35812e4bc8dd71',
  'codex-package.json':'d51ef8bd452cecfc030913bb449fec196083fe44beefd590dd9e6dd9d8cb2cba',
};

/** @param {string} [platform] @param {string} [arch] */
function supported(platform = process.platform, arch = process.arch) {
  return platform === 'darwin' && arch === 'arm64';
}

async function verify(directory, signal) {
  for (const [relative, digest] of Object.entries(files)) {
    const file = path.join(directory,relative);
    if (!(await fs.lstat(file)).isFile()) throw Error('Invalid runtime file.');
    const sha = createHash('sha256');
    for await (const chunk of createReadStream(file,{signal})) sha.update(chunk);
    if (sha.digest('hex') !== digest) throw Error('Cached runtime integrity check failed.');
    if (relative !== 'codex-package.json') {
      await fs.access(file,fs.constants.X_OK);
      await run('/usr/bin/codesign',['--verify',file],{signal,timeout:15000});
    }
  }
}

async function install(root, signal, progress, request = fetch) {
  if (!supported()) throw Error('The optional download requires an Apple silicon Mac.');
  signal.throwIfAborted();
  await fs.mkdir(root,{recursive:true,mode:0o700});
  const temp = await fs.mkdtemp(path.join(root,'.install-'));
  try {
    const archive = path.join(temp,'runtime.tgz');
    const response = await request(url,{signal,redirect:'error',credentials:'omit'});
    if (!response.ok || !response.body) throw Error('Codex download failed (HTTP ' + response.status + ').');
    let received = 0;
    const sha = createHash('sha512');
    await pipeline(response.body, async function* (source) {
      for await (const chunk of source) {
        received += chunk.length;
        if (received > bytes) throw Error('Unexpected runtime download size.');
        sha.update(chunk);
        progress(received / bytes);
        yield chunk;
      }
    }, createWriteStream(archive,{flags:'wx',mode:0o600}), {signal});
    if (received !== bytes || sha.digest('hex') !== hash) throw Error('Codex download integrity check failed.');
    const staging = path.join(temp,'verified');
    await fs.mkdir(staging);
    await run('/usr/bin/tar',['-xzf',archive,'-C',staging,'--strip-components','3','package/vendor/aarch64-apple-darwin'],
      {signal,timeout:120000});
    await verify(staging,signal);
    const cli = path.join(staging,'bin/codex');
    const {stdout} = await run(cli,['--version'],{signal,timeout:5000});
    if (stdout.trim() !== 'codex-cli ' + version) throw Error('Unexpected Codex version.');
    signal.throwIfAborted();
    const target = path.join(root,name);
    try {
      await fs.rename(staging,target);
    } catch (error) {
      if (!['ENOTEMPTY','EEXIST'].includes(errorCode(error) ?? '')) throw error;
      // A second window may have completed the same download.
      try { await verify(target,signal); return; } catch { signal.throwIfAborted(); }
      const old = path.join(temp,'damaged');
      await fs.rename(target,old);
      try { await fs.rename(staging,target); }
      catch (failure) {
        await fs.rename(old,target);
        throw failure;
      }
    }
  } finally {
    await fs.rm(temp,{recursive:true,force:true});
  }
}

module.exports = {version,name,url,hash,bytes,supported,verify,install};
