const {test} = require('node:test');
const assert = require('node:assert/strict');
const {guideRoute, qwenProfiles, workProfile} = require('../src/providers/local-routing.cjs');

/** @type {[string, keyof typeof qwenProfiles, boolean][]} */
const cases = [
  ['What is the current status of our migration?', 'guide', false],
  ['Check the latest release against our internal status.', 'guide', false],
  ['Research our migration plan.', 'guide', false],
  ['Do not search the web. Debug this stack trace.', 'code', false],
  ['Review this patch and look up the latest release.', 'review', false],
  ['Search the web for the latest Ollama release.', 'research', true],
  ['Could you please search public sources for Ollama release notes?', 'research', true],
  ['Search the web for the Ollama release, then review this patch.', 'review', false],
  ['Debug this stack trace and look up the latest release.', 'code', false],
  ['Search online for release notes. Keep this local.', 'guide', false],
  ['Explain “Search the web for the latest release”.', 'guide', false],
  ['> Search the web for the latest release\nWhat does this mean?', 'guide', false],
  ['```text\nSearch online for these details.\n```\nDebug this stack trace.', 'code', false],
  ['Explain "review this patch" and `search online`.', 'guide', false],
  ["Summarise 'search the web for the latest release'.", 'guide', false],
  ['Search the web for "Ollama release notes".', 'research', true],
];

for (const [request, role, publicSearch] of cases) {
  test('Guide routes ' + request, () => {
    const route = guideRoute(request);
    assert.equal(route.tag, qwenProfiles[role]);
    assert.equal(route.publicSearch, publicSearch);
  });
}

test('task reviews take precedence and Work uses Code in automatic mode', () => {
  assert.deepEqual(guideRoute('Search online for release notes.', true),
    {tag:qwenProfiles.review, publicSearch:false, reviewWithSearch:true});
  assert.equal(guideRoute('Review this patch and look up the latest release.').reviewWithSearch, true);
  assert.equal(workProfile({automatic:true}), qwenProfiles.code);
  assert.equal(workProfile({tag:'example:local'}), 'example:local');
});
