const endpoint = 'http://127.0.0.1:8888/search';
const maximumResponseBytes = 1024 * 1024;

async function lookupPublicWeb(query, research, signal) {
  research.checkPublicSearch(signal);
  if (typeof query !== 'string' || !query.trim() || query.length > 512 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(query)) {
    research.logTool('lookup_web', 'rejected');
    return 'Search query rejected. Use the available evidence and disclose that the search did not run.';
  }
  try {
    const response = await fetch(endpoint, {
      method:'POST',
      body:new URLSearchParams({q:query.trim(), format:'json'}),
      signal:AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      redirect:'error',
    });
    if (!response.ok || !response.body) throw Error('Search request failed.');
    let bytes = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > maximumResponseBytes) throw Error('Search response too large.');
      chunks.push(chunk);
    }
    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!Array.isArray(payload?.results)) throw Error('Invalid search response.');
    research.checkPublicSearch(signal);
    const results = [];
    const seen = new Set();
    for (const result of payload.results) {
      if (typeof result?.url !== 'string' || result.url.length > 2048) continue;
      let url;
      try { url = new URL(result.url); } catch { continue; }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || seen.has(url.href)) continue;
      seen.add(url.href);
      const title = typeof result.title === 'string' ? result.title.slice(0, 240) : '';
      const snippet = typeof result.content === 'string' ? result.content.slice(0, 500) : '';
      results.push({url:url.href, title, snippet});
      if (results.length === 6) break;
    }
    research.report({action:'web'});
    for (const {url, title} of results) research.report({url, title});
    research.logTool('lookup_web', 'completed');
    return results.length ? JSON.stringify(results) : 'SearXNG returned no usable results.';
  } catch {
    research.checkPublicSearch(signal);
    research.logTool('lookup_web', 'unavailable');
    throw Object.assign(Error('SearXNG is unavailable. Start it on 127.0.0.1:8888 with JSON search enabled, or turn off Web search.'), {
      code:'searxng_unavailable',
    });
  }
}

module.exports = {lookupPublicWeb};
