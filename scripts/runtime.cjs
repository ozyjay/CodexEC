const { execFileSync: run } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {version, hash, name, url} = require('../src/managed-runtime.cjs');
const file = 'out/' + name + '.tgz';
fs.mkdirSync('out', { recursive: true });
if (!fs.existsSync(file)) run('curl', ['-fsSL', url, '-o', file]);
if (createHash('sha512').update(fs.readFileSync(file)).digest('hex') !== hash) throw Error('Runtime integrity check failed. Remove ' + file + ' and retry.');
const staging = fs.mkdtempSync('out/runtime-');
try {
  run('tar', ['-xzf', file, '-C', staging, '--strip-components', '3', 'package/vendor/aarch64-apple-darwin']);
  for (const bin of ['bin/codex', 'codex-path/rg', 'codex-resources/zsh/bin/zsh']) {
    const executable = path.join(staging, bin);
    fs.accessSync(executable, fs.constants.X_OK);
    run('codesign', ['--verify', executable]);
  }
  const cli = path.join(staging, 'bin/codex');
  if (run(cli, ['--version']).toString().trim() !== 'codex-cli ' + version) throw Error('Unexpected runtime version');
  if (process.argv.includes('--types')) {
    const target = path.join(staging, 'protocol');
    run(cli, ['app-server', 'generate-ts', '--out', target]);
    fs.writeFileSync(path.join(target, 'VERSION'), version + '\n');
    fs.rmSync('protocol', { recursive: true, force: true });
    fs.renameSync(target, 'protocol');
  }
  console.log('Verified Codex ' + version + ' for protocol development.');
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
