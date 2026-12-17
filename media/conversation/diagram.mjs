import { renderMermaidSVG } from 'beautiful-mermaid';

// Mermaid images are isolated SVGs, so they cannot inherit the sidebar colours.
const observed = new WeakSet();
const redraw = new WeakMap();

function watchAppearance(doc) {
  if (observed.has(doc)) return;
  const observer = new doc.defaultView.MutationObserver(() => {
    for (const image of doc.querySelectorAll('.reply-diagram img')) redraw.get(image)?.();
  });
  observer.observe(doc.documentElement, {attributes:true,attributeFilter:['data-palette','data-intensity']});
  observer.observe(doc.body, {attributes:true,attributeFilter:['class','data-vscode-theme-id']});
  observed.add(doc);
}

export function showDiagram(code) {
  const source = code.textContent.trim();
  const type = /^(?:%%[^\n]*\s*)*(flowchart|graph|sequenceDiagram|stateDiagram(?:-v2)?|classDiagram|erDiagram|xychart(?:-beta)?)\b/i.exec(source)?.[1];
  if (!type || source.length > 12000 || source.split(/[;\n]/).length > 150) return;

  const doc = code.ownerDocument;
  // Keep generated markup isolated from the webview DOM.
  const image = doc.createElement('img');
  image.alt = type + ' diagram. Select Source for the text version.';
  const pre = code.parentElement;
  const figure = doc.createElement('figure');
  figure.className = 'reply-diagram';
  const bar = doc.createElement('div');
  const viewport = doc.createElement('div');
  viewport.className = 'diagram-viewport';
  viewport.tabIndex = 0;
  viewport.append(image);
  function button(label, title, action) {
    const control = doc.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.title = title;
    control.setAttribute('aria-label', title);
    control.addEventListener('click', action);
    bar.append(control);
    return control;
  }
  let zoom = 1;
  function resize(next) {
    zoom = Math.max(1, Math.min(8, next));
    if (zoom === 1) image.removeAttribute('width');
    else image.width = Math.round(Math.min(viewport.clientWidth, image.naturalWidth) * zoom);
    smaller.disabled = fit.disabled = zoom === 1;
    larger.disabled = zoom === 8;
  }
  const smaller = button('−', 'Zoom out', () => resize(zoom / 2));
  const fit = button('Fit', 'Fit diagram', () => resize(1));
  const larger = button('+', 'Zoom in', () => resize(zoom * 2));
  const toggle = button('Source', 'Show Mermaid source', () => {
    pre.hidden = !pre.hidden;
    viewport.hidden = !pre.hidden;
    for (const control of [smaller, fit, larger]) control.hidden = !pre.hidden;
    toggle.textContent = pre.hidden ? 'Source' : 'Diagram';
    toggle.title = pre.hidden ? 'Show Mermaid source' : 'Show diagram';
    toggle.setAttribute('aria-label', toggle.title);
  });
  resize(1);
  image.onload = () => {
    if (!pre.parentNode || pre.parentNode === figure) return;
    pre.replaceWith(figure);
    pre.hidden = true;
    figure.append(bar, viewport, pre);
  };
  function paint() {
    const style = doc.defaultView.getComputedStyle(doc.documentElement);
    const colour = key => style.getPropertyValue('--' + key).trim() || undefined;
    const svg = renderMermaidSVG(source, {
      bg:colour('surface'), fg:colour('text'), accent:colour('accent'),
      surface:colour('raised'), border:colour('accent'), padding:18, font:'Arial',
    }).replace(/@import url\([^)]+\);/g, '');
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  paint();
  redraw.set(image,paint);
  watchAppearance(doc);
}
