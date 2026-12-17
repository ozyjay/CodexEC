import { byId } from './sidebar.mjs';
import { liveRates } from './live-rates.mjs';
import { usagePanel } from './usage.mjs';
import { createResearch } from './research.mjs';
import { HandoverView } from './handover.mjs';
import { AssessmentController } from './assessment-controller.mjs';
import { effortLabels } from './assessment.mjs';
import { Composer } from './composer.mjs';
import { createConversation } from './conversation.mjs';
import { createPreferences, renderRoute } from './preferences.mjs';

const vscode = acquireVsCodeApi();
/** @typedef {{id:string, name:string, efforts:string[], defaultEffort:string, unavailableModel?:string}} Model */
/** @typedef {{status:string, reply:string, taskId?:string}} Entry */
const disconnectedModel = { id: '', efforts: [], defaultEffort: '' };
const assessmentMessages = {
  'too-long': 'Draft exceeds the 32,000-character limit for model checks. Shorten it to check, or send with your current effort.',
  ollama: 'Ollama could not complete the check. Check the local service or choose another model.',
  apple: 'Apple could not complete the check. Check Apple Intelligence in System Settings or use local rules.',
  'apple-context': 'This draft and its context exceed the Apple model’s limit. Shorten the draft or use local rules.',
  cancelled: 'The check was cancelled. You can check again.',
  timeout: 'The check timed out. You can check again.',
  usage: 'ChatGPT plan usage is unavailable. Check your ChatGPT usage settings.',
  'invalid-response': 'ChatGPT returned an unreadable check. You can check again.',
  unavailable: 'ChatGPT could not assess the draft. You can check again or send with your current effort.',
};
const saved = /** @type {{mode?:string, split?:boolean, draft?:string, conversations?:{chat?:object[]}, briefSettings?:{provider?:string}}} */ (vscode.getState()) ?? {};
const mode = saved.mode === 'codex' ? 'codex' : 'chat';
let split = saved.split === true;
let nextMilestone = '';
function planStep(draft) {
  return !handover.attachment && /^(?:please )?(?:continue with |proceed (?:to|with) |do |start )?(?:the )?next (?:step|milestone)[.!?]?$/i.test(draft.trim())
    ? nextMilestone : '';
}
function scopedDraft(draft) {
  const step = planStep(draft);
  return step ? draft + '\n\nCurrent milestone · ' + step : draft;
}
const post = message => vscode.postMessage(message);
const {preferences, assessmentTriggers, checkSource, savePreference, restorePreferences} = createPreferences(saved, post);
let legacyChatEntries = saved.conversations?.chat ?? [];
let chat = { entries: /** @type {Entry[]} */ ([]), historyRevision: 0, busy: false, stopping: false };
let codex = { model: /** @type {Model | null} */ (null), entries: /** @type {Entry[]} */ ([]), historyRevision: 0, loading: true, busy: false, stopping: false, error: '' };
let changingCodexModel = false;
let changingChatModel = false;
let nextRequestId = 0;
let assessment = { enabled: false, connecting: false, modelId: '', chatModel: /** @type {Model | null} */ (null), account: '', error: '' };
const checks = new AssessmentController(message => vscode.postMessage(message), () => ++nextRequestId);

const composerForm = byId('composer');
const draftField = byId('draft');
const effortSelect = byId('effort');
const effortSelectionSelect = byId('effort-selection');
const chip = byId('effort-check');
const details = byId('effort-details');
const summary = byId('effort-summary');
const question = byId('effort-question');
const clarifyNext = byId('effort-clarify-next');
const apply = byId('apply-effort');
const send = byId('send');
const stop = byId('stop');
const status = byId('status');
const codexStatus = byId('codex-status');
const codexNotice = byId('codex-notice');
const codexSettings = byId('codex-settings');
const codexModelSelect = byId('codex-model');
const codexTaskStatus = byId('codex-task-status');
const retry = byId('codex-retry');
const chatStatus = byId('chat-status');
const chatNotice = byId('chat-notice');
const chatConnect = byId('chat-connect');
const replySettings = byId('reply-settings');
const responseLength = byId('response-length');
const settings = byId('settings');
const openSettings = byId('open-settings');
const closeSettings = byId('close-settings');
const usage = usagePanel(post);
let settingsOpener = openSettings;
byId('usage-settings').onclick = () => {
  settingsOpener = byId('usage-settings');
  byId('usage').open = true;
  settings.showModal();
  byId('liveUsage').focus();
};
const rates = liveRates(byId('live-rates'));
const liveUsage = byId('liveUsage');
function setLiveUsage(value) {
  liveUsage.value = ['text','graph'].includes(value) ? value : 'off';
  rates.configure(liveUsage.value, chat, codex);
}
liveUsage.onchange = () => {
  setLiveUsage(liveUsage.value);
  savePreference('liveUsage', liveUsage.value);
};

