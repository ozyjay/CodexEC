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
  const level = risk.test(title) ? 'high' :
    routine.test(title) && title.length <= 160 ? 'low' :
    /\b(?:add|implement|build|update|fix|test|verify|extract|introduce|replace)\b/i.test(title) ? 'medium' : fallback;
  return supported(model,level) ? level : fallback;
}

module.exports = {supported, assessmentPrompt, reviewEffort, workEffort};
