import { HandoverView } from './handover.mjs';
import { AssessmentController } from './assessment-controller.mjs';
import { effortLabels } from './assessment.mjs';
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
  'too-long': 'Draft exceeds the 32,000-character limit for ChatGPT Effort Check. Shorten it to check, or send with your current effort.',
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
let changingCodexModel = false;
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

const handover = new HandoverView({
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
  invalidate: () => composer.scheduleAssessment(),
});

const composer = new Composer({
  mode,
  model: disconnectedModel,
  assess: (context, signal) => checks.assess(context, signal, composer.assessmentTrigger, assessment.enabled, handover.attachment),
  onChange: render,
  trigger: assessmentTriggers.local,
});
draftField.value = typeof saved.draft === 'string' ? saved.draft : '';
composer.edit(draftField.value);
renderConversation();

function render() {
  handover.render(composer.mode, assessment.chatModel, chat.busy || codex.busy, !!pendingSubmission);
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
  send.disabled = !composer.draft.trim() || !model || session.busy || !!pendingSubmission ||
    (isCodex && changingCodexModel);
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
  chatStatus.dataset.state = assessment.error ? 'error' : assessment.chatModel ? 'ready' : 'loading';
  const chatLabel = assessment.error || (assessment.chatModel ? 'Using ChatGPT plan'
    : assessment.connecting ? 'Connecting to ChatGPT…' : 'Connect your ChatGPT account to send messages.');
  if (chatNotice.textContent !== chatLabel) chatNotice.textContent = chatLabel;
  chatConnect.hidden = !!assessment.chatModel;
  document.querySelector('#chat-usage').hidden = !assessment.chatModel;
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
  const notice = error || (composer.assessmentState === 'noAdvice' && assessmentMessages[checks.error]) ||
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
  const failure = checked ? assessmentMessages[checks.error] : '';
  const chipHadFocus = document.activeElement === chip;
  chip.hidden = (checked && checks.error === 'too-long') || (!advice && !manual && !failure && !checking);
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
  if (data?.type === 'clearLegacyHistory') {
    legacyChatEntries = [];
    persist();
    renderConversation();
  } else if (data?.type?.startsWith('handover')) {
    handover.receive(data);
    render();
  } else if (data?.type === 'assessmentState') {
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
    if (chatModelChanged && composer.mode === 'chat') useMode('chat');
    if (sourceChanged) {
      const trigger = assessmentTriggers[data.enabled ? 'chatgpt' : 'local'];
      composer.configureAssessment(trigger, data.enabled ? 1000 : 450);
    } else render();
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
    if (composer.mode !== 'codex') return render();
    if (modelChanged) useMode('codex');
    else if (assessment.enabled && historyChanged) composer.scheduleAssessment();
    else render();
    renderConversation();
  } else if (data?.type === 'chatState') {
    const historyChanged = chat.historyRevision !== data.historyRevision;
    chat = data;
    if (composer.mode !== 'chat') return render();
    if (assessment.enabled && historyChanged) composer.scheduleAssessment();
    else render();
    renderConversation();
  } else if (data?.type === 'submission' && pendingSubmission?.requestId === data.requestId) {
    const submission = pendingSubmission;
    pendingSubmission = undefined;
    if (data.accepted) {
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
  pendingSubmission = { requestId: ++nextRequestId, attachmentId: handover.attachment?.id, ...composer.prepareSubmission() };
  const { turn, requestId } = pendingSubmission;
  vscode.postMessage({
    type: turn.mode === 'codex' ? 'codexSend' : 'chatSend',
    ...(pendingSubmission.attachmentId && { attachmentId: pendingSubmission.attachmentId }),
    ...(turn.mode === 'codex' ? { modelId: composer.model.id } : {}),
    requestId,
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
  composer.scheduleAssessment();
  vscode.postMessage({ type: 'chatModel', id: chatModelSelect.value });
});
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
handover.request('sync');
vscode.postMessage({ type: 'assessmentSync' });
vscode.postMessage({ type: 'codexSync' });
vscode.postMessage({ type: 'chatSync' });
if (mode === 'codex') connect();
else vscode.postMessage({ type: 'chatRestore' });