const appearance = /** @type {const} */ (['spacing', 'palette', 'intensity', 'font', 'fontSize']).map(key => {
  const select = byId(key);
  select.addEventListener('change', () => {
    document.documentElement.dataset[key] = select.value;
    savePreference(key, select.value);
  });
  return select;
});
responseLength.addEventListener('change', () => savePreference('responseLength', responseLength.value));
openSettings.addEventListener('click', () => {
  if (openAdvice) closeAdvice(false);
  settings.showModal();
});
closeSettings.addEventListener('click', () => settings.close());
settings.addEventListener('close', () => {
  byId('usage').open = false;
  settingsOpener.focus();
  settingsOpener = openSettings;
});
const chatModelSelect = byId('chat-model');
const assessmentSource = byId('assessment-source');
const assessmentStatus = byId('assessment-status');
const assessmentToggle = byId('assessment-toggle');
const chooseOllama = byId('choose-ollama');
const chooseApple = byId('choose-apple');
const assessmentUsage = byId('assessment-usage');
const assessmentModelField = byId('assessment-model-field');
const assessmentModelSelect = byId('assessment-model');
const assessmentModelUsed = byId('assessment-model-used');
const effortModelUsed = byId('effort-model-used');
const triggerInputs = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('input[name="assessment-trigger"]'));
const checkStatus = byId('effort-check-status');
const newConversation = byId('new-conversation');
const conversationHistory = byId('conversation-history');
const continueReply = byId('continue-reply');
continueReply.addEventListener('click', () => {
  if (continueReply.hidden || continueReply.disabled || !assessment.chatModel) return;
  continueReply.disabled = true;
  vscode.postMessage({
    type: 'chatContinue', continuationId: chat.continuationId,
    modelId: assessment.chatModel.id, effort: composer.effort,
  });
});
const modeInputs = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('input[name="mode"]'));
let openAdvice = null;
let renderedModel;
const handover = new HandoverView({
  preferences: saved.briefSettings, persist,
  post: message => vscode.postMessage(message),
  switchMode(nextMode, draft) {
    if (draft && !composer.draft.trim()) {
      draftField.value = draft;
      composer.edit(draft);
    }
    if (nextMode === composer.mode) composer.scheduleAssessment();
    else switchMode(nextMode);
    persist();
    draftField.focus();
  },
  invalidate: () => { composer.scheduleAssessment(); renderConversation(); },
});

const research = createResearch(message => vscode.postMessage(message), () => ++nextRequestId,
  handover, preferences, () => assessment);
const composer = new Composer({
  mode,
  model: disconnectedModel,
  assess: (context, signal) => {
    if (context.mode === 'chat' && changingChatModel) return;
    const previous = (context.mode === 'chat' ? chat : codex).entries?.findLast(e => e.status === 'completed');
    return checks.assess({...context, draft:planStep(context.draft) || context.draft, correction:!!composer.correction,
      history:previous && !handover.attachment ? [{assistant:previous.reply}] : [], access:context.mode === 'chat' ? chat.access : undefined}, signal, composer.assessmentTrigger,
      assessment.enabled, handover.attachment, assessment.localProvider, assessment.modelId);
  },
  onChange: render,
  trigger: assessmentTriggers.local,
});
const timeline = createConversation({composer, handover, research, draftField, persist,
  isPending:() => !!composer.pendingSubmission, post:message => vscode.postMessage(message)});
function renderConversation() {
  byId('split').setAttribute('aria-pressed', String(split));
  timeline.renderConversation({chat, codex, legacyChatEntries, split});
}

draftField.value = typeof saved.draft === 'string' ? saved.draft : '';
composer.edit(draftField.value);
renderConversation();

