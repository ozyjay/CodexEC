const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const { homedir } = require('node:os');

class RuntimeResolver {
  constructor(root) { this.root = root; }

  candidates(configured, official) {
    if (configured) {
      if (!path.isAbsolute(configured)) throw Error('Set Conatus: Codex Path to an absolute executable path.');
      return [['Override', configured]];
    }
    const candidates = [];
    const name = process.platform === 'win32' ? 'codex.exe' : 'codex';
    const platform = { darwin:'macos', linux:'linux', win32:'windows' }[process.platform];
    const arch = {arm64:'aarch64', x64:'x86_64'}[process.arch];
    if (platform === 'macos' && arch === 'aarch64') candidates.push(['Conatus', path.join(this.root, 'runtime/bin/codex')]);
    if (official && platform && arch) candidates.push(['Official extension', path.join(official, 'bin', platform + '-' + arch, name)]);
    const dirs = [...(process.env.PATH ?? '').split(path.delimiter), path.join(homedir(), '.local/bin')];
    if (platform === 'macos') dirs.push('/opt/homebrew/bin', '/usr/local/bin');
    for (const dir of new Set(dirs.filter(path.isAbsolute))) candidates.push(['Standalone', path.join(dir, name)]);
    return candidates;
  }

  async resolve(cwd, configured, official, probe) {
    this.selected = undefined;
    this.failures = [];
    for (const [source, executable] of this.candidates(configured, official)) {
      try {
        const {stdout} = await promisify(execFile)(executable, ['--version'], {cwd, timeout:5000});
        const version = /^codex-cli (\d+\.\d+\.\d+\S*)/m.exec(stdout)?.[1];
        if (!version) throw Error('Unrecognised Codex version');
        await probe({executable, cwd});
        this.selected = {source, executable, version, compatible:true, external:source !== 'Conatus'};
        return;
      } catch (error) {
        if (source !== 'Standalone' || error.code !== 'ENOENT') this.failures.push(source + ' · ' + error.message);
        if (configured) throw Error('Check conatus.codexPath. ' + error.message);
      }
    }
    throw Error(this.failures[0] ?? 'No compatible Codex runtime. Set Conatus: Codex Path.');
  }
}
module.exports = { RuntimeResolver };
