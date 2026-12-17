/** @typedef {{id:string, name:string, efforts:string[], defaultEffort:string, unavailableModel?:string}} Model */
/** @typedef {{status:string, reply:string, taskId?:string}} Entry */
export const disconnectedModel = { id: '', efforts: [], defaultEffort: '' };

function effortKey(mode, model) {
  return mode === 'chat' ? 'chat' : 'codex.' + model.id;
}

export function createSessionController({ composer, settings, post, invalidateResearch, render }) {
  const { preferences, savePreference, assessmentTriggers, checkSource } = settings;
  let chat = { entries: /** @type {Entry[]} */ ([]), historyRevision: 0, busy: false, stopping: false };
  let codex = { model: /** @type {Model | null} */ (null), entries: /** @type {Entry[]} */ ([]), historyRevision: 0, loading: true, busy: false, stopping: false, error: '' };
  let assessment = { enabled: false, connecting: false, modelId: '', chatModel: /** @type {Model | null} */ (null), account: '', error: '' };
  let changingChatModel = false;
  let changingCodexModel = false;

  function useMode(mode) {
    const model = (mode === 'chat' ? assessment.chatModel : codex.model) ?? disconnectedModel;
    composer.setContext(mode, model, preferences[effortKey(mode, model)] ?? model.defaultEffort);
  }

  function selectEffort(effort) {
    if (composer.mode === 'codex' && !codex.model) return;
    composer.select(effort);
    savePreference(effortKey(composer.mode, composer.model), composer.preferredEffort);
  }

  function selectTrigger(trigger) {
    const source = checkSource(assessment);
    assessmentTriggers[source] = trigger;
    savePreference(source + 'Trigger', trigger);
    composer.configureAssessment(trigger);
  }

  function selectModel(mode, id) {
    if (mode === 'chat') changingChatModel = true;
    else changingCodexModel = true;
    composer.scheduleAssessment();
    post({ type: mode === 'chat' ? 'chatModel' : 'codexModel', id });
  }

  function chatModelSelected() {
    if (!changingChatModel) return;
    changingChatModel = false;
    if (composer.mode === 'chat') composer.scheduleAssessment();
    else render();
  }

  function updateAssessment(data) {
    const sourceChanged = data.enabled !== assessment.enabled || data.modelId !== assessment.modelId ||
      data.localProvider !== assessment.localProvider;
    const modelChanged = JSON.stringify(data.chatModel) !== JSON.stringify(assessment.chatModel);
    // Keep picker identity stable across unrelated host updates.
    assessment = modelChanged ? data : { ...data, chatModel: assessment.chatModel };
    if (modelChanged || sourceChanged) invalidateResearch();
    if (modelChanged && composer.mode === 'chat') useMode('chat');
    if (sourceChanged) {
      composer.configureAssessment(assessmentTriggers[checkSource(assessment)], data.enabled ? 1000 : 450);
    } else render();
  }

  function updateCodex(data) {
    changingCodexModel = false;
    const modelChanged = codex.modelPreference !== data.modelPreference ||
      JSON.stringify(codex.model) !== JSON.stringify(data.model);
    const historyChanged = codex.historyRevision !== data.historyRevision;
    codex = modelChanged ? data : { ...data, model: codex.model };
    if (modelChanged || historyChanged) invalidateResearch();
    if (composer.mode !== 'codex') return render();
    if (modelChanged) useMode('codex');
    else if (historyChanged) composer.scheduleAssessment();
    else render();
  }

  function updateChat(data) {
    const changed = chat.historyRevision !== data.historyRevision ||
      JSON.stringify(chat.access) !== JSON.stringify(data.access);
    const correction = composer.correction;
    const unlinked = correction && (chat.conversationRevision !== data.conversationRevision ||
      !data.tasks?.some(task => task.id === correction.id));
    chat = data;
    if (changed) invalidateResearch();
    if (composer.mode !== 'chat') return render();
    if (unlinked) composer.setCorrection(undefined);
    else if (changed) composer.scheduleAssessment();
    else render();
  }

  return {
    get chat() { return chat; },
    get codex() { return codex; },
    get assessment() { return assessment; },
    get changingChatModel() { return changingChatModel; },
    get changingCodexModel() { return changingCodexModel; },
    useMode, selectEffort, selectTrigger, selectModel, chatModelSelected, updateAssessment, updateCodex, updateChat,
  };
}
