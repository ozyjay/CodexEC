import { usagePanel } from './usage.mjs';
import { createResearch } from './research.mjs';
import { HandoverView } from './handover.mjs';
import { AssessmentController } from './assessment-controller.mjs';
import { effortLabels } from './assessment.mjs';
import { Composer } from './composer.mjs';
import { renderReply } from './reply-markdown.mjs';

const vscode = acquireVsCodeApi();
const usage = usagePanel(message => vscode.postMessage(message));
const disconnectedModel = { efforts: [], defaultEffort: '' };
const turnPhases = { unknown:'Outcome unknown', inProgress: 'Running', interrupted: 'Stopped', failed: 'Failed', completed: 'Codex' };
const activityStatuses = {
  inProgress: 'In progress',
  completed: 'Completed',
  failed: 'Failed',
  declined: 'Declined',
  interrupted: 'Stopped',
  incomplete: 'Incomplete',
};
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
const starterDrafts = {
  chat: [
    ['Compare two explanations', 'Compare two ways to explain caching to a beginner.'],
    ['Draft a project update', 'Help me draft a short project update that covers progress, blockers and next steps.'],
  ],
  codex: [
    ['Explore the codebase', 'Explain how this repository is organised and where the main entry points are.'],
    ['Investigate a flaky test', 'Find out why tests sometimes fail when run together.'],
  ],
};
const saved = vscode.getState() ?? {};
const mode = saved.mode === 'codex' ? 'codex' : 'chat';
let automatic = saved.mode === 'auto';
let correction;
const preferences = {};
let effortSelection = 'recommendations';
const assessmentTriggers = { local: 'automatic', chatgpt: 'manual', ollama: 'manual', apple: 'manual' };

function checkSource() {
  if (assessment.localProvider) return assessment.localProvider;
  return assessment.enabled ? 'chatgpt' : 'local';
}

function savePreference(key, value) {
  preferences[key] = value;
  vscode.postMessage({ type: 'composerPreference', key, value });
}

function restorePreferences(profile) {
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
  effortSelection = preferences.selection === 'manual' ? 'manual' : 'recommendations';
  assessmentTriggers.local = preferences.localTrigger ?? 'automatic';
  assessmentTriggers.chatgpt = preferences.chatgptTrigger ?? 'manual';
  assessmentTriggers.ollama = preferences.ollamaTrigger ?? 'manual';
  assessmentTriggers.apple = preferences.appleTrigger ?? 'manual';
  composer.configureAssessment(assessmentTriggers.local);
}

let legacyChatEntries = saved.conversations?.chat ?? [];
let chat = { entries: [], historyRevision: 0, busy: false, stopping: false };
let codex = { model: null, entries: [], historyRevision: 0, loading: true, busy: false, stopping: false, error: '' };
let pendingSubmission;
let changingCodexModel = false;
let changingChatModel = false;
let nextRequestId = 0;
let assessment = { enabled: false, connecting: false, modelId: '', chatModel: null, account: '', error: '' };
const checks = new AssessmentController(message => vscode.postMessage(message), () => ++nextRequestId);

