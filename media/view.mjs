import { assessDraft, effortLabels } from './assessment.mjs';
import { Composer } from './composer.mjs';
import { renderReply } from './reply-markdown.mjs';

const vscode = acquireVsCodeApi();
const disconnectedModel = { efforts: [], defaultEffort: '' };
const turnPhases = { inProgress: 'Running', interrupted: 'Stopped', failed: 'Failed', completed: 'Codex' };
const activityStatuses = {
  inProgress: 'In progress',
  completed: 'Completed',
  failed: 'Failed',
  declined: 'Declined',
  interrupted: 'Stopped',
  incomplete: 'Incomplete',
};
const assessmentMessages = {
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
const mode = saved.mode === 'chat' ? 'chat' : 'codex';
const selections = { chat: saved.selections?.chat, codex: saved.codexSelections };
let effortSelection = saved.effortSelection === 'manual' ? 'manual' : 'recommendations';
const assessmentTriggers = { local: 'automatic', chatgpt: 'manual', ...saved.assessmentTriggers };
let legacyChatEntries = saved.conversations?.chat ?? [];
let chat = { entries: [], historyRevision: 0, busy: false, stopping: false };
let codex = { model: null, entries: [], historyRevision: 0, loading: true, busy: false, stopping: false, error: '' };
let pendingSubmission;
let nextRequestId = 0;
let assessment = { enabled: false, connecting: false, modelId: '', chatModel: null, account: '', error: '' };
let pendingAdvice;
let assessmentError = '';
let assessmentResult;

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
const codexTaskStatus = document.querySelector('#codex-task-status');
const retry = document.querySelector('#codex-retry');
const chatStatus = document.querySelector('#chat-status');
const chatNotice = document.querySelector('#chat-notice');
const chatConnect = document.querySelector('#chat-connect');
const chatModelField = document.querySelector('#chat-model-field');
const chatModelSelect = document.querySelector('#chat-model');
const assessmentSource = document.querySelector('#assessment-source');
const assessmentStatus = document.querySelector('#assessment-status');
const assessmentToggle = document.querySelector('#assessment-toggle');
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

const composer = new Composer({
  mode,
  model: disconnectedModel,
  assess: assessCurrentDraft,
  onChange: render,
  trigger: assessmentTriggers.local,
});
draftField.value = typeof saved.draft === 'string' ? saved.draft : '';
composer.edit(draftField.value);
renderConversation();

function render() {
  const isCodex = composer.mode === 'codex';
  const session = isCodex ? codex : chat;
  const model = isCodex ? codex.model : assessment.chatModel;
  for (const input of modeInputs) input.checked = input.value === composer.mode;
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
  send.disabled = !composer.draft.trim() || !model || session.busy || !!pendingSubmission;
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
  for (const button of turns.querySelectorAll('.restore-draft:not([hidden])')) {
    button.disabled = !!composer.draft.trim() || !!pendingSubmission;
  }
  codexStatus.hidden = !isCodex;
  const taskStatus = codex.busy ? codex.taskStatus || 'Waiting for Codex…' : '';
  if (codexTaskStatus.textContent !== taskStatus) codexTaskStatus.textContent = taskStatus;
  codexTaskStatus.hidden = !taskStatus;
  codexStatus.dataset.state = codex.error ? 'error' : codex.model ? 'ready' : 'loading';
  const fallback = codex.model?.unavailableModel ? ' (' + codex.model.unavailableModel + ' unavailable)' : '';
  const notice = codex.error || (codex.loading ? 'Connecting to Codex…'
    : codex.model ? 'Codex task model · ' + codex.model.name + fallback : '');
  if (codexNotice.textContent !== notice) codexNotice.textContent = notice;
  retry.hidden = !!codex.model || codex.loading || !codex.error;
  chatStatus.hidden = isCodex;
  chatStatus.dataset.state = assessment.error ? 'error' : assessment.chatModel ? 'ready' : 'loading';
  const chatLabel = assessment.error || (assessment.chatModel ? 'Using ChatGPT plan'
    : assessment.connecting ? 'Connecting to ChatGPT…' : 'Connect your ChatGPT account to send messages.');
  if (chatNotice.textContent !== chatLabel) chatNotice.textContent = chatLabel;
  chatConnect.hidden = !!assessment.chatModel;
  chatModelField.hidden = !assessment.chatModel;
  chatModelSelect.disabled = chat.busy || !!pendingSubmission;
  chatConnect.textContent = assessment.connecting ? 'Cancel sign-in' : 'Continue with ChatGPT';
  renderAssessmentSource();
  starters.hidden = !!composer.draft.trim();
  renderAdvice();
}

function renderAssessmentSource() {
  const { enabled, connecting, model, account, error } = assessment;
  const source = enabled ? model || 'ChatGPT' : connecting ? 'Connecting…' : 'Local';
  const label = 'Effort Check · ' + source;
  if (assessmentSource.textContent !== label) assessmentSource.textContent = label;
  const button = enabled ? 'Use local rules' : connecting ? 'Cancel sign-in' : 'Continue with ChatGPT';
  if (assessmentToggle.textContent !== button) assessmentToggle.textContent = button;
  assessmentUsage.hidden = !enabled;
  assessmentModelField.hidden = !enabled;
  for (const input of triggerInputs) input.checked = input.value === composer.assessmentTrigger;
  const notice = error || assessmentMessages[assessmentError] ||
    (enabled ? ['Using ChatGPT plan', account].filter(Boolean).join(' · ') : '');
  if (assessmentStatus.textContent !== notice) assessmentStatus.textContent = notice;
  let modelUsed = '';
  if (enabled && composer.assessmentState === 'checking') modelUsed = 'Checking with ' + assessment.model + '…';
  if (enabled && ['ready', 'noAdvice'].includes(composer.assessmentState)) modelUsed = checkedModelLabel();
  if (assessmentModelUsed.textContent !== modelUsed) assessmentModelUsed.textContent = modelUsed;
}

function checkedModelLabel() {
  if (!assessmentResult) return '';
  const { responseModel, requestedModel, contextTurns } = assessmentResult;
  const model = responseModel === requestedModel.id ? requestedModel.name : responseModel;
  const attribution = model ? 'Checked by ' + model : 'Model used unavailable';
  const request = responseModel !== requestedModel.id ? ' · Requested ' + requestedModel.name : '';
  const context = contextTurns === undefined ? '' : contextTurns === 0 ? ' · Draft only'
    : ' · ' + contextTurns + (contextTurns === 1 ? ' recent turn' : ' recent turns');
  return attribution + request + context;
}

function assessCurrentDraft(context, signal) {
  const trigger = composer.assessmentTrigger;
  if (!assessment.enabled) {
    const advice = assessDraft(context);
    vscode.postMessage({
      type: 'assessmentLocal', mode: context.mode, trigger,
      outcome: advice?.question ? 'clarification' : advice ? 'recommendation' : 'no-suggestion',
    });
    return advice;
  }
  assessmentError = '';
  assessmentResult = undefined;
  renderAssessmentSource();
  if (context.draft.length > 32000 || signal.aborted) return null;
  return new Promise(resolve => {
    const requestId = ++nextRequestId;
    const finish = advice => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      if (pendingAdvice?.requestId === requestId) pendingAdvice = undefined;
      resolve(advice);
    };
    const abort = () => {
      vscode.postMessage({ type: 'assessmentCancel', requestId });
      finish(null);
    };
    const timeout = setTimeout(() => {
      assessmentError = 'timeout';
      vscode.postMessage({ type: 'assessmentCancel', requestId, reason: 'timeout' });
      finish(null);
    }, 50000);
    signal.addEventListener('abort', abort, { once: true });
    pendingAdvice = { requestId, finish };
    vscode.postMessage({ type: 'assessmentRequest', requestId, draft: context.draft, mode: context.mode, trigger });
  });
}