function render() {
  const { pendingSubmission, correction } = composer;
  handover.render(composer.mode, chat.busy || codex.busy, !!pendingSubmission);
  const isCodex = composer.mode === 'codex';
  const bring = byId('bring');
  bring.hidden = !(isCodex ? chat : codex).entries.some(e => e.status === 'completed' && e.reply?.trim());
  bring.textContent = 'Bring context from ' + (isCodex ? 'Guide' : 'Work');
  bring.disabled = !!(chat.busy || codex.busy || pendingSubmission || handover.pending);
  const finish = byId('finish-guided');
  const taskId = isCodex && codex.entries?.findLast(entry => entry.taskId)?.taskId;
  const task = taskId && chat.tasks?.find(record => record.id === taskId && record.state === 'completed');
  finish.hidden = !task || codex.busy;
  finish.disabled = chat.busy || !!pendingSubmission || !!handover.pending;
  finish.onclick = () => vscode.postMessage({type:'task', action:'finish', id:taskId});
  const session = isCodex ? codex : chat;
  const model = isCodex ? codex.model : assessment.chatModel;
  const changingModel = isCodex ? changingCodexModel : changingChatModel;
  byId('guide-live').hidden = !chat.busy;
  byId('work-live').hidden = !codex.busy;
  renderRoute({modeInputs, correction, composer, chat, codex});
  usage.activity(chat.busy, codex.busy);
  const planContext = byId('plan-context');
  const step = planStep(composer.draft);
  planContext.hidden = !step;
  planContext.textContent = step ? 'Included in Effort Check and Send · ' + step : '';
  byId('plan-draft').disabled = !!draftField.value;
  byId('plan-draft').title = draftField.value ? 'Clear the current draft first' : 'Copy this milestone into your draft';
  if (renderedModel !== composer.model) {
    const options = composer.model.efforts.map(effort => new Option(effortLabels[effort], effort));
    if (model && !options.length) options.push(new Option('Default', ''));
    effortSelect.replaceChildren(...options);
    renderedModel = composer.model;
  }
  effortSelect.value = composer.effort;
  const effortSelection = preferences.selection === 'manual' ? 'manual' : 'recommendations';
  effortSelect.hidden = effortSelection !== 'manual';
  effortSelectionSelect.value = effortSelection;
  effortSelect.disabled = !composer.model.efforts.length;
  effortSelect.title = model && effortSelect.disabled
    ? 'Uses the default for this model'
    : 'Thinking effort';
  draftField.placeholder = isCodex ? 'Give Cona a workspace task…' : 'Ask Cona…';
  send.disabled = !composer.draft.trim() || !model || session.busy || !!pendingSubmission ||
    changingModel;
  send.hidden = session.busy;
  const local = assessment.ollama;
  const destination = isCodex ? 'Codex' : local ? 'Ollama' : 'ChatGPT';
  const sendLabel = 'Send to ' + destination;
  send.title = sendLabel + ' · ' + (effortLabels[composer.effort] ?? 'Default') + ' effort';
  send.setAttribute('aria-label', sendLabel);
  stop.hidden = !send.hidden;
  stop.disabled = session.stopping;
  const stopLabel = 'Stop ' + destination;
  stop.title = stopLabel;
  stop.setAttribute('aria-label', stopLabel);
  newConversation.disabled = session.busy || !!pendingSubmission;
  conversationHistory.disabled = newConversation.disabled;
  continueReply.hidden = isCodex || session.busy || !Number.isSafeInteger(chat.continuationId);
  continueReply.disabled = !model || !!pendingSubmission || changingChatModel;
  continueReply.title = model
    ? 'Continue this reply with ' + model.name + ' · ' + (effortLabels[composer.effort] ?? 'Default') + ' effort'
    : 'Connect to ChatGPT to continue';
  timeline.updateControls();
  codexStatus.hidden = !isCodex;
  const login = byId('codex-login');
  login.hidden = !codex.needsLogin;
  login.onclick = () => vscode.postMessage({type:'codexSignIn'});
  if (codex.needsLogin && isCodex) send.disabled = true;
  codexSettings.hidden = !!local || !isCodex || !codex.model;
  const pick = byId('local-provider');
  const reset = byId('default-provider');
  reset.hidden = !local;
  pick.disabled = reset.disabled = !!(chat.busy || codex.busy || codex.loading || assessment.connecting || pendingSubmission);
  pick.textContent = local ? 'Change Ollama model' : 'Use Ollama';
  byId('provider-name').textContent = local
    ? 'Ollama · ' + local + '. Local inference. Codex tools and commands can still use the network.'
    : 'ChatGPT and configured Codex';
  byId('chat-model-field').hidden = !!local;
  byId('chat-plan').hidden = !!local;
  codexModelSelect.disabled = codex.busy || changingCodexModel || !!pendingSubmission;
  const taskStatus = codex.busy ? codex.taskStatus || 'Waiting for Codex…' : '';
  if (codexTaskStatus.textContent !== taskStatus) codexTaskStatus.textContent = taskStatus;
  codexTaskStatus.hidden = !taskStatus;
  codexStatus.dataset.state = codex.error ? 'error' : codex.model ? 'ready' : 'loading';
  const unavailable = codex.modelPreference && codex.modelPreference !== codex.model?.id
    ? codex.modelPreference : codex.model?.unavailableModel;
  const fallback = unavailable ? ' (' + unavailable + ' unavailable)' : '';
  const notice = codex.error || (codex.loading ? 'Connecting to Codex…'
    : codex.model ? 'Codex task model · ' + codex.model.name + fallback : '');
  if (codexNotice.textContent !== notice) codexNotice.textContent = notice;
  codexNotice.hidden = !!codex.model && !codex.error && !fallback;
  retry.hidden = !!codex.model || codex.loading || !codex.error;
  chatStatus.hidden = isCodex;
  research.render(chat, codex, !isCodex && !!assessment.chatModel, composer.mode);
  chatStatus.dataset.state = assessment.error ? 'error' : assessment.chatModel ? 'ready' : 'loading';
  const chatLabel = local ? 'Ollama · ' + local : assessment.error || (assessment.chatModel ? 'Using ChatGPT plan'
    : assessment.connecting ? 'Connecting to ChatGPT…' : 'Connect your ChatGPT account to send messages.');
  if (chatNotice.textContent !== chatLabel) chatNotice.textContent = chatLabel;
  chatConnect.hidden = !!assessment.chatModel;
  byId('chat-usage').hidden = !!local || !assessment.chatModel;
  chatNotice.hidden = !!assessment.chatModel && !assessment.error;
  replySettings.hidden = isCodex || !assessment.chatModel;
  responseLength.disabled = chat.busy || !!pendingSubmission;
  chatModelSelect.disabled = chat.busy || changingChatModel || !!pendingSubmission;
  chatConnect.textContent = assessment.connecting ? 'Cancel sign-in' : 'Continue with ChatGPT';
  renderAssessmentSource();
  renderAdvice();
}

