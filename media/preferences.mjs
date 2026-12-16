export function createPreferences(saved, post) {
  const preferences = {};
  const assessmentTriggers = { local: 'automatic', chatgpt: 'manual', ollama: 'manual', apple: 'manual' };

  function checkSource(assessment) {
    if (assessment.localProvider) return assessment.localProvider;
    return assessment.enabled ? 'chatgpt' : 'local';
  }

  function savePreference(key, value) {
    preferences[key] = value;
    post({ type: 'composerPreference', key, value });
  }

  function restorePreferences(profile, responseLength, composer) {
    Object.assign(preferences, profile);
    responseLength.value = profile.responseLength ?? 'balanced';
    // Import settings from earlier sidebar sessions once, giving profile choices priority.
    const legacyPreferences = {
      selection: saved.effortSelection,
      chat: saved.selections?.chat,
      localTrigger: saved.assessmentTriggers?.local,
      chatgptTrigger: saved.assessmentTriggers?.chatgpt,
    };
    if (saved.codexSelections?.id) legacyPreferences['codex.' + saved.codexSelections.id] = saved.codexSelections.effort;
    for (const [key, value] of Object.entries(legacyPreferences)) {
      if (value && !Object.hasOwn(preferences, key)) savePreference(key, value);
    }
    assessmentTriggers.local = preferences.localTrigger ?? 'automatic';
    assessmentTriggers.chatgpt = preferences.chatgptTrigger ?? 'manual';
    assessmentTriggers.ollama = preferences.ollamaTrigger ?? 'manual';
    assessmentTriggers.apple = preferences.appleTrigger ?? 'manual';
    composer.configureAssessment(assessmentTriggers.local);
  }

  return {preferences, assessmentTriggers, checkSource, savePreference, restorePreferences};
}

export function renderRoute({modeInputs, automatic, correction, composer, chat, codex, post}) {
  const isCodex = composer.mode === 'codex';
  for (const input of modeInputs) input.checked = input.value === (automatic ? 'auto' : composer.mode);
  document.getElementById('unlink-correction').hidden = !correction;
  const interaction = composer.advice?.interaction;
  const hint = document.getElementById('suggest-access');
  const suggested = interaction === 'execute' ? 'act' : interaction === 'inspect' ? 'read' : '';
  const guidedLabel = { discuss: 'Discussion suggested', inspect: 'Research suggested', execute: 'Codex task suggested' };
  const access = chat.access;
  const accessLabel = { chat: 'Chat only', read: 'Read', act: 'Act' };
  const parts = isCodex
    ? ['Sends to Codex', codex.cwd, codex.threadId || 'New thread']
    : ['Sends to Chat', accessLabel[access?.mode] ?? 'Chat only', access?.web && 'Web search',
      access?.files && 'Workspace files', automatic && (guidedLabel[interaction] ?? 'Suggests next steps')];
  const routeLabel = document.getElementById('route-label');
  const route = parts.filter(Boolean).join(' · ');
  if (routeLabel.textContent !== route) routeLabel.textContent = route;
  hint.hidden = !automatic || !suggested || chat.access?.mode === suggested || chat.busy;
  hint.textContent = suggested === 'act' ? 'Choose Act for review' : 'Choose Read';
  hint.onclick = () => {
    if (!automatic || !suggested || chat.busy) return;
    post({type:'chatAccess', mode:suggested, files:!!chat.access?.files, web:!!chat.access?.web});
  };
}