function persist() {
  vscode.setState({
    mode: composer.mode,
    draft: composer.draft,
    selections: { chat: selections.chat },
    codexSelections: selections.codex,
    effortSelection,
    assessmentTriggers,
    conversations: { chat: legacyChatEntries },
  });
}

function renderAdvice() {
  const { advice } = composer;
  const manual = composer.assessmentTrigger === 'manual' && !!composer.draft.trim();
  const checking = composer.assessmentState === 'checking';
  const checked = composer.assessmentState === 'noAdvice';
  const failure = checked ? assessmentMessages[assessmentError] : '';
  const chipHadFocus = document.activeElement === chip;
  chip.hidden = !advice && !manual && !failure && !checking;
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
  chip.title = checked && !assessmentError ? 'No effort suggestion for this draft' : text;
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
  effortModelUsed.textContent = assessment.enabled ? checkedModelLabel() : 'Checked using local rules';
  effortModelUsed.hidden = !effortModelUsed.textContent;
  question.hidden = !openAdvice.question;
  question.textContent = openAdvice.question ?? '';
  clarifyNext.hidden = !openAdvice.question;
  clarifyNext.textContent = composer.assessmentTrigger === 'manual'
    ? 'Edit your draft, then select Check draft again.'
    : 'Edit your draft to check it again.';
  if (openAdvice.effort) {
    for (const [name, value] of [
      ['Purpose', openAdvice.purpose],
      ['Work', openAdvice.work],
      ['Why ' + effortLabels[openAdvice.effort], openAdvice.reason],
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
    const type = activity.kind === 'command' ? 'Command' : 'File change';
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
    const draft = item.querySelector('.turn-draft');
    if (draft.textContent !== entry.draft) draft.textContent = entry.draft;
    item.dataset.status = entry.status ?? '';
    const phase = entry.status === 'completed' && !isCodex ? 'ChatGPT' : turnPhases[entry.status] ?? 'Saved locally';
    const metadata = item.querySelector('.turn-meta');
    const label = phase + ' · ' + (effortLabels[entry.effort] ?? 'Default effort');
    if (metadata.textContent !== label) metadata.textContent = label;
    renderActivity(item.querySelector('.turn-activity'), entry.activities ?? []);
    renderReply(item.querySelector('.turn-reply'), entry.reply ?? '');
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
  const selected = nextMode === 'chat' ? selections.chat
    : selections.codex?.id === model.id ? selections.codex?.effort : undefined;
  composer.setContext(nextMode, model, selected ?? model.defaultEffort);
}

function connect() {
  vscode.postMessage({ type: 'codexConnect' });
}

window.addEventListener('message', ({ data }) => {
  if (data?.type === 'assessmentState') {
    const sourceChanged = data.enabled !== assessment.enabled || data.modelId !== assessment.modelId;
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
    assessment = data;
    assessmentError = '';
    if (chatModelChanged && composer.mode === 'chat') useMode('chat');
    if (sourceChanged) {
      const trigger = assessmentTriggers[data.enabled ? 'chatgpt' : 'local'];
      composer.configureAssessment(trigger, data.enabled ? 1000 : 450);
    } else render();
  } else if (data?.type === 'assessmentResult' && pendingAdvice?.requestId === data.requestId) {
    assessmentError = data.cancelled ? 'cancelled' : data.error ?? '';
    assessmentResult = data.result;
    if (assessmentError === 'usage') assessmentSource.parentElement.open = true;
    pendingAdvice.finish(data.result?.advice ?? null);
    renderAssessmentSource();
  } else if (data?.type === 'codexState') {
    const modelChanged = JSON.stringify(codex.model) !== JSON.stringify(data.model);
    const historyChanged = codex.historyRevision !== data.historyRevision;
    if (!modelChanged) data.model = codex.model;
    codex = data;
    if (composer.mode !== 'codex') return;
    if (modelChanged) useMode('codex');
    else if (assessment.enabled && historyChanged) composer.scheduleAssessment();
    else render();
    renderConversation();
  } else if (data?.type === 'chatState') {
    const historyChanged = chat.historyRevision !== data.historyRevision;
    chat = data;
    if (composer.mode !== 'chat') return;
    if (assessment.enabled && historyChanged) composer.scheduleAssessment();
    else render();
    renderConversation();
  } else if (data?.type === 'submission' && pendingSubmission?.requestId === data.requestId) {
    const submission = pendingSubmission;
    pendingSubmission = undefined;
    if (data.accepted && composer.revision === submission.revision) {
      draftField.value = '';
      composer.submit();
      persist();
      if (document.activeElement === document.body || document.activeElement === send) draftField.focus();
    }
    if (!data.accepted) status.textContent = 'Could not send the message. The draft is still available.';
    render();
  }
});

for (const input of modeInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    const nextMode = input.value;
    useMode(nextMode);
    persist();
    if (nextMode === 'codex') connect();
    else if (!assessment.chatModel) vscode.postMessage({ type: 'chatRestore' });
    renderConversation();
  });
}

draftField.addEventListener('input', () => {
  assessmentError = '';
  composer.edit(draftField.value);
  persist();
});
effortSelect.addEventListener('change', () => {
  composer.select(effortSelect.value);
  if (composer.mode === 'codex') {
    selections.codex = { id: codex.model.id, effort: composer.preferredEffort };
  } else {
    selections.chat = composer.preferredEffort;
  }
  persist();
});
effortSelectionSelect.addEventListener('change', () => {
  effortSelection = effortSelectionSelect.value;
  persist();
  render();
});
for (const input of triggerInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    assessmentTriggers[assessment.enabled ? 'chatgpt' : 'local'] = input.value;
    composer.configureAssessment(input.value);
    persist();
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
composerForm.addEventListener('submit', event => {
  event.preventDefault();
  if (send.disabled || send.hidden) return;
  pendingSubmission = { requestId: ++nextRequestId, revision: composer.revision };
  vscode.postMessage({
    type: composer.mode === 'codex' ? 'codexSend' : 'chatSend',
    requestId: pendingSubmission.requestId,
    draft: composer.draft,
    effort: composer.effort,
  });
  render();
});
newConversation.addEventListener('click', () => {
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
chatModelSelect.addEventListener('change', () => {
  composer.scheduleAssessment();
  vscode.postMessage({ type: 'chatModel', id: chatModelSelect.value });
});
assessmentToggle.addEventListener('click', () => {
  const type = assessment.enabled || assessment.connecting ? 'assessmentDisable' : 'assessmentEnable';
  vscode.postMessage({ type });
});
assessmentUsage.addEventListener('click', () => vscode.postMessage({ type: 'assessmentUsage' }));
assessmentModelSelect.addEventListener('change', () => {
  composer.scheduleAssessment();
  vscode.postMessage({ type: 'assessmentModel', id: assessmentModelSelect.value });
});
vscode.postMessage({ type: 'assessmentSync' });
vscode.postMessage({ type: 'codexSync' });
vscode.postMessage({ type: 'chatSync' });
if (mode === 'codex') connect();
else vscode.postMessage({ type: 'chatRestore' });