function renderAssessmentSource() {
  const { enabled, connecting, model, account, error } = assessment;
  const { localProvider } = assessment;
  const source = localProvider === 'ollama' ? 'Ollama · ' + model
    : enabled ? model || 'ChatGPT' : connecting ? 'Connecting…' : 'Local';
  const label = 'Effort Check · ' + source;
  if (assessmentSource.textContent !== label) assessmentSource.textContent = label;
  const button = enabled ? 'Reset' : connecting ? 'Cancel sign-in' : 'Continue with ChatGPT';
  if (assessmentToggle.textContent !== button) assessmentToggle.textContent = button;
  assessmentToggle.hidden = !!assessment.ollama && !enabled;
  chooseOllama.hidden = !!connecting || (enabled && localProvider !== 'ollama');
  chooseApple.hidden = !assessment.appleSupported || !!connecting || enabled;
  assessmentUsage.hidden = !enabled || !!localProvider;
  assessmentModelField.hidden = !enabled || !!localProvider;
  byId('assessment-disclosure').hidden = !!localProvider || !!assessment.ollama;
  for (const input of triggerInputs) input.checked = input.value === composer.assessmentTrigger;
  const notice = (!localProvider && error) || (composer.assessmentState === 'noAdvice' && assessmentMessages[checks.error]) ||
    (localProvider && 'Checks use the draft, attached context and up to four recent turns on this device.') ||
    (enabled ? ['Using ChatGPT plan', account].filter(Boolean).join(' · ') : '');
  if (assessmentStatus.textContent !== notice) assessmentStatus.textContent = notice;
  let modelUsed = '';
  if (enabled && composer.assessmentState === 'checking') modelUsed = 'Checking with ' + assessment.model + '…';
  if (enabled && ['ready', 'noAdvice'].includes(composer.assessmentState)) modelUsed = checkedModelLabel();
  if (assessmentModelUsed.textContent !== modelUsed) assessmentModelUsed.textContent = modelUsed;
}