const composerForm = document.querySelector('#composer');
const draftField = document.querySelector('#draft');
const effortSelect = document.querySelector('#effort');
const effortSelectionSelect = document.querySelector('#effort-selection');
const chip = document.querySelector('#effort-check');
const details = document.querySelector('#effort-details');
const summary = document.querySelector('#effort-summary');
const question = document.querySelector('#effort-question');
const clarifyNext = document.querySelector('#effort-clarify-next');
const apply = document.querySelector('#apply-effort');
const send = document.querySelector('#send');
const stop = document.querySelector('#stop');
const status = document.querySelector('#status');
const codexStatus = document.querySelector('#codex-status');
const codexNotice = document.querySelector('#codex-notice');
const codexModelField = document.querySelector('#codex-model-field');
const codexModelSelect = document.querySelector('#codex-model');
const codexTaskStatus = document.querySelector('#codex-task-status');
const retry = document.querySelector('#codex-retry');
const chatStatus = document.querySelector('#chat-status');
const chatNotice = document.querySelector('#chat-notice');
const chatConnect = document.querySelector('#chat-connect');
const replySettings = document.querySelector('#reply-settings');
const replySummary = document.querySelector('#reply-summary');
const responseLength = document.querySelector('#response-length');
responseLength.addEventListener('change', () => savePreference('responseLength', responseLength.value));
document.querySelector('.settings-row').addEventListener('keydown', event => {
  const panel = event.target.closest('details[open]');
  if (event.key !== 'Escape' || !panel) return;
  event.stopPropagation();
  panel.open = false;
  panel.querySelector('summary').focus();
});
const chatModelSelect = document.querySelector('#chat-model');
const assessmentSource = document.querySelector('#assessment-source');
const assessmentStatus = document.querySelector('#assessment-status');
const assessmentToggle = document.querySelector('#assessment-toggle');
const chooseOllama = document.querySelector('#choose-ollama');
const chooseApple = document.querySelector('#choose-apple');
const assessmentUsage = document.querySelector('#assessment-usage');
const assessmentModelField = document.querySelector('#assessment-model-field');
const assessmentModelSelect = document.querySelector('#assessment-model');
const assessmentModelUsed = document.querySelector('#assessment-model-used');
const effortModelUsed = document.querySelector('#effort-model-used');
const triggerInputs = document.querySelectorAll('input[name="assessment-trigger"]');
const checkStatus = document.querySelector('#effort-check-status');
const newConversation = document.querySelector('#new-conversation');
const conversationHistory = document.querySelector('#conversation-history');
const conversation = document.querySelector('#conversation');
const continueReply = document.querySelector('#continue-reply');
continueReply.addEventListener('click', () => {
  if (continueReply.hidden || continueReply.disabled) return;
  continueReply.disabled = true;
  vscode.postMessage({
    type: 'chatContinue', continuationId: chat.continuationId,
    modelId: assessment.chatModel.id, effort: composer.effort,
  });
});
const turns = document.querySelector('#turns');
turns.addEventListener('click', event => {
  const link = event.target.closest('a[data-workspace-file]');
  if (!link) return;
  event.preventDefault();
  vscode.postMessage({ type: 'openWorkspaceFile', path: link.dataset.workspaceFile });
});
const turnTemplate = document.querySelector('#turn-template');
const welcome = document.querySelector('#welcome');
const welcomeIcon = document.querySelector('#welcome-icon');
const welcomeTitle = document.querySelector('#welcome-title');
const welcomeDescription = document.querySelector('#welcome-description');
const starters = document.querySelector('#starters');
const modeInputs = document.querySelectorAll('input[name="mode"]');
let openAdvice = null;
let renderedModel;
let renderedMode;
let renderedConversation;

const handover = new HandoverView({
  preferences: saved.briefSettings, persist,
  post: message => vscode.postMessage(message),
  switchMode(nextMode, draft) {
    if (draft && !composer.draft.trim()) {
      draftField.value = draft;
      composer.edit(draft);
    }
    if (nextMode === composer.mode && !automatic) composer.scheduleAssessment();
    else switchMode(nextMode);
    persist();
    draftField.focus();
  },
  invalidate: () => composer.scheduleAssessment(),
});

const research = createResearch(message => vscode.postMessage(message), () => ++nextRequestId,
  handover, preferences, () => assessment);
const composer = new Composer({
  mode,
  model: disconnectedModel,
  assess: (context, signal) => {
    if (context.mode === 'chat' && changingChatModel) return;
    const previous = (context.mode === 'chat' ? chat : codex).entries?.findLast(e => e.status === 'completed');
    return checks.assess({...context, automatic, correction:!!correction,
      history:previous && !handover.attachment ? [{assistant:previous.reply}] : [], access:context.mode === 'chat' ? chat.access : undefined}, signal, composer.assessmentTrigger,
      assessment.enabled, handover.attachment, assessment.localProvider, assessment.modelId);
  },
  onChange: render,
  trigger: assessmentTriggers.local,
});
draftField.value = typeof saved.draft === 'string' ? saved.draft : '';
composer.edit(draftField.value);
renderConversation();

