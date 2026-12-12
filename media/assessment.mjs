export const effortLabels = {
  none: 'None',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
};

export const chatPreviewModel = { efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' };

const smallEdit = /^(?:please\s+)?(?:rename|change|replace|update)\s+.+?\s+(?:to|with)\s+\S/i;
const intermittent = /\b(?:sometimes|intermittent(?:ly)?|sporadic(?:ally)?|flaky)\b/i;
const investigation = /\b(?:why|investigate|diagnose|debug|find out|trace)\b/i;
const openImprovement = /^(?:please\s+)?(?:improve|optimise|optimize|refactor)\s+[^.!?]+[.!?]?$/i;
const specificOutcome = /\b(?:so that|without|by|in order to|to)\b/i;
const comparison = /^(?:please\s+)?compare\s+\S.+/i;

function compareAlternatives() {
  return {
    effort: 'medium',
    purpose: 'Compare the alternatives for the intended outcome.',
    work: 'Identify the relevant criteria and explain the trade-offs.',
    reason: 'The comparison calls for judgement about which differences matter.',
  };
}

function assessChat(request) {
  const prompt = request.replace(/^(?:(?:can|could|would) you )?(?:please )?(?:help me )?/i, '');
  if (/^(?:draft|write) (?:an? |the )?(?:email|message|letter|reply|outline)[.!?]?$/i.test(prompt)) {
    return { question: 'What should the draft accomplish, and who will read it?' };
  }
  if (openImprovement.test(prompt) && !specificOutcome.test(prompt)) {
    return { question: 'What outcome should the improvement achieve?' };
  }
  if (comparison.test(prompt) && /\b(?:recommend|choose|decide)\b/i.test(prompt) &&
      /\b(?:given|criteria|constraints|trade-offs|while|justify)\b/i.test(prompt)) {
    return {
      effort: 'high',
      purpose: 'Choose an option that fits the stated priorities.',
      work: 'Compare the options against the constraints and justify the recommendation.',
      reason: 'The decision requires weighing competing priorities and explaining which trade-offs matter.',
    };
  }
  if (comparison.test(prompt) && prompt.split(' ').length >= 4) return compareAlternatives();
  if (/^(?:draft|write)\s+.+/i.test(prompt) && /\b(?:short|brief|quick)\b/i.test(prompt) &&
      /\b(?:about|for|cover(?:s|ing)?|to (?:ask|tell|thank|confirm|invite))\b/i.test(prompt)) {
    return {
      effort: 'low',
      purpose: 'Produce a brief draft for the stated purpose.',
      work: 'Turn the supplied points into clear wording and fit the requested length.',
      reason: 'The draft defines a small deliverable and gives it a direction.',
    };
  }
  if (/^(?:define\s+\S|what does\s+.+\s+mean[?.!]*$)/i.test(prompt)) {
    return {
      effort: 'low',
      purpose: 'Clarify what the specified term means.',
      work: 'Give a plain-language definition with enough context to make it clear.',
      reason: 'The question asks for a focused explanation of one term.',
    };
  }
  return null;
}

export function assessDraft({ draft, mode, model }) {
  const request = draft.trim().replace(/\s+/g, ' ');

  if (mode === 'chat') {
    const advice = assessChat(request);
    return advice?.question || model.efforts.includes(advice?.effort) ? advice : null;
  }
  if (request.split(' ').length < 3) return null;

  let recommendation;
  if (intermittent.test(request) && investigation.test(request)) {
    recommendation = {
      effort: 'high',
      purpose: 'Identify the cause of an intermittent failure.',
      work: 'Trace the relevant code paths, test possible causes and verify the explanation.',
      reason: 'The failure may depend on timing or state across several steps.',
    };
  } else if (smallEdit.test(request) && /\b(?:label|button|copy|heading|text)\b/i.test(request)) {
    recommendation = {
      effort: 'low',
      purpose: 'Apply the specified copy change.',
      work: 'Find the affected control, update its text and verify it in context.',
      reason: 'The draft identifies the change and the intended wording.',
    };
  } else if (openImprovement.test(request) && !specificOutcome.test(request)) {
    return { question: 'What outcome should take priority: reliability, performance or simpler code?' };
  } else if (comparison.test(request)) {
    recommendation = compareAlternatives();
  }

  if (!recommendation || !model.efforts.includes(recommendation.effort)) return null;
  return recommendation;
}
