const endpoint = 'http://127.0.0.1:8888/search';
const maximumResponseBytes = 1024 * 1024;
const searchNotRun = 'Web search did not run because the model did not provide one valid query. Try a shorter public request.';
const searchEmpty = 'SearXNG returned no usable results. Try different public search terms.';
const searchUnavailable = 'SearXNG is unavailable. Start it on 127.0.0.1:8888 with JSON search enabled, or turn off Web search.';

async function lookupPublicWeb(query, research, signal) {
  research.checkPublicSearch(signal);
  if (typeof query !== 'string' || !query.trim() || query.length > 512 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(query)) {
    research.finishPublicSearch('rejected');
    return searchNotRun;
  }
  try {
    const lookupSignal = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
    research.publicSearchDispatched = true;
    const response = await fetch(endpoint, {
      method:'POST',
      body:new URLSearchParams({q:query.trim(), format:'json'}),
      signal:lookupSignal,
      redirect:'error',
    });
    if (!response.ok || !response.body) throw Error('Search request failed.');
    let bytes = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      lookupSignal.throwIfAborted();
      bytes += chunk.byteLength;
      if (bytes > maximumResponseBytes) throw Error('Search response too large.');
      chunks.push(chunk);
    }
    lookupSignal.throwIfAborted();
    const payload = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks)));
    if (!Array.isArray(payload?.results)) throw Error('Invalid search response.');
    research.checkPublicSearch(signal);
    const results = [];
    const seen = new Set();
    for (const result of payload.results) {
      if (typeof result?.url !== 'string' || result.url.length > 2048) continue;
      let url;
      try { url = new URL(result.url); } catch { continue; }
      const href = url.href;
      url.hash = '';
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || seen.has(url.href)) continue;
      seen.add(url.href);
      const title = typeof result.title === 'string' ? result.title.slice(0, 240) : '';
      const snippet = typeof result.content === 'string' ? result.content.slice(0, 500) : '';
      results.push({url:href, title, snippet});
      if (results.length === 6) break;
    }
    for (const {url, title} of results) research.report({url, title});
    research.finishPublicSearch(results.length ? 'completed' : 'empty');
    return results.length ? JSON.stringify(results) : searchEmpty;
  } catch {
    research.checkPublicSearch(signal);
    research.finishPublicSearch('unavailable');
    throw Object.assign(Error(searchUnavailable), {
      code:'searxng_unavailable',
    });
  }
}

module.exports = {lookupPublicWeb, searchNotRun, searchEmpty, searchUnavailable};
