const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');
const { sidebarTypes } = require('../scripts/sidebar-types.cjs');

const root = path.resolve(__dirname, '..');

/** @param {string} name */
function project(name) {
  const config = ts.readConfigFile(path.join(root, name), ts.sys.readFile);
  assert.ifError(config.error);
  const project = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  assert.deepEqual(project.errors, []);
  assert.ok(project.options.checkJs && project.options.noEmit && project.options.strict);
  return project;
}

test('typecheck includes every handwritten JavaScript file and excludes generated bundles', () => {
  const { fileNames } = project('tsconfig.json');
  const files = new Set(fileNames.map(file => path.relative(root, file)));
  for (const directory of ['src', 'media', 'native', 'scripts', 'test']) {
    const base = path.join(root, directory);
    for (const file of readdirSync(base, {recursive:true, withFileTypes:true})) {
      if (!file.isFile() || !/\.[cm]?js$/.test(file.name)) continue;
      const name = path.relative(root, path.join(file.parentPath, file.name));
      const generated = name.startsWith(path.join('media', 'generated') + path.sep);
      assert.equal(files.has(name), !generated, name);
    }
  }
  const strict = project('tsconfig.strict.json');
  assert.equal(strict.options.noImplicitAny, true);
  assert.ok(strict.fileNames.some(file => path.relative(root, file) === path.join('src', 'codex', 'codex-client.cjs')));
});

test('sidebar types match the markup', () => {
  const types = readFileSync(path.join(root, 'media/sidebar.d.ts'), 'utf8');
  assert.equal(types, sidebarTypes(), 'Run node scripts/sidebar-types.cjs after changing sidebar IDs or tags.');
});
