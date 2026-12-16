const { execFileSync: run } = require('node:child_process');
const fs = require('node:fs');
const file = process.argv[2] ?? 'conatus-darwin-arm64-' + require('../package.json').version + '.vsix';
fs.mkdirSync('out', {recursive:true});
const dir = fs.mkdtempSync('out/verify-');
try {
  const list = run('unzip', ['-Z1', file]).toString();
  if (/^extension\/(protocol|scripts|src|test|runtime)\//m.test(list)) throw Error('Unexpected development sources or bundled runtime');
  if (/^extension\/(media\/[^/]+\.mjs|node_modules\/markdown-it\/dist\/)/m.test(list)) throw Error('Duplicate webview sources');
  run('unzip', ['-q', file, '-d', dir]);
  for (const relative of ['dist/extension.cjs','media/generated/view.js','media/generated/chunk.js','media/generated/diagram.js','notices/Codex-LICENSE','notices/Codex-NOTICE']) {
    fs.accessSync(dir + '/extension/' + relative);
  }
  if (fs.statSync(file).size > 5 * 1024 * 1024) throw Error('Slim VSIX exceeds 5 MiB.');
  fs.accessSync(dir + '/extension/native/apple-assessment', fs.constants.X_OK);
  console.log(run('du',['-sh', file, dir]).toString());
} finally {
  fs.rmSync(dir, {recursive:true, force:true});
}
