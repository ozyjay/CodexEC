const { asError, errorCode } = require('../errors.cjs');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const managed = require('./managed-runtime.cjs');
const { homedir } = require('node:os');

class RuntimeResolver {
  constructor(cacheRoot, offerDownload) {
    this.cacheRoot = cacheRoot;
    this.offerDownload = offerDownload;
  }

  candidates(configured, official) {
    if (configured) {
      if (!path.isAbsolute(configured)) throw Error('Set Conatus: Codex Path to an absolute executable path.');
      return [['Override', configured]];
    }
    const candidates = [];
    const name = process.platform === 'win32' ? 'codex.exe' : 'codex';
    const platform = { darwin:'macos', linux:'linux', win32:'windows' }[process.platform];
    const arch = {arm64:'aarch64', x64:'x86_64'}[process.arch];
    const dirs = [...(process.env.PATH ?? '').split(path.delimiter), path.join(homedir(), '.local/bin')];
    if (platform === 'macos') dirs.push('/opt/homebrew/bin', '/usr/local/bin');
    for (const dir of new Set(dirs.filter(path.isAbsolute))) candidates.push(['Standalone', path.join(dir, name)]);
    if (official && platform && arch) candidates.push(['Official extension', path.join(official, 'bin', platform + '-' + arch, name)]);
    return candidates;
  }

  async resolve(cwd, configured, official, probe) {
    this.selected = undefined;
    this.failures = [];
    for (const [source, executable] of this.candidates(configured, official)) {
      try {
        const {stdout} = await promisify(execFile)(executable, ['--version'], {cwd, timeout:5000});
        const version = /^codex-cli (\d+\.\d+\.\d+\S*)[ \t]*$/m.exec(stdout)?.[1];
        if (!version) throw Error('Unrecognised Codex version');
        if (!configured && !/^\d+\.\d+\.\d+(?:\+[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?$/.test(version)) {
          throw Error('Skipped non-stable Codex version ' + version);
        }
        await probe({executable, cwd});
        this.selected = {source, executable, version, compatible:true, external:true};
        return;
      } catch (error) {
        if (errorCode(error) !== 'ENOENT') this.failures.push(source + ' · ' + asError(error).message);
        if (configured) throw Error('Check conatus.codexPath. ' + asError(error).message);
      }
    }
    if (this.cacheRoot && managed.supported()) {
      const directory = path.join(this.cacheRoot, managed.name);
      try {
        await managed.verify(directory);
      } catch (error) {
        if (errorCode(error) !== 'ENOENT') this.failures.push('Cache · ' + asError(error).message);
        if (!await this.offerDownload?.(this.cacheRoot, cwd)) {
          throw Error('Install a stable Codex CLI, set Conatus: Codex Path or retry to download Codex.');
        }
        await managed.verify(directory);
      }
      const executable = path.join(directory,'bin/codex');
      await probe({executable,cwd});
      this.selected = {source:'Verified cache', executable, version:managed.version, compatible:true, external:false};
      return;
    }
    throw Error(this.failures[0] ?? 'Install a stable Codex CLI or set Conatus: Codex Path.');
  }
}
module.exports = { RuntimeResolver };
