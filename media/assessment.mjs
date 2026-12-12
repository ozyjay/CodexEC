export const effortLabels = {
  none: 'None',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
};

const smallEdit = /^(?:please\s+)?(?:rename|change|replace|update)\s+.+?\s+(?:to|with)\s+\S/i;
const intermittent = /\b(?:sometimes|intermittent(?:ly)?|sporadic(?:ally)?|flaky)\b/i;
const investigation = /\b(?:why|investigate|diagnose|debug|find out|trace)\b/i;
const openImprovement = /^(?:please\s+)?(?:improve|optimise|optimize|refactor)\s+[^.!?]+[.!?]?$/i;
const specificOutcome = /\b(?:so that|without|by|in order to|to)\b/i;
const comparison = /^(?:please\s+)?compare\s+\S.+/i;

export function assessDraft({ draft, mode, model }) {
  const request = draft.trim().replace(/\s+/g, ' ');
  if (request.split(' ').length < 3) return null;

  let recommendation;
  if (mode === 'codex' && intermittent.test(request) && investigation.test(request)) {
    recommendation = {
      effort: 'high',
      purpose: 'Identify the cause of an intermittent failure.',
      work: 'Trace the relevant code paths, test possible causes and verify the explanation.',
      reason: 'The failure may depend on timing or state across several steps.',
    };
  } else if (mode === 'codex' && smallEdit.test(request) && /\b(?:label|button|copy|heading|text)\b/i.test(request)) {
    recommendation = {
      effort: 'low',
      purpose: 'Apply the specified copy change.',
      work: 'Find the affected control, update its text and verify it in context.',
      reason: 'The draft identifies the change and the intended wording.',
    };
  } else if (openImprovement.test(request) && !specificOutcome.test(request)) {
    return {
      question: mode === 'codex'
        ? 'What outcome should take priority: reliability, performance or simpler code?'
        : 'What outcome should the improvement achieve?',
    };
  } else if (comparison.test(request)) {
    recommendation = {
      effort: 'medium',
      purpose: 'Compare the alternatives for the intended outcome.',
      work: 'Identify the relevant criteria and explain the trade-offs.',
      reason: 'The comparison calls for judgement about which differences matter.',
    };
  }

  if (!recommendation || !model.efforts.includes(recommendation.effort)) return null;
  return recommendation;
}