function checkedModelLabel() {
  if (!checks.result) return '';
  const { responseModel, requestedModel, contextTurns, contextSource } = checks.result;
  const model = responseModel === requestedModel.id ? requestedModel.name : responseModel;
  const attribution = model ? 'Checked by ' + model : 'Model used unavailable';
  const request = responseModel !== requestedModel.id ? ' · Requested ' + requestedModel.name : '';
  const context = contextTurns === undefined || (!contextTurns && contextSource) ? '' : contextTurns === 0 ? ' · Draft only'
    : ' · ' + contextTurns + (contextTurns === 1 ? ' recent turn' : ' recent turns');
  return attribution + request + context +
    (contextSource ? ' · Context from ' + (contextSource === 'chat' ? 'Guide' : 'Work') : '');
}

function persist() {
  vscode.setState({
    mode: composer.mode, split,
    draft: composer.draft,
    briefSettings: handover.preferences,
    conversations: { chat: legacyChatEntries },
  });
}

function renderAdvice() {
  const { advice } = composer;
  const manual = composer.assessmentTrigger === 'manual' && !!composer.draft.trim();
  const checking = composer.assessmentState === 'checking';
  const checked = composer.assessmentState === 'noAdvice';
  const failure = checked ? assessmentMessages[checks.error] : '';
  const chipHadFocus = document.activeElement === chip;
  chip.hidden = (checked && checks.error === 'too-long') || (!advice && !manual && !failure && !checking);
  chip.disabled = composer.mode === 'chat' && changingChatModel;
  if (openAdvice && openAdvice !== advice) closeAdvice(false);
  let text = 'Check draft';
  let announcement = '';
  if (advice) {
    const label = effortLabels[advice.effort];
    text = advice.question ? 'Clarify goal' : advice.effort === composer.effort ? label + ' fits' : 'Suggest ' + label;
    announcement = text + '.';
  } else if (checking) {
    text = 'Checking…';
    announcement = 'Checking draft.';
  } else if (checked && (manual || failure)) {
    text = 'Check again';
    announcement = failure || 'No effort suggestion for this draft.';
  }
  if (chip.textContent !== text) chip.textContent = text;
  chip.title = checked && !checks.error ? 'No effort suggestion for this draft' : text;
  if (checking) chip.setAttribute('aria-disabled', 'true');
  else chip.removeAttribute('aria-disabled');
  if (advice) {
    chip.setAttribute('aria-controls', 'effort-details');
    chip.setAttribute('aria-expanded', String(!!openAdvice));
  } else {
    chip.removeAttribute('aria-controls');
    chip.removeAttribute('aria-expanded');
  }
  if (openAdvice) apply.hidden = !openAdvice.effort || openAdvice.effort === composer.effort;
  if (chip.hidden && chipHadFocus) draftField.focus();
  checkStatus.classList.toggle('visually-hidden', !failure);
  const statusText = manual || failure || checking ? announcement : '';
  if (checkStatus.textContent !== statusText) checkStatus.textContent = statusText;
}

function openDetails() {
  openAdvice = composer.advice;
  if (!openAdvice) return;
  byId('effort-title').textContent = openAdvice.effort
    ? 'Cona suggests ' + effortLabels[openAdvice.effort] : 'Cona has a question';
  summary.replaceChildren();
  effortModelUsed.textContent = assessment.enabled ? checkedModelLabel()
    : checks.result?.contextSource ? 'Checked using local rules and the attached brief' : 'Checked using local rules';
  effortModelUsed.hidden = !effortModelUsed.textContent;
  question.hidden = !openAdvice.question;
  question.textContent = openAdvice.question ?? '';
  clarifyNext.hidden = !openAdvice.question;
  clarifyNext.textContent = composer.assessmentTrigger === 'manual'
    ? 'Edit your draft, then select Check draft again.'
    : 'Edit your draft to check it again.';
  if (openAdvice.effort) {
    for (const [name, value] of [
      ['Current effort', effortLabels[composer.effort] ?? 'Default'],
      ['Purpose', openAdvice.purpose],
      ['Suggested action', openAdvice.interaction],
      ['Work', openAdvice.work],
      ['Why ' + effortLabels[openAdvice.effort], openAdvice.factors?.join(' • ') || openAdvice.reason],
    ]) {
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      const group = document.createElement('div');
      term.textContent = name;
      description.textContent = value;
      group.append(term, description);
      summary.append(group);
    }
    apply.textContent = 'Use ' + effortLabels[openAdvice.effort];
  }
  summary.hidden = !!openAdvice.question;
  details.hidden = false;
  chip.setAttribute('aria-expanded', 'true');
  renderAdvice();
}

