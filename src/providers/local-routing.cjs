const qwenProfiles = Object.freeze({
  guide:'qwen4-guide:32k',
  research:'qwen4-research:64k',
  code:'qwen4-code:64k',
  review:'qwen4-review:64k',
});

const reviewIntent = /\b(?:code review|review (?:this|the|my|our) (?:code|patch|diff|PR|pull request|implementation|changes)|review for (?:bugs|regressions))\b/i;
const codeIntent = /\b(?:debug|diagnose|troubleshoot|stack trace|fix (?:this|the) (?:bug|error|test)|write (?:a|the) (?:function|script|test))\b/i;
const publicLookup = /^\s*(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:search (?:the (?:public )?web|online|public sources)|browse (?:the (?:public )?web|online)|(?:look up|research|verify|check|find) (?:on (?:the (?:public )?web|public sites)|online)|research (?:using |from )?public sources)\b/i;
const reviewLookup = /\b(?:search (?:the (?:public )?web|online|public sources)|browse (?:the (?:public )?web|online)|look up|research (?:online|public sources))\b/i;
const searchOptOut = /\b(?:(?:do not|don['’]t|never)\s+(?:use\s+(?:the\s+)?(?:web|internet)|search|browse|look up|(?:research|check|verify) online)|without\s+(?:using\s+)?(?:the\s+)?(?:web|internet|browsing|searching)|(?:no|disable|turn off)\s+(?:public\s+)?(?:web search|browsing)|(?:stay|keep (?:it|this))\s+(?:offline|local))\b/i;

function guideRoute(draft, review) {
  // Preserve a marker for quoted material so a later command cannot become the
  // leading request after a quote or code block is removed.
  const request = draft
    .replace(/^\s*>[^\n]*/gm, ' [quote] ')
    .replace(/`{3,}[\s\S]*?(?:`{3,}|$)|~{3,}[\s\S]*?(?:~{3,}|$)|`+[^`\n]*`+|"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<!\w)'[^'\n]*'(?!\w)/g, ' [quote] ');
  const searchAllowed = !searchOptOut.test(draft);
  if (review || reviewIntent.test(request)) {
    return {tag:qwenProfiles.review, publicSearch:false, reviewWithSearch:searchAllowed && reviewLookup.test(request)};
  }
  if (searchAllowed && publicLookup.test(request)) return {tag:qwenProfiles.research, publicSearch:true};
  return {tag:codeIntent.test(request) ? qwenProfiles.code : qwenProfiles.guide, publicSearch:false};
}

function workProfile(local) {
  return local?.automatic ? qwenProfiles.code : local?.tag;
}

function diagnosticProfile(tag) {
  return Object.values(qwenProfiles).find(profile => profile === tag) ?? 'fixed-model';
}

module.exports = {qwenProfiles, guideRoute, workProfile, diagnosticProfile};