function render() {
  handover.render(composer.mode, chat.busy || codex.busy, !!pendingSubmission);
  const isCodex = composer.mode === 'codex';
  const session = isCodex ? codex : chat;
  const model = isCodex ? codex.model : assessment.chatModel;
  const changingModel = isCodex ? changingCodexModel : changingChatModel;
  for (const input of modeInputs) input.checked = input.value === (automatic ? 'auto' : composer.mode);
  document.getElementById('unlink-correction').hidden = !correction;
  document.getElementById('route').hidden = !automatic && !isCodex;
  const interaction = composer.advice?.interaction;
  const hint = document.getElementById('suggest-access');
  const suggested = interaction === 'execute' ? 'act' : interaction === 'inspect' ? 'read' : '';
  document.getElementById('route-label').textContent = isCodex
    ? [codex.cwd, codex.threadId || 'New thread'].filter(Boolean).join(' · ')
    : 'Sends to Chat' + (interaction ? ' · Suggested action: ' + interaction : '');
  hint.hidden = !automatic || !suggested || chat.access?.mode === suggested || chat.busy;
  hint.textContent = suggested === 'act' ? 'Choose Act for review' : 'Choose Read';
  hint.onclick = () => {
    if (!automatic || !suggested || chat.busy) return;
    vscode.postMessage({type:'chatAccess', mode:suggested, files:!!chat.access?.files, web:!!chat.access?.web});
  };
  if (renderedModel !== composer.model) {
    const options = composer.model.efforts.map(effort => new Option(effortLabels[effort], effort));
    if (model && !options.length) options.push(new Option('Default', ''));
    effortSelect.replaceChildren(...options);
    renderedModel = composer.model;
  }
  effortSelect.value = composer.effort;
  effortSelect.hidden = effortSelection !== 'manual';
  effortSelectionSelect.value = effortSelection;
  effortSelect.disabled = !composer.model.efforts.length;
  effortSelect.title = model && effortSelect.disabled
    ? 'Uses the default for this model'
    : 'Thinking effort';
  draftField.placeholder = isCodex ? 'Describe the workspace task…' : 'Ask a question or draft an idea…';
  send.disabled = !composer.draft.trim() || !model || session.busy || !!pendingSubmission ||
    changingModel;
  send.hidden = session.busy;
  const sendLabel = isCodex ? 'Send to Codex' : 'Send to ChatGPT';
  send.title = sendLabel + ' · ' + (effortLabels[composer.effort] ?? 'Default') + ' effort';
  send.setAttribute('aria-label', sendLabel);
  stop.hidden = !send.hidden;
  stop.disabled = session.stopping;
  const stopLabel = isCodex ? 'Stop Codex' : 'Stop ChatGPT';
  stop.title = stopLabel;
  stop.setAttribute('aria-label', stopLabel);
  newConversation.disabled = session.busy || !!pendingSubmission;
  conversationHistory.disabled = newConversation.disabled;
  continueReply.hidden = isCodex || session.busy || !Number.isSafeInteger(chat.continuationId);
  continueReply.disabled = !model || !!pendingSubmission || changingChatModel;
  continueReply.title = model
    ? 'Continue this reply with ' + model.name + ' · ' + (effortLabels[composer.effort] ?? 'Default') + ' effort'
    : 'Connect to ChatGPT to continue';
  for (const button of turns.querySelectorAll('.restore-draft:not([hidden])')) {
    button.disabled = !!composer.draft.trim() || !!pendingSubmission;
  }
  codexStatus.hidden = !isCodex;
  const login = document.querySelector('#codex-login');
  login.hidden = !codex.needsLogin;
  login.onclick = () => vscode.postMessage({type:'codexSignIn'});
  if (codex.needsLogin && isCodex) send.disabled = true;
  codexModelField.hidden = !codex.model;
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
  research.render(chat, codex, !!assessment.chatModel);
  chatStatus.dataset.state = assessment.error ? 'error' : assessment.chatModel ? 'ready' : 'loading';
  const chatLabel = assessment.error || (assessment.chatModel ? 'Using ChatGPT plan'
    : assessment.connecting ? 'Connecting to ChatGPT…' : 'Connect your ChatGPT account to send messages.');
  if (chatNotice.textContent !== chatLabel) chatNotice.textContent = chatLabel;
  chatConnect.hidden = !!assessment.chatModel;
  document.querySelector('#chat-usage').hidden = !assessment.chatModel;
  chatNotice.hidden = !!assessment.chatModel && !assessment.error;
  replySettings.hidden = isCodex || !assessment.chatModel;
  if (replySettings.hidden) replySettings.open = false;
  settingsLabel(replySummary, 'Reply', assessment.chatModel?.name ?? 'ChatGPT');
  responseLength.disabled = chat.busy || !!pendingSubmission;
  chatModelSelect.disabled = chat.busy || changingChatModel || !!pendingSubmission;
  chatConnect.textContent = assessment.connecting ? 'Cancel sign-in' : 'Continue with ChatGPT';
  renderAssessmentSource();
  starters.hidden = !!composer.draft.trim();
  renderAdvice();
}