function closeAdvice(restoreFocus) {
  const focusInside = details.contains(document.activeElement);
  openAdvice = null;
  details.hidden = true;
  chip.setAttribute('aria-expanded', 'false');
  if (restoreFocus || focusInside) (chip.hidden ? draftField : chip).focus();
}

function useMode(nextMode) {
  const model = (nextMode === 'chat' ? assessment.chatModel : codex.model) ?? disconnectedModel;
  const selected = preferences[nextMode === 'chat' ? 'chat' : 'codex.' + model.id];
  composer.setContext(nextMode, model, selected ?? model.defaultEffort);
}

function connect() {
  vscode.postMessage({ type: 'codexConnect' });
}

function updateCodexPicker(data) {
  const { modelOptions = [], modelPreference = '', automaticModel } = data;
  if (automaticModel !== codex.automaticModel || modelPreference !== codex.modelPreference ||
      JSON.stringify(modelOptions) !== JSON.stringify(codex.modelOptions)) {
    const options = modelOptions.map(({ id, name }) => new Option(name, id));
    if (modelPreference && !modelOptions.some(option => option.id === modelPreference)) {
      const missing = new Option('Using ' + automaticModel, modelPreference);
      missing.disabled = true;
      options.push(missing);
    }
    codexModelSelect.replaceChildren(
      new Option(automaticModel ? 'Automatic (' + automaticModel + ')' : 'Automatic', ''),
      ...options,
    );
  }
  codexModelSelect.value = modelPreference;
}

