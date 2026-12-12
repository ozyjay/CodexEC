import MarkdownIt from '../node_modules/markdown-it/dist/browser/markdown-it.esm.min.mjs';

const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true });
const renderedSources = new WeakMap();

// Web links use VS Code's normal link handling. Other destinations stay as text.
markdown.validateLink = url => /^https?:\/\//i.test(url) && URL.canParse(url);
markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const alt = renderer.renderInlineAsText(tokens[index].children, options, env);
  return markdown.utils.escapeHtml(alt);
};

markdown.renderer.rules.table_open = () =>
  '<div class="reply-table" tabindex="0" role="region" aria-label="Table"><table>\n';
markdown.renderer.rules.table_close = () => '</table></div>\n';
for (const rule of ['th_open', 'td_open']) {
  markdown.renderer.rules[rule] = (tokens, index, options, env, renderer) => {
    const token = tokens[index];
    const style = token.attrIndex('style');
    if (style !== -1) {
      const [, alignment] = token.attrs[style][1].split(':');
      token.attrs.splice(style, 1);
      token.attrSet('class', 'reply-align-' + alignment);
    }
    return renderer.renderToken(tokens, index, options);
  };
}

export function renderReply(element, source = '') {
  if (renderedSources.get(element) === source) return;
  // The parser escapes Markdown text and never passes through raw HTML.
  element.innerHTML = markdown.render(source);
  for (const block of element.querySelectorAll('pre')) block.tabIndex = 0;
  element.hidden = !source;
  renderedSources.set(element, source);
}
