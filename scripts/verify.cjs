const { execFileSync: run } = require('node:child_process');
const fs = require('node:fs');
const file = process.argv[2] ?? 'conatus-darwin-arm64-' + require('../package.json').version + '.vsix';
const dir = fs.mkdtempSync('out/verify-');
try {
  const list = run('unzip', ['-Z1', file]).toString();
  if (/^extension\/(protocol|scripts|src|test)\//m.test(list)) throw Error('Unexpected development sources');
  run('unzip', ['-q', file, '-d', dir]);
  for (const relative of ['dist/extension.cjs','media/generated/view.js','media/generated/chunk.js','media/generated/diagram.js','notices/Codex-LICENSE','notices/Codex-NOTICE','runtime/codex-package.json','node_modules/markdown-it/dist/browser/markdown-it.esm.min.mjs']) {
    fs.accessSync(dir + '/extension/' + relative);
  }
  for (const relative of ['bin/codex','codex-path/rg','codex-resources/zsh/bin/zsh']) {
    const executable = dir + '/extension/runtime/' + relative;
    fs.accessSync(executable, fs.constants.X_OK);
    run('codesign', ['--verify', executable]);
  }
  console.time('CLI startup');
  console.log(run(dir + '/extension/runtime/bin/codex', ['--version']).toString());
  console.timeEnd('CLI startup');
  console.log(run('du',['-sh', file, dir]).toString());
} finally {
  fs.rmSync(dir, {recursive:true, force:true});
}