window.addEventListener('message', ({ data }) => {
  if (data?.type === 'usageState') return usage.receive(data);
  if (data?.type === 'workflowState') {
    const previous = planStep(composer.draft);
    const w = data.active && data.workflow;
    nextMilestone = w && w.stage === 'approval' ? w.plan?.pending[0] ?? '' : '';
    if (previous !== planStep(composer.draft)) composer.scheduleAssessment();
  }
  if (data && research.receive(data, composer.assessmentTrigger)) return;
  if (data?.type === 'composerPreferences') {
    for (const select of appearance) {
      select.value = data.preferences[select.id] ?? select.options[0].value;
      if (!select.value) select.selectedIndex = 0;
      document.documentElement.dataset[select.id] = select.value;
    }
    restorePreferences(data.preferences, responseLength, composer);
    setLiveUsage(data.preferences.liveUsage);
    handover.request('sync');
    vscode.postMessage({ type: 'assessmentSync' });
    vscode.postMessage({ type: 'codexSync' });
    vscode.postMessage({ type: 'chatSync' });
    if (split || composer.mode === 'codex') connect();
    if (split || composer.mode === 'chat') vscode.postMessage({ type: 'chatRestore' });
  } else if (data?.type === 'clearLegacyHistory') {
    legacyChatEntries = [];
    persist();
    renderConversation();
  } else if (data?.type?.startsWith('handover')) {
    handover.receive(data);
    render();
    if (data.type === 'handoverAttached') renderConversation();
  } else if (data?.type === 'assessmentState') {
    const sourceChanged = data.enabled !== assessment.enabled || data.modelId !== assessment.modelId ||
      data.localProvider !== assessment.localProvider;
    if (data.automaticModel !== assessment.automaticModel ||
        JSON.stringify(data.modelOptions) !== JSON.stringify(assessment.modelOptions)) {
      const options = data.modelOptions ?? [];
      assessmentModelSelect.replaceChildren(
        new Option(data.automaticModel ? 'Automatic (' + data.automaticModel + ')' : 'Automatic', ''),
        ...options.map(({ id, name }) => new Option(name, id)),
      );
      chatModelSelect.replaceChildren(...options.map(({ id, name }) => new Option(name, id)));
    }
    assessmentModelSelect.value = data.modelPreference ?? '';
    chatModelSelect.value = data.chatModel?.id ?? '';
    const chatModelChanged = JSON.stringify(data.chatModel) !== JSON.stringify(assessment.chatModel);
    if (!chatModelChanged) data.chatModel = assessment.chatModel;
    handover.setAccount(data);
    assessment = data;
    if (chatModelChanged) {
      research.invalidate();
      if (composer.mode === 'chat') useMode('chat');
    }
    if (sourceChanged) {
      research.invalidate();
      const trigger = assessmentTriggers[checkSource(assessment)];
      composer.configureAssessment(trigger, data.enabled ? 1000 : 450);
    } else render();
  } else if (data?.type === 'chatModelSelected' && changingChatModel) {
    changingChatModel = false;
    if (composer.mode === 'chat') composer.scheduleAssessment();
    else render();
  } else if (data?.type === 'assessmentResult') {
    if (checks.receive(data) && data.error === 'usage') /** @type {HTMLDetailsElement} */ (assessmentSource.closest('details')).open = true;
  } else if (data?.type === 'codexState') {
    updateCodexPicker(data);
    changingCodexModel = false;
    const modelChanged = codex.modelPreference !== data.modelPreference ||
      JSON.stringify(codex.model) !== JSON.stringify(data.model);
    const historyChanged = codex.historyRevision !== data.historyRevision;
    if (!modelChanged) data.model = codex.model;
    codex = data;
    rates.observe('Work',codex);
    if (modelChanged || historyChanged) research.invalidate();
    if (composer.mode !== 'codex') { render(); renderConversation(); return; }
    if (modelChanged) useMode('codex');
    else if (historyChanged) composer.scheduleAssessment();
    else render();
    renderConversation();
  } else if (data?.type === 'chatState') {
    const historyChanged = chat.historyRevision !== data.historyRevision;
    const accessChanged = JSON.stringify(chat.access) !== JSON.stringify(data.access);
    if (accessChanged || historyChanged) research.invalidate();
    const correction = composer.correction;
    const unlinked = correction && (chat.conversationRevision !== data.conversationRevision ||
      !data.tasks?.some(t => t.id === correction.id));
    chat = data;
    rates.observe('Guide',chat);
    if (composer.mode !== 'chat') {
      render();
      if (split) renderConversation();
      return;
    }
    if (unlinked) composer.setCorrection(undefined);
    else if (accessChanged || historyChanged) composer.scheduleAssessment();
    else render();
    renderConversation();
  } else if (data?.type === 'submission') {
    const submission = composer.pendingSubmission;
    if (!submission || submission.requestId !== data.requestId) return;
    const consumeAttachment = data.accepted && !!submission.attachmentId && handover.pending?.id === submission.attachmentId;
    if (consumeAttachment) handover.attachment = undefined;
    composer.finishSubmission(data.accepted, consumeAttachment);
    if (data.accepted) {
      if (draftField.value !== composer.draft) draftField.value = composer.draft;
      persist();
      if (document.activeElement === document.body || document.activeElement === send) draftField.focus();
    }
    if (!data.accepted) status.textContent = 'Could not send the message. The draft is still available.';
    render();
  }
});

function switchMode(nextMode) {
  usage.show(false);
  research.invalidate();
  useMode(nextMode);
  persist();
  if (nextMode === 'codex') connect();
  else if (!assessment.chatModel) vscode.postMessage({ type: 'chatRestore' });
  renderConversation();
}

byId('split').onclick = () => {
  split = !split;
  if (split && composer.mode === 'chat' && !codex.model) connect();
  if (split && composer.mode === 'codex' && !assessment.chatModel) vscode.postMessage({type:'chatRestore'});
  renderConversation();
  persist();
};
byId('switch-pane').onclick = () => switchMode(composer.mode === 'chat' ? 'codex' : 'chat');

byId('show-usage').onclick = () => {
  if (openAdvice) closeAdvice(false);
  usage.show(!usage.visible);
};
byId('bring').onclick = () => handover.request('bring');
for (const input of modeInputs) {
  input.onclick = () => usage.show(false);
  input.onchange = () => { if (input.checked && input.value !== composer.mode) switchMode(input.value); };
}

