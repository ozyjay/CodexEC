const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { dirname, join, relative, sep } = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const root = join(__dirname, '..');

function assertAcyclic(graph) {
  const checked = new Set();
  const visiting = new Set();
  function visit(file) {
    if (checked.has(file)) return;
    if (visiting.has(file)) assert.fail('Dependency cycle: ' + [...visiting, file].join(' → '));
    visiting.add(file);
    for (const dependency of graph.get(file)) visit(dependency);
    visiting.delete(file);
    checked.add(file);
  }
  for (const file of graph.keys()) visit(file);
}

test('host and sidebar modules and feature directories have no circular imports', () => {
  const modules = new Map();
  const features = new Map();
  // Entry points and shared files at the root are separate from the features they wire together.
  const feature = file => file.split(sep).length === 2 ? file : dirname(file);
  for (const base of ['src', 'media']) {
    for (const entry of readdirSync(join(root, base), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.[cm]js$/.test(entry.name)) continue;
      const file = relative(root, join(entry.parentPath, entry.name));
      if (file.startsWith(join('media', 'generated') + sep)) continue;
      modules.set(file, new Set());
      features.set(feature(file), new Set());
    }
  }
  for (const [file, dependencies] of modules) {
    // Include CommonJS require, static imports and lazy import() calls.
    const source = readFileSync(join(root, file), 'utf8');
    for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
      if (!fileName.startsWith('.')) continue;
      const target = join(dirname(file), fileName);
      assert.ok(modules.has(target), file + ' imports missing module ' + target);
      dependencies.add(target);
      if (feature(file) !== feature(target)) features.get(feature(file)).add(feature(target));
    }
  }
  assertAcyclic(modules);
  assertAcyclic(features);
});
