const qwenProfiles = Object.freeze({
  guide:'qwen4-guide:32k',
  research:'qwen4-research:64k',
  code:'qwen4-code:64k',
  review:'qwen4-review:64k',
});

function acceptsPublicSearch(draft) {
  return /^\s*(?:(?:can|could|would) you )?research\s+\S/i.test(draft) || /\b(?:web (?:search|research)|search (?:the web|online|public sources)|look up|browse (?:the web|online)|find (?:public|official|sources|citations|evidence)|research (?:online|public)|latest (?:news|version|release|research|price|information|documentation)|current (?:version|release|price|status)|verify (?:online|against)|check (?:online|official))\b/i.test(draft);
}

function guideProfile(draft, review) {
  if (review || /\b(?:code review|review (?:this|the|my|our) (?:code|patch|diff|PR|pull request|implementation|changes)|review for (?:bugs|regressions))\b/i.test(draft)) return qwenProfiles.review;
  if (acceptsPublicSearch(draft)) return qwenProfiles.research;
  if (/\b(?:debug|diagnose|troubleshoot|stack trace|fix (?:this|the) (?:bug|error|test)|write (?:a|the) (?:function|script|test))\b/i.test(draft)) return qwenProfiles.code;
  return qwenProfiles.guide;
}

function workProfile(local) {
  return local?.automatic ? qwenProfiles.code : local?.tag;
}

module.exports = {qwenProfiles, guideProfile, workProfile};
