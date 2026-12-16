const { readFileSync, writeFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');

function sidebarTypes() {
  const html = readFileSync(require.resolve('../media/index.html'), 'utf8');
  const elements = JSDOM.fragment(html).querySelectorAll('[id]');
  const fields = Array.from(elements, element =>
    `  '${element.id}': HTMLElementTagNameMap['${element.localName}'];`);
  return [
    '// Generated from media/index.html by node scripts/sidebar-types.cjs.',
    'interface SidebarElements {', ...fields, '}', '',
  ].join('\n');
}

if (require.main === module) writeFileSync('media/sidebar.d.ts', sidebarTypes());
module.exports = { sidebarTypes };