function settingsLabel(summary, label, model) {
  const suffix = ' · ' + model;
  if (summary.textContent === label + suffix && summary.lastElementChild) return;
  const detail = document.createElement('span');
  detail.textContent = suffix;
  summary.replaceChildren(label, detail);
  summary.title = label + suffix;
}

function renderAssessmentSource() {
  const { enabled, connecting, model, account, error } = assessment;
  const { localProvider } = assessment;
  const source = localProvider === 'ollama' ? 'Ollama · ' + model
    : enabled ? model || 'ChatGPT' : connecting ? 'Connecting…' : 'Local';
  settingsLabel(assessmentSource, 'Effort Check', source);
  const button = enabled ? 'Reset' : connecting ? 'Cancel sign-in' : 'Continue with ChatGPT';
  if (assessmentToggle.textContent !== button) assessmentToggle.textContent = button;
  chooseOllama.hidden = !!connecting || (enabled && localProvider !== 'ollama');
  chooseApple.hidden = !assessment.appleSupported || !!connecting || enabled;
  assessmentUsage.hidden = !enabled || !!localProvider;
  assessmentModelField.hidden = !enabled || !!localProvider;
  document.querySelector('#assessment-disclosure').hidden = !!localProvider;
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
    (contextSource ? ' · Context from ' + (contextSource === 'chat' ? 'Chat' : 'Codex') : '');
}