draftField.addEventListener('input', () => {
  composer.edit(draftField.value);
  persist();
});
effortSelect.addEventListener('change', () => {
  if (composer.mode === 'codex' && !codex.model) return;
  composer.select(effortSelect.value);
  const key = composer.mode === 'chat' ? 'chat' : 'codex.' + codex.model?.id;
  savePreference(key, composer.preferredEffort);
});
effortSelectionSelect.addEventListener('change', () => {
  savePreference('selection', effortSelectionSelect.value);
  render();
});
for (const input of triggerInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    const source = checkSource(assessment);
    assessmentTriggers[source] = input.value;
    savePreference(source + 'Trigger', input.value);
    composer.configureAssessment(input.value);
  });
}
chip.addEventListener('click', () => {
  if (openAdvice) closeAdvice(false);
  else if (composer.advice) openDetails();
  else if (!chip.hidden) void composer.checkDraft();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (usage.visible) {
    event.preventDefault();
    usage.show(false);
    byId('show-usage').focus();
  } else if (openAdvice) {
    event.preventDefault();
    event.stopPropagation();
    closeAdvice(true);
  }
});
apply.addEventListener('click', () => {
  if (composer.apply(openAdvice)) {
    closeAdvice(true);
    status.textContent = effortLabels[composer.effort] + ' effort selected.';
  }
});
byId('unlink-correction').onclick = () => {
  composer.setCorrection(undefined);
};
document.addEventListener('linkCorrection', event => {
  if (composer.mode !== 'chat' || !chat.tasks?.some(t => t.id === event.detail)) return;
  composer.setCorrection(event.detail);
  draftField.focus();
});
composerForm.addEventListener('submit', event => {
  event.preventDefault();
  if (usage.visible || send.disabled || send.hidden) return;
  const submission = composer.prepareSubmission(++nextRequestId, handover.attachment?.id);
  if (!submission) return;
  const { turn, requestId, attachmentId, correction } = submission;
  vscode.postMessage({
    type: turn.mode === 'codex' ? 'codexSend' : 'chatSend',
    ...(attachmentId && { attachmentId }),
    modelId: composer.model.id,
    requestId,
    ...(correction && { correction: correction.id }),
    ...(composer.advice?.effort && {recommendation:composer.advice.effort, applied:composer.applied, checkId:checks.checkId}),
    draft: scopedDraft(turn.draft),
    effort: turn.effort,
  });
  render();
});
newConversation.addEventListener('click', () => {
  handover.remove();
  if (composer.mode === 'codex') vscode.postMessage({ type: 'codexNew' });
  else {
    legacyChatEntries = [];
    vscode.postMessage({ type: 'chatNew' });
  }
  draftField.value = '';
  composer.select(composer.preferredEffort);
  composer.edit('');
  persist();
  renderConversation();
  draftField.focus();
  status.textContent = 'New conversation started.';
});
conversationHistory.addEventListener('click', () => vscode.postMessage({
  type: 'conversationHistory', mode: composer.mode,
}));
retry.addEventListener('click', connect);
stop.addEventListener('click', () => vscode.postMessage({ type: composer.mode === 'codex' ? 'codexStop' : 'chatStop' }));
byId('local-provider').onclick = () => post({type:'chooseProvider', ollama:true});
byId('default-provider').onclick = () => post({type:'chooseProvider', ollama:false});
chatConnect.addEventListener('click', () => vscode.postMessage({
  type: assessment.connecting ? 'chatCancelConnect' : 'chatConnect',
}));
codexModelSelect.addEventListener('change', () => {
  changingCodexModel = true;
  composer.scheduleAssessment();
  vscode.postMessage({ type: 'codexModel', id: codexModelSelect.value });
});
chatModelSelect.addEventListener('change', () => {
  changingChatModel = true;
  composer.scheduleAssessment();
  vscode.postMessage({ type: 'chatModel', id: chatModelSelect.value });
});
chooseOllama.addEventListener('click', () => vscode.postMessage({ type: 'chooseOllama' }));
chooseApple.addEventListener('click', () => vscode.postMessage({ type: 'chooseApple' }));
assessmentToggle.addEventListener('click', () => {
  const type = assessment.enabled || assessment.connecting ? 'assessmentDisable' : 'assessmentEnable';
  vscode.postMessage({ type });
});
for (const button of [assessmentUsage, byId('chat-usage')]) {
  button.addEventListener('click', () => vscode.postMessage({ type: 'assessmentUsage' }));
}
assessmentModelSelect.addEventListener('change', () => {
  composer.scheduleAssessment();
  vscode.postMessage({ type: 'assessmentModel', id: assessmentModelSelect.value });
});
vscode.postMessage({ type: 'composerSync' });
