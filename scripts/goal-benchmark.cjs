// Copy this file alone to the machine running the standalone Codex goal.
// Stream one explicitly selected rollout. Never print prompts or tool output.
const fs = require('node:fs');
const {createInterface} = require('node:readline');
const {createHash} = require('node:crypto');

const fields = ['input','cached','output','total'];
const count = n => Number.isSafeInteger(n) && n >= 0;
function valid(row) {
  return fields.every(k => count(row[k])) && row.cached <= row.input && row.input + row.output === row.total;
}

async function rollout(file, work = false) {
  const lines = createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
  let revision, goal, start, current, model, effort, finished;
  let previous = {input:0,cached:0,output:0,total:0};
  const turns = [];
  for await (const line of lines) {
    let event;
    try { event = JSON.parse(line); } catch { throw Error('Invalid rollout JSON.'); }
    const {type,payload:p} = event;
    const time = Date.parse(event.timestamp);
    if (type === 'session_meta') {
      if (revision || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(p.git?.commit_hash))
        throw Error('A single Git session with a starting revision is required.');
      revision = p.git.commit_hash;
    }
    if (type === 'turn_context') {
      if (typeof p.model !== 'string' || !/^[\w.:-]{1,100}$/.test(p.model)) throw Error('Unrecognised model.');
      model = p.model;
      effort = ['none','minimal','low','medium','high','xhigh','max'].includes(p.effort) ? p.effort : undefined;
    }
    if (type !== 'event_msg') continue;
    if (p.type === 'thread_goal_updated' && !work) {
      if ((!goal && (turns.length || current)) || (goal && (goal.createdAt !== p.goal.createdAt ||
          goal.objective !== p.goal.objective))) throw Error('Use a fresh thread dedicated to one unchanged goal.');
      goal = p.goal;
    }
    if (p.type === 'task_started') {
      model = effort = undefined;
      if (start !== undefined || finished) throw Error('Overlapping or unrelated turns in rollout.');
      start = time;
    }
    if (p.type === 'token_count' && p.info?.total_token_usage && start !== undefined) {
      const u = p.info.total_token_usage;
      current = {input:u.input_tokens,cached:u.cached_input_tokens,output:u.output_tokens,total:u.total_tokens};
      if (!valid(current)) throw Error('Incomplete Codex counters.');
    }
    if (p.type === 'task_complete' || p.type === 'turn_aborted') {
      if (!current || !Number.isFinite(start)) throw Error('Missing usage for a Codex turn.');
      const usage = Object.fromEntries(fields.map(k=>[k,current[k]-previous[k]]));
      if (!valid(usage) || !usage.total) throw Error('Missing or reset Codex counters.');
      turns.push({kind:'codex',model,effort,start,end:time,...usage});
      previous = current;
      current = start = undefined;
      finished = ['complete','completed'].includes(goal?.status);
    }
  }
  if (!revision) throw Error('Missing starting revision.');
  if (!turns.length || start !== undefined) throw Error('Wait for all turns to finish.');
  if (work) return {revision,turns};
  summarise(turns);
  if (!goal?.objective || !['complete','completed'].includes(goal.status)) throw Error('A completed standalone Codex goal is required.');
  return {kind:'goal',revision,turns,objectiveHash:createHash('sha256').update(goal.objective.trim().replace(/\r\n/g,'\n')).digest('hex')};
}

function reconcile(plan,work) {
  const rows = plan.turns.filter(r=>r.kind==='codex');
  if (rows.length !== work.turns.length || plan.revision && work.revision !== plan.revision)
    throw Error('Choose the dedicated Work rollout for this plan.');
  rows.forEach((row,i)=>{
    const turn = work.turns[i];
    if (turn.start < row.start-1000 || Math.abs(turn.end-row.end)>2000 || row.model !== turn.model ||
        fields.some(k=>row[k] !== undefined && row[k] !== turn[k]))
      throw Error('Work rollout does not match the plan measurements.');
    for (const k of fields) row[k] = turn[k];
  });
  plan.revision ??= work.revision;
  return plan;
}

function summarise(rows) {
  if (!rows?.length || !rows.every(r=>valid(r) && count(r.start) && count(r.end) && r.start<=r.end))
    throw Error('Incomplete measurements. Supply the matching Work rollout if Work totals are missing.');
  const sum = key=>rows.reduce((n,r)=>n+r[key],0);
  const active = rows.slice().sort((a,b)=>a.start-b.start);
  let activeMs = 0, last = 0;
  for (const row of active) {
    activeMs += Math.max(0,row.end-Math.max(row.start,last));
    last = Math.max(last,row.end);
  }
  return {total:sum('total'),uncachedInput:sum('input')-sum('cached'),cachedInput:sum('cached'),output:sum('output'),
    activeMs,elapsedMs:last-active[0].start,turns:rows.length,
    models:[...new Set(rows.map(r=>r.model))],efforts:[...new Set(rows.map(r=>r.effort).filter(Boolean))]};
}

function compare(plan,goal) {
  if (plan.kind !== 'conatus' || goal.kind !== 'goal' ||
      !/^[a-f0-9]{64}$/.test(plan.objectiveHash) || plan.objectiveHash !== goal.objectiveHash)
    throw Error('Goal and plan acceptance criteria differ.');
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(plan.revision) || plan.revision !== goal.revision)
    throw Error('Starting revisions differ or are unavailable.');
  const work = summarise(plan.turns.filter(r=>r.kind==='codex'));
  const guide = summarise(plan.turns.filter(r=>r.kind==='chat'));
  const conatus = summarise(plan.turns), standalone = summarise(goal.turns);
  if (work.models.length !== 1 || !work.models[0] || standalone.models.length !== 1 || work.models[0] !== standalone.models[0])
    throw Error('Use the same Work model for both runs.');
  const delta = Object.fromEntries(['total','uncachedInput','cachedInput','output','activeMs','elapsedMs']
    .map(k=>[k,conatus[k]-standalone[k]]));
  return {conatus,standalone,conatusMinusStandalone:delta,work,guide,
    milestones:plan.milestones,corrections:plan.corrections,localChecks:plan.localChecks,
    scope:'Reported tokens and timing only. Check both outputs against the same acceptance tests before interpreting differences.'};
}

async function main(args) {
  const [action,a,b,c] = args;
  const read = file=>JSON.parse(fs.readFileSync(file,'utf8'));
  if (action === 'goal' && a) return rollout(a);
  if (action === 'compare' && a && b) {
    const plan = read(a);
    return compare(c ? reconcile(plan,await rollout(c,true)) : plan, read(b));
  }
  throw Error('Use goal <rollout.jsonl> or compare <plan.json> <goal.json> [work-rollout.jsonl].');
}

if (require.main === module) main(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result,null,2))).catch(error=>{
  console.error(error instanceof SyntaxError ? 'Invalid benchmark JSON.' : error.message);
  process.exitCode = 1;
});
module.exports = {rollout,reconcile,summarise,compare};
