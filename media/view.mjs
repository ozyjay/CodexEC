import { assessDraft, effortLabels } from './assessment.mjs';
import { Composer } from './composer.mjs';

const vscode = acquireVsCodeApi();
const chatModel = { efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' };
const disconnectedModel = { efforts: [], defaultEffort: '' };
const turnPhases = { inProgress: 'Running', interrupted: 'Stopped', failed: 'Failed', completed: 'Codex' };
const saved = vscode.getState() ?? {};
const mode = saved.mode === 'codex' ? 'codex' : 'chat';
const selections = { chat: saved.selections?.chat, codex: saved.codexSelections };
let chatEntries = saved.conversations?.chat ?? [];
let codex = { model: null, entries: [], loading: true, busy: false, stopping: false, error: '' };
let pendingCodex;
let nextRequestId = 0;

const composerForm = document.querySelector('#composer');
const draftField = document.querySelector('#draft');
const effortSelect = document.querySelector('#effort');
const chip = document.querySelector('#effort-check');
const details = document.querySelector('#effort-details');
const summary = document.querySelector('#effort-summary');
const question = document.querySelector('#effort-question');
const apply = document.querySelector('#apply-effort');
const send = document.querySelector('#send');
const stop = document.querySelector('#stop');
const status = document.querySelector('#status');
const codexStatus = document.querySelector('#codex-status');
const codexNotice = document.querySelector('#codex-notice');
const retry = document.querySelector('#codex-retry');
const newConversation = document.querySelector('#new-conversation');
const conversation = document.querySelector('#conversation');
const turns = document.querySelector('#turns');
const welcome = document.querySelector('#welcome');
const welcomeTitle = document.querySelector('#welcome-title');
const welcomeDescription = document.querySelector('#welcome-description');
const modeInputs = document.querySelectorAll('input[name="mode"]');
let openAdvice = null;
let renderedModel;

const composer = new Composer({
  mode,
  model: mode === 'chat' ? chatModel : disconnectedModel,
  assess: assessDraft,
  onChange: render,
});
if (mode === 'chat') composer.select(selections.chat);
draftField.value = typeof saved.draft === 'string' ? saved.draft : '';
composer.edit(draftField.value);
renderConversation();

function render() {
  const isCodex = composer.mode === 'codex';
  for (const input of modeInputs) input.checked = input.value === composer.mode;
  if (renderedModel !== composer.model) {
    effortSelect.replaceChildren(
      ...composer.model.efforts.map(effort => new Option(effortLabels[effort], effort)),
    );
    renderedModel = composer.model;
  }
  effortSelect.value = composer.effort;
  effortSelect.disabled = !composer.model.efforts.length;
  draftField.placeholder = isCodex ? 'Describe the workspace task…' : 'Ask a question or draft an idea…';
  send.disabled = !composer.draft.trim() || (isCodex && (!codex.model || codex.busy || !!pendingCodex));
  send.hidden = isCodex && codex.busy;
  const sendLabel = isCodex ? 'Send to Codex' : 'Submit locally';
  send.title = sendLabel;
  send.setAttribute('aria-label', sendLabel);
  stop.hidden = !send.hidden;
  stop.disabled = codex.stopping;
  newConversation.disabled = isCodex && (codex.busy || !!pendingCodex);
  codexStatus.hidden = !isCodex;
  const notice = codex.error || (codex.loading ? 'Connecting to Codex…' : codex.model?.name ?? '');
  if (codexNotice.textContent !== notice) codexNotice.textContent = notice;
  retry.hidden = !!codex.model || codex.loading || !codex.error;
  renderAdvice();
}

function persist() {
  vscode.setState({
    mode: composer.mode,
    draft: composer.draft,
    selections: { chat: selections.chat },
    codexSelections: selections.codex,
    conversations: { chat: chatEntries },
  });
}

function renderAdvice() {
  const { advice } = composer;
  const chipHadFocus = document.activeElement === chip;
  chip.hidden = !advice;
  if (advice) {
    const label = effortLabels[advice.effort];
    chip.textContent = advice.question
      ? 'Clarify goal'
      : advice.effort === composer.effort ? label + ' fits' : 'Suggest ' + label;
    chip.title = chip.textContent;
  }
  if (openAdvice && openAdvice !== advice) closeAdvice(false);
  if (openAdvice) apply.hidden = !advice.effort || advice.effort === composer.effort;
  if (!advice && chipHadFocus) draftField.focus();
}

function openDetails() {
  openAdvice = composer.advice;
  if (!openAdvice) return;
  summary.replaceChildren();
  question.hidden = !openAdvice.question;
  question.textContent = openAdvice.question ?? '';
  if (openAdvice.effort) {
    for (const [name, value] of [
      ['Purpose', openAdvice.purpose],
      ['Work', openAdvice.work],
      ['Why ' + effortLabels[openAdvice.effort], openAdvice.reason],
    ]) {
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      term.textContent = name;
      description.textContent = value;
      summary.append(term, description);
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

function renderConversation() {
  const isCodex = composer.mode === 'codex';
  const entries = isCodex ? codex.entries : chatEntries;
  const atEnd = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 32;
  welcome.hidden = entries.length > 0;
  welcomeTitle.textContent = isCodex ? 'Start a workspace task' : 'Start a conversation';
  welcomeDescription.textContent = isCodex
    ? 'Send a task to the Codex App Server.'
    : 'Try Effort Check as you write. Chat submissions stay local in this preview.';
  turns.replaceChildren();
  for (const entry of entries) {
    const item = document.createElement('li');
    const metadata = document.createElement('p');
    const message = document.createElement('p');
    metadata.className = 'turn-meta';
    metadata.textContent = (isCodex ? turnPhases[entry.status] : 'Submitted locally') + ' · ' + effortLabels[entry.effort];
    message.className = 'turn-text';
    message.textContent = entry.draft;
    item.append(metadata, message);
    if (entry.reply) {
      const reply = document.createElement('p');
      reply.className = 'turn-text turn-reply';
      reply.textContent = entry.reply;
      item.append(reply);
    }
    if (entry.error) {
      const error = document.createElement('p');
      error.className = 'turn-error';
      error.textContent = entry.error;
      item.append(error);
    }
    turns.append(item);
  }
  if (atEnd) conversation.scrollTop = conversation.scrollHeight;
}

function useMode(nextMode) {
  const model = nextMode === 'chat' ? chatModel : codex.model ?? disconnectedModel;
  const selected = nextMode === 'chat' ? selections.chat
    : selections.codex?.id === model.id ? selections.codex?.effort : undefined;
  composer.setContext(nextMode, model, selected ?? model.defaultEffort);
}

function connect() {
  vscode.postMessage({ type: 'codexConnect' });
}

window.addEventListener('message', ({ data }) => {
  if (data?.type === 'codexState') {
    const modelChanged = JSON.stringify(codex.model) !== JSON.stringify(data.model);
    if (!modelChanged) data.model = codex.model;
    codex = data;
    if (composer.mode !== 'codex') return;
    if (modelChanged) useMode('codex');
    else render();
    renderConversation();
  } else if (data?.type === 'codexSubmission' && pendingCodex?.requestId === data.requestId) {
    const submission = pendingCodex;
    pendingCodex = undefined;
    if (data.accepted && composer.mode === 'codex' && composer.revision === submission.revision) {
      draftField.value = '';
      composer.submit();
      persist();
    }
    if (!data.accepted) status.textContent = 'Codex did not accept the task. The draft is still available.';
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
    renderConversation();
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
chip.addEventListener('click', () => openAdvice ? closeAdvice(false) : openDetails());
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
  if (composer.mode === 'codex') {
    pendingCodex = { requestId: ++nextRequestId, revision: composer.revision };
    vscode.postMessage({
      type: 'codexSend',
      requestId: pendingCodex.requestId,
      draft: composer.draft,
      effort: composer.effort,
    });
    render();
    return;
  }
  const turn = composer.submit();
  if (!turn) return;
  chatEntries.push(turn);
  draftField.value = '';
  draftField.focus();
  persist();
  renderConversation();
  status.textContent = 'Submitted locally with ' + effortLabels[turn.effort] + ' effort.';
});
newConversation.addEventListener('click', () => {
  if (composer.mode === 'codex') vscode.postMessage({ type: 'codexNew' });
  else chatEntries = [];
  draftField.value = '';
  composer.select(composer.preferredEffort);
  composer.edit('');
  persist();
  renderConversation();
  draftField.focus();
  status.textContent = 'New conversation started.';
});
retry.addEventListener('click', connect);
stop.addEventListener('click', () => vscode.postMessage({ type: 'codexStop' }));
vscode.postMessage({ type: 'codexSync' });
if (mode === 'codex') connect();
