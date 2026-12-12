import { assessDraft, chatPreviewModel, effortLabels } from './assessment.mjs';
import { Composer } from './composer.mjs';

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
const assessmentTriggers = { local: 'automatic', chatgpt: 'manual', ...saved.assessmentTriggers };
let chatEntries = saved.conversations?.chat ?? [];
let codex = { model: null, entries: [], loading: true, busy: false, stopping: false, error: '' };
let pendingCodex;
let nextRequestId = 0;
let assessment = { enabled: false, connecting: false, model: '', account: '', error: '' };
let pendingAdvice;
let assessmentError = '';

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
const assessmentSource = document.querySelector('#assessment-source');
const assessmentStatus = document.querySelector('#assessment-status');
const assessmentToggle = document.querySelector('#assessment-toggle');
const assessmentUsage = document.querySelector('#assessment-usage');
const triggerInputs = document.querySelectorAll('input[name="assessment-trigger"]');
const checkStatus = document.querySelector('#effort-check-status');
const newConversation = document.querySelector('#new-conversation');
const conversation = document.querySelector('#conversation');
const turns = document.querySelector('#turns');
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

const composer = new Composer({
  mode,
  model: mode === 'chat' ? chatPreviewModel : disconnectedModel,
  assess: assessCurrentDraft,
  onChange: render,
  trigger: assessmentTriggers.local,
});
if (mode === 'chat') composer.select(selections.chat);
draftField.value = typeof saved.draft === 'string' ? saved.draft : '';
composer.edit(draftField.value);
renderConversation();

function render() {
  const isCodex = composer.mode === 'codex';
  for (const input of modeInputs) input.checked = input.value === composer.mode;
  if (renderedModel !== composer.model) {
    const options = composer.model.efforts.map(effort => new Option(effortLabels[effort], effort));
    if (isCodex && codex.model && !options.length) options.push(new Option('Default', ''));
    effortSelect.replaceChildren(...options);
    renderedModel = composer.model;
  }
  effortSelect.value = composer.effort;
  effortSelect.disabled = !composer.model.efforts.length;
  effortSelect.title = codex.model && isCodex && effortSelect.disabled
    ? 'Uses the Codex default for this model'
    : 'Thinking effort';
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
  codexStatus.dataset.state = codex.error ? 'error' : codex.model ? 'ready' : 'loading';
  const notice = codex.error || (codex.loading ? 'Connecting to Codex…' : codex.model?.name ?? '');
  if (codexNotice.textContent !== notice) codexNotice.textContent = notice;
  retry.hidden = !!codex.model || codex.loading || !codex.error;
  renderAssessmentSource();
  starters.hidden = !!composer.draft.trim();
  renderAdvice();
}

function renderAssessmentSource() {
  const { enabled, connecting, model, account, error } = assessment;
  const source = enabled ? 'ChatGPT' : connecting ? 'Connecting…' : 'Local';
  const label = 'Effort Check · ' + source;
  if (assessmentSource.textContent !== label) assessmentSource.textContent = label;
  const button = enabled ? 'Use local rules' : connecting ? 'Cancel sign-in' : 'Continue with ChatGPT';
  if (assessmentToggle.textContent !== button) assessmentToggle.textContent = button;
  assessmentUsage.hidden = !enabled;
  for (const input of triggerInputs) input.checked = input.value === composer.assessmentTrigger;
  const messages = {
    usage: 'ChatGPT plan usage is unavailable. Check your ChatGPT usage settings.',
    unavailable: 'ChatGPT could not assess the draft. You can continue with your current effort.',
  };
  const notice = error || messages[assessmentError] ||
    (enabled ? ['Using ChatGPT plan', model, account].filter(Boolean).join(' · ') : '');
  if (assessmentStatus.textContent !== notice) assessmentStatus.textContent = notice;
}

function assessCurrentDraft(context, signal) {
  if (!assessment.enabled) return assessDraft(context);
  assessmentError = '';
  renderAssessmentSource();
  if (context.draft.length > 32000 || signal.aborted) return null;
  return new Promise(resolve => {
    const requestId = ++nextRequestId;
    const finish = advice => {
      signal.removeEventListener('abort', abort);
      if (pendingAdvice?.requestId === requestId) pendingAdvice = undefined;
      resolve(advice);
    };
    const abort = () => {
      vscode.postMessage({ type: 'assessmentCancel', requestId });
      finish(null);
    };
    signal.addEventListener('abort', abort, { once: true });
    pendingAdvice = { requestId, finish };
    vscode.postMessage({ type: 'assessmentRequest', requestId, draft: context.draft, mode: context.mode });
  });
}