function persist() {
  vscode.setState({
    mode: automatic ? 'auto' : composer.mode,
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
  if (openAdvice) apply.hidden = !advice.effort || advice.effort === composer.effort;
  if (chip.hidden && chipHadFocus) draftField.focus();
  checkStatus.classList.toggle('visually-hidden', !failure);
  const statusText = manual || failure || checking ? announcement : '';
  if (checkStatus.textContent !== statusText) checkStatus.textContent = statusText;
}

function openDetails() {
  openAdvice = composer.advice;
  if (!openAdvice) return;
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

function renderActivity(details, activities) {
  details.hidden = !activities.length;
  if (details.hidden) return;
  const summary = details.querySelector('summary');
  const list = details.querySelector('.activity-items');
  const inProgress = activities.filter(activity => activity.status === 'inProgress').length;
  const count = activities.length + (activities.length === 1 ? ' action' : ' actions');
  const summaryText = inProgress ? count + ' · ' + inProgress + ' in progress' : count;
  if (summary.textContent !== summaryText) summary.textContent = summaryText;

  for (const [index, activity] of activities.entries()) {
    let row = list.children[index];
    if (!row) {
      row = document.createElement('li');
      row.append(document.createElement('p'), document.createElement('code'));
      list.append(row);
    }
    row.dataset.status = activity.status;
    const type = activity.kind === 'command' ? 'Command' : activity.kind === 'tool' ? 'Tool' : 'File change';
    const status = activityStatuses[activity.status] ?? activityStatuses.incomplete;
    const exitCode = activity.exitCode ? ' · Exit ' + activity.exitCode : '';
    const label = type + ' · ' + status + exitCode;
    const text = activity.lines.join('\n');
    if (row.firstElementChild.textContent !== label) row.firstElementChild.textContent = label;
    if (row.lastElementChild.textContent !== text) row.lastElementChild.textContent = text;
  }
}

function renderConversation() {
  const isCodex = composer.mode === 'codex';
  const session = isCodex ? codex : chat;
  const entries = isCodex ? session.entries : [...legacyChatEntries, ...session.entries];
  handover.turns(session.entries);
  const atEnd = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 32;
  const modeChanged = renderedMode !== composer.mode;
  const conversationChanged = modeChanged || renderedConversation !== session.conversationRevision;
  renderedConversation = session.conversationRevision;
  welcome.hidden = entries.length > 0;
  if (modeChanged) {
    renderedMode = composer.mode;
    welcomeIcon.dataset.mode = renderedMode;
    welcomeTitle.textContent = isCodex ? 'Start a workspace task' : 'Start a conversation';
    welcomeDescription.textContent = isCodex
      ? 'Ask about the codebase or describe a change to make.'
      : 'Ask a question, explore an idea or work on a draft.';
    starters.replaceChildren();
    for (const [label, draft] of starterDrafts[renderedMode]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'starter';
      button.textContent = label;
      button.addEventListener('click', () => {
        if (composer.draft.trim()) return;
        draftField.value = draft;
        draftField.focus();
        composer.edit(draft);
        persist();
      });
      starters.append(button);
    }
  }

  if (conversationChanged || turns.children.length > entries.length) turns.replaceChildren();
  for (const [index, entry] of entries.entries()) {
    let item = turns.children[index];
    if (!item) {
      item = turnTemplate.content.firstElementChild.cloneNode(true);
      turns.append(item);
    }
    handover.turn(item, entry, index - (isCodex ? 0 : legacyChatEntries.length));
    const draft = item.querySelector('.turn-draft');
    if (draft.textContent !== entry.draft) draft.textContent = entry.draft;
    item.dataset.status = entry.status ?? '';
    const phase = entry.status === 'completed' && !isCodex ? 'ChatGPT' : turnPhases[entry.status] ?? 'Saved locally';
    const metadata = item.querySelector('.turn-meta');
    const label = phase + ' · ' + (effortLabels[entry.effort] ?? 'Default effort');
    if (metadata.textContent !== label) metadata.textContent = label;
    renderActivity(item.querySelector('.turn-activity'), entry.activities ?? []);
    renderReply(item.querySelector('.turn-reply'), entry.reply ?? '', entry.status === 'inProgress');
    if (!isCodex) research.result(item.querySelector('.research-result'), entry, index - legacyChatEntries.length, chat, codex);
    const error = item.querySelector('.turn-error');
    if (error.textContent !== (entry.error ?? '')) error.textContent = entry.error ?? '';
    error.hidden = !entry.error;
    const restore = item.querySelector('.restore-draft');
    restore.hidden = !isCodex || entry.status !== 'failed';
    restore.disabled = !!composer.draft.trim() || !!pendingSubmission;
    restore.onclick = restore.hidden ? null : () => {
      if (composer.draft.trim() || pendingSubmission) return;
      draftField.value = entry.draft;
      draftField.focus();
      composer.edit(entry.draft);
      persist();
    };
  }
  if (conversationChanged || atEnd) conversation.scrollTop = conversation.scrollHeight;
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
  if (data?.type === 'usageState') return usage(data);
  if (data && research.receive(data, composer.assessmentTrigger)) return;
  if (data?.type === 'composerPreferences') {
    restorePreferences(data.preferences);
    handover.request('sync');
    vscode.postMessage({ type: 'assessmentSync' });
    vscode.postMessage({ type: 'codexSync' });
    vscode.postMessage({ type: 'chatSync' });
    if (composer.mode === 'codex') connect();
    else vscode.postMessage({ type: 'chatRestore' });
  } else if (data?.type === 'clearLegacyHistory') {
    legacyChatEntries = [];
    persist();
    renderConversation();
  } else if (data?.type?.startsWith('handover')) {
    handover.receive(data);
    render();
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
    if (chatModelChanged && composer.mode === 'chat') useMode('chat');
    if (sourceChanged) {
      research.invalidate();
      const trigger = assessmentTriggers[checkSource()];
      composer.configureAssessment(trigger, data.enabled ? 1000 : 450);
    } else render();
  } else if (data?.type === 'chatModelSelected' && changingChatModel) {
    changingChatModel = false;
    if (composer.mode === 'chat') composer.scheduleAssessment();
    else render();
  } else if (data?.type === 'assessmentResult') {
    if (checks.receive(data) && data.error === 'usage') assessmentSource.parentElement.open = true;
  } else if (data?.type === 'codexState') {
    updateCodexPicker(data);
    changingCodexModel = false;
    const modelChanged = codex.modelPreference !== data.modelPreference ||
      JSON.stringify(codex.model) !== JSON.stringify(data.model);
    const historyChanged = codex.historyRevision !== data.historyRevision;
    if (!modelChanged) data.model = codex.model;
    codex = data;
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
    if (chat.conversationRevision !== data.conversationRevision || !data.tasks?.some(t => t.id === correction)) correction = undefined;
    chat = data;
    if (composer.mode !== 'chat') return render();
    if (accessChanged || historyChanged) composer.scheduleAssessment();
    else render();
    renderConversation();
  } else if (data?.type === 'submission' && pendingSubmission?.requestId === data.requestId) {
    const submission = pendingSubmission;
    pendingSubmission = undefined;
    if (data.accepted) {
      correction = undefined;
      if (submission.attachmentId && handover.attachment?.id === submission.attachmentId) {
        handover.attachment = undefined;
        composer.scheduleAssessment();
      }
      composer.acceptSubmission(submission);
      if (draftField.value !== composer.draft) draftField.value = composer.draft;
      persist();
      if (document.activeElement === document.body || document.activeElement === send) draftField.focus();
    }
    if (!data.accepted) status.textContent = 'Could not send the message. The draft is still available.';
    render();
  }
});

function switchMode(nextMode) {
  automatic = nextMode === 'auto';
  if (automatic) nextMode = 'chat';
  correction = undefined;
  research.invalidate();
  useMode(nextMode);
  persist();
  if (nextMode === 'codex') connect();
  else if (!assessment.chatModel) vscode.postMessage({ type: 'chatRestore' });
  renderConversation();
}

for (const input of modeInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    handover.remove();
    switchMode(input.value);
  });
}

