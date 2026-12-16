const { buildSync } = require('esbuild');

// Stamp the extension once so the number stays stable across reloads.
const buildNumber = new Date().toISOString().slice(0, 19).replace(/\D/g, '');
buildSync({
  entryPoints: ['src/extension.cjs'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  external: ['vscode'],
  outfile: 'dist/extension.cjs',
  define: { 'process.env.CONATUS_BUILD_NUMBER': JSON.stringify(buildNumber) },
});
