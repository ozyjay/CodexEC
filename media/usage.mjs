import { byId as el } from './sidebar.mjs';
const number = value => value?.toLocaleString('en-AU') ?? 'Unavailable';
const duration = ms => ms < 1000 ? ms + ' ms' : (ms/1000).toFixed(1) + ' s';
const countBy = values => {
  const groups = new Map();
  for (const key of values.filter(Boolean)) groups.set(key, (groups.get(key) ?? 0)+1);
  return Array.from(groups, ([key,n]) => key + ' × ' + n).join(', ') || 'None';
};

export function totals(rows) {
  const measured = rows.filter(r => Number.isSafeInteger(r.total));
  return {
    tokens:measured.length ? measured.reduce((n,r) => n+r.total,0) : undefined,
    partial:measured.length > 0 && measured.length < rows.length,
    elapsed:rows.length ? Math.max(...rows.map(r => r.end))-Math.min(...rows.map(r => r.start)) : 0,
  };
}

export function usagePanel(post) {
  const panel = el('usage'), report = el('report'), retain = el('retain'), history = el('include-history');
  const content = el('measurements');
  const send = (action, fields) => post({type:'usage',action,...fields});
  let data;
  panel.ontoggle = () => send(panel.open ? 'sync' : 'close');
  retain.onchange = () => send('retain',{enabled:retain.checked});
  el('clear-usage').onclick = () => send('clear');
  report.onchange = history.onchange = render;
  function add(tag,text,parent = content) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  function summary(rows) {
    const {tokens,partial,elapsed} = totals(rows);
    return duration(elapsed) + ' · Reported tokens ' + number(tokens) + (partial ? ' (partial coverage)' : '');
  }
  function render() {
    if (!data || !panel.open) return;
    retain.checked = data.persist;
    el('past').hidden = !data.persist;
    const rows = data.rows.filter(r => r.session === data.session || (data.persist && history.checked));
    content.replaceChildren();
    const requests = rows.filter(r => ['chat','codex'].includes(r.kind));
    const checks = rows.filter(r => r.kind === 'check');
    if (report.value === 'session') {
      add('strong',requests.length + ' requests · ' + checks.length + ' checks');
      add('p','Execution · ' + summary(requests));
      add('p','Efforts · ' + countBy(requests.map(r => r.effort)));
      add('p','Checks · ' + countBy(checks.map(r => r.provider)) + ' · ' +
        duration(checks.reduce((n,r) => n+r.end-r.start,0)) + ' combined');
      add('p',checks.filter(r => r.recommendation).length + ' suggestions · ' +
        requests.filter(r => r.applied).length + ' applied at send · ' +
        requests.filter(r => r.recommendation && r.recommendation !== r.effort).length + ' different selections');
      add('p','Check tokens · ' + number(totals(checks).tokens) + (totals(checks).partial ? ' (partial)' : ''));
      add('p','Brief and fidelity checks · ' + summary(rows.filter(r => ['brief','fidelity'].includes(r.kind))));
      add('p','Acceptance · ' + countBy(requests.map(r => r.rating)));
      return;
    }
    if (report.value === 'workflows') {
      const groups = new Map();
      for (const row of requests) {
        if (!groups.has(row.workflow)) groups.set(row.workflow,[]);
        groups.get(row.workflow).push(row);
      }
      for (const group of [...groups.values()].reverse()) {
        if (group.length < 2) continue;
        add('strong',new Date(group[0].start).toLocaleString('en-AU'));
        add('p',group.length + ' linked requests · ' + group.filter(r => r.correction).length + ' corrections');
        const linkedChecks = checks.filter(r => r.workflow === group[0].workflow);
        const work = group.filter(r => r.kind === 'codex');
        add('p',group.filter(r => r.automatic).length + ' automatic reviews · ' +
          group.filter(r => r.fallback).length + ' fallbacks · ' + linkedChecks.length + ' checks');
        add('p',summary([...group,...linkedChecks]) + ' · Acceptance ' + countBy(work.map(r => r.rating)));
        add('p','Work · ' + countBy(work.map(r => r.status)));
      }
    } else {
      for (const row of [...rows].reverse()) {
        if (report.value === 'tasks' && row.kind !== 'codex') continue;
        const item = add('details','');
        add('summary',[row.automatic ? (row.kind === 'check' ? 'Review check' : 'Automatic review') : row.kind,row.fallback && 'Fallback effort',row.status,new Date(row.start).toLocaleString('en-AU')].filter(Boolean).join(' · '),item);
        add('p',[row.provider,row.model,row.effort,row.recommendation && 'Suggested ' + row.recommendation].filter(Boolean).join(' · '),item);
        add('p',summary([row]) + (row.recovered ? ' · Time to disconnect only' : ''),item);
        if (row.assessment) add('p','Effort Check · ' + row.assessment.provider + ' · ' + duration(row.assessment.elapsed),item);
        add('p',['input','cached','output','reasoning'].map(k => k + ' ' + number(row[k])).join(' · '),item);
        if (row.chars) add('p','Estimated handover · ~' + Math.ceil(row.chars/4) + ' tokens',item);
        if (row.kind === 'codex') {
          add('p',row.changes + ' file activity groups · ' + row.commands + ' commands · ' + row.failures + ' failed',item);
          const label = add('label','Acceptance criteria ',item);
          const select = add('select','',label);
          for (const value of ['unknown','met','unmet']) select.add(new Option(value,value));
          select.value = row.rating ?? 'unknown';
          select.onchange = () => send('rate',{id:row.id,rating:select.value});
        }
      }
    }
    if (!content.childElementCount) add('p','No matching activity yet.');
  }
  return state => { data = state; render(); };
}