draftField.addEventListener('input', () => {
  composer.edit(draftField.value);
  persist();
});
effortSelect.addEventListener('change', () => {
  composer.select(effortSelect.value);
  const key = composer.mode === 'chat' ? 'chat' : 'codex.' + codex.model.id;
  savePreference(key, composer.preferredEffort);
});
effortSelectionSelect.addEventListener('change', () => {
  effortSelection = effortSelectionSelect.value;
  savePreference('selection', effortSelection);
  render();
});
for (const input of triggerInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    const source = checkSource();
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
  if (event.key === 'Escape' && openAdvice) {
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
document.getElementById('unlink-correction').onclick = () => {
  correction = undefined;
  composer.scheduleAssessment();
};
document.addEventListener('linkCorrection', event => {
  if (composer.mode !== 'chat' || !chat.tasks?.some(t => t.id === event.detail)) return;
  correction = event.detail;
  composer.scheduleAssessment();
  draftField.focus();
});
composerForm.addEventListener('submit', event => {
  event.preventDefault();
  if (send.disabled || send.hidden) return;
  pendingSubmission = { requestId: ++nextRequestId, attachmentId: handover.attachment?.id, ...composer.prepareSubmission() };
  const { turn, requestId } = pendingSubmission;
  vscode.postMessage({
    type: turn.mode === 'codex' ? 'codexSend' : 'chatSend',
    ...(pendingSubmission.attachmentId && { attachmentId: pendingSubmission.attachmentId }),
    modelId: composer.model.id,
    requestId,
    ...(correction && {correction}),
    ...(composer.advice?.effort && {recommendation:composer.advice.effort, applied:composer.applied, checkId:checks.checkId}),
    draft: turn.draft,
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
for (const button of [assessmentUsage, document.querySelector('#chat-usage')]) {
  button.addEventListener('click', () => vscode.postMessage({ type: 'assessmentUsage' }));
}
assessmentModelSelect.addEventListener('change', () => {
  composer.scheduleAssessment();
  vscode.postMessage({ type: 'assessmentModel', id: assessmentModelSelect.value });
});
vscode.postMessage({ type: 'composerSync' });