function persist() {
  vscode.setState({
    mode: composer.mode,
    draft: composer.draft,
    selections: { chat: selections.chat },
    codexSelections: selections.codex,
    assessmentTriggers,
    conversations: { chat: chatEntries },
  });
}

function renderAdvice() {
  const { advice } = composer;
  const manual = composer.assessmentTrigger === 'manual' && !!composer.draft.trim();
  const checking = manual && composer.assessmentState === 'checking';
  const checked = manual && composer.assessmentState === 'noAdvice';
  const chipHadFocus = document.activeElement === chip;
  chip.hidden = !advice && !manual;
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
  } else if (checked) {
    text = 'Check again';
    announcement = assessmentError ? 'Effort Check could not check the draft.' : 'No effort suggestion for this draft.';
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
  const statusText = manual ? announcement : '';
  if (checkStatus.textContent !== statusText) checkStatus.textContent = statusText;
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
  const entries = isCodex ? codex.entries : chatEntries;
  const atEnd = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 32;
  const modeChanged = renderedMode !== composer.mode;
  welcome.hidden = entries.length > 0;
  if (modeChanged) {
    renderedMode = composer.mode;
    welcomeIcon.dataset.mode = renderedMode;
    welcomeTitle.textContent = isCodex ? 'Start a workspace task' : 'Start a conversation';
    welcomeDescription.textContent = isCodex
      ? 'Ask about the codebase or describe a change to make.'
      : 'Try Effort Check as you draft. Chat submissions stay local in this preview.';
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

  if (modeChanged || turns.children.length > entries.length) turns.replaceChildren();
  for (const [index, entry] of entries.entries()) {
    let item = turns.children[index];
    if (!item) {
      item = turnTemplate.content.firstElementChild.cloneNode(true);
      item.querySelector('.turn-draft').textContent = entry.draft;
      turns.append(item);
    }
    item.dataset.status = entry.status ?? '';
    const phase = isCodex ? turnPhases[entry.status] : 'Submitted locally';
    const metadata = item.querySelector('.turn-meta');
    const label = phase + ' · ' + (effortLabels[entry.effort] ?? 'Default effort');
    if (metadata.textContent !== label) metadata.textContent = label;
    renderActivity(item.querySelector('.turn-activity'), entry.activities ?? []);
    const reply = item.querySelector('.turn-reply');
    if (reply.textContent !== (entry.reply ?? '')) reply.textContent = entry.reply ?? '';
    reply.hidden = !entry.reply;
    const error = item.querySelector('.turn-error');
    if (error.textContent !== (entry.error ?? '')) error.textContent = entry.error ?? '';
    error.hidden = !entry.error;
  }
  if (modeChanged || atEnd) conversation.scrollTop = conversation.scrollHeight;
}

function useMode(nextMode) {
  const model = nextMode === 'chat' ? chatPreviewModel : codex.model ?? disconnectedModel;
  const selected = nextMode === 'chat' ? selections.chat
    : selections.codex?.id === model.id ? selections.codex?.effort : undefined;
  composer.setContext(nextMode, model, selected ?? model.defaultEffort);
}

function connect() {
  vscode.postMessage({ type: 'codexConnect' });
}

window.addEventListener('message', ({ data }) => {
  if (data?.type === 'assessmentState') {
    const sourceChanged = data.enabled !== assessment.enabled || data.model !== assessment.model;
    assessment = data;
    assessmentError = '';
    if (sourceChanged) {
      const trigger = assessmentTriggers[data.enabled ? 'chatgpt' : 'local'];
      composer.configureAssessment(trigger, data.enabled ? 1000 : 450);
    } else renderAssessmentSource();
  } else if (data?.type === 'assessmentResult' && pendingAdvice?.requestId === data.requestId) {
    assessmentError = data.error ?? '';
    if (assessmentError === 'usage') assessmentSource.parentElement.open = true;
    pendingAdvice.finish(data.advice ?? null);
    renderAssessmentSource();
  } else if (data?.type === 'codexState') {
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
  else if (composer.assessmentTrigger === 'manual') void composer.checkDraft();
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
assessmentToggle.addEventListener('click', () => {
  const type = assessment.enabled || assessment.connecting ? 'assessmentDisable' : 'assessmentEnable';
  vscode.postMessage({ type });
});
assessmentUsage.addEventListener('click', () => vscode.postMessage({ type: 'assessmentUsage' }));
vscode.postMessage({ type: 'assessmentSync' });
vscode.postMessage({ type: 'codexSync' });
if (mode === 'codex') connect();
