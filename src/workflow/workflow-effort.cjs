function supported(model, effort) {
  return model && (model.efforts.length ? model.efforts.includes(effort) : effort === '');
}

function assessmentPrompt({goal,plan}, instructions, summary) {
  const milestone = plan?.pending[0];
  const draft = 'Review the implementation against the goal and determine the next step.\n' +
    JSON.stringify({goal, milestone, instructions, result:summary});
  return {draft, fitsChecker:draft.length <= 32000,
    rulesInstructions:milestone ? milestone + '\n' + instructions : instructions};
}

// The confirmed effort remains the default for this review. Never change the composer.
function reviewEffort({adaptive,effort}, model, advice) {
  const recommendation = adaptive && advice?.effort && supported(model,advice.effort) ? advice.effort : undefined;
  const question = adaptive ? advice?.question : undefined;
  const status = !adaptive ? 'fixed' : question ? 'clarification' : recommendation ? 'recommendation' : 'fallback';
  return {status, question, recommendation, fallback:status === 'fallback',
    applied:status === 'recommendation', effort:recommendation ?? effort};
}

// Deliberately narrow. Only the approved checklist determines later Work effort.
const risk = /\b(?:auth\w*|permission\w*|access control|security|concurren\w*|race|intermittent|flaky|deadlock|timing|synchroni[sz]\w*|recovery|recover\w*|persist\w*|migration\w*|delet\w*|rollback|commit\w*|credential\w*|encrypt\w*|privacy|payment\w*|protocol|deployment|sandbox|approval\w*|refactor\w*|architectur\w*)\b/i;
const routine = /\b(?:typos?|spelling|punctuation|wording|copy|labels?|README|docs?|documentation|comments?)\b/i;

function workEffort(title, model, fallback) {
  const recommendation = risk.test(title) ? 'high' :
    routine.test(title) && title.length <= 160 ? 'low' :
    /\b(?:add|implement|build|update|fix|test|verify|extract|introduce|replace)\b/i.test(title) ? 'medium' : undefined;
  const applied = !!recommendation && supported(model,recommendation);
  return {recommendation, applied, effort:applied ? recommendation : fallback};
}

// An uncertain result, a correction, recovery or final sign-off always needs
// the full review. Shell-only edits do not establish a bounded change set.
function reviewScope(w, entry, verification, recovery) {
  const plan = w.plan;
  if (!plan || recovery || plan.last || plan.pending.length < 2 || entry.status !== 'completed' ||
      verification.outcome !== 'observed' || verification.otherFailure || verification.counts.failures ||
      verification.unconfirmed || verification.checks.some(c=>c.outcome !== 'observed')) return;
  if (entry.activities?.some(a=>a.kind === 'tool' || a.kind === 'command' &&
      /(?:[;|>&]|\b(?:rm|mv|cp|tee|touch|chmod|patch|apply_patch|sed -i)\b)/.test(a.lines?.[0] ?? ''))) return;
  const files = (entry.activities ?? []).filter(a=>a.kind === 'files');
  if (files.length !== 1 || files[0].status !== 'completed' || files[0].lines?.length !== 1 ||
      !['Added','Updated'].includes(files[0].operations?.[0])) return;
  const file = files[0].lines[0];
  if (risk.test([plan.pending[0],entry.draft,file].join(' ')) || /(?:^|\/)(?:AGENTS|SKILL)\.md$/i.test(file)) return;
  if (routine.test(plan.pending[0]) && /^(?:README|CHANGELOG|docs\/[\w/-]+)\.md$/i.test(file) &&
      !/^docs\/plans\//i.test(file)) return {file,local:true};
  if (/(?:^|\/)(?:tests?|spec)\//.test(file) && verification.checks.some(c=>/test/.test(c.command)))
    return {file,local:false};
}

module.exports = {reviewScope,supported, assessmentPrompt, reviewEffort, workEffort};
