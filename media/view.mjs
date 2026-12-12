import { assessDraft, effortLabels } from './assessment.mjs';
import { Composer } from './composer.mjs';

const vscode = acquireVsCodeApi();
const previewModels = {
  chat: { efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' },
  codex: { efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'medium' },
};
const saved = vscode.getState() ?? {};
const mode = saved.mode === 'codex' ? 'codex' : 'chat';
const selections = { ...saved.selections };
const conversations = {
  chat: saved.conversations?.chat ?? [],
  codex: saved.conversations?.codex ?? [],
};

const composerForm = document.querySelector('#composer');
const draftField = document.querySelector('#draft');
const effortSelect = document.querySelector('#effort');
const chip = document.querySelector('#effort-check');
const details = document.querySelector('#effort-details');
const summary = document.querySelector('#effort-summary');
const question = document.querySelector('#effort-question');
const apply = document.querySelector('#apply-effort');
const send = document.querySelector('#send');
const status = document.querySelector('#status');
const conversation = document.querySelector('#conversation');
const turns = document.querySelector('#turns');
const welcome = document.querySelector('#welcome');
const welcomeTitle = document.querySelector('#welcome-title');
const modeInputs = document.querySelectorAll('input[name="mode"]');
let openAdvice = null;
let renderedModel;

const composer = new Composer({
  mode,
  model: previewModels[mode],
  assess: assessDraft,
  onChange: render,
});
composer.select(selections[mode]);
draftField.value = typeof saved.draft === 'string' ? saved.draft : '';
composer.edit(draftField.value);
renderConversation();

function render() {
  for (const input of modeInputs) input.checked = input.value === composer.mode;
  if (renderedModel !== composer.model) {
    effortSelect.replaceChildren(
      ...composer.model.efforts.map(effort => new Option(effortLabels[effort], effort)),
    );
    renderedModel = composer.model;
  }
  effortSelect.value = composer.effort;
  draftField.placeholder = composer.mode === 'chat'
    ? 'Ask a question or draft an idea…'
    : 'Describe the workspace task…';
  send.disabled = !composer.draft.trim();
  renderAdvice();
  selections[composer.mode] = composer.effort;
  vscode.setState({ mode: composer.mode, draft: composer.draft, selections, conversations });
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
  const entries = conversations[composer.mode];
  welcome.hidden = entries.length > 0;
  welcomeTitle.textContent = composer.mode === 'chat'
    ? 'Start a conversation'
    : 'Start a workspace task';
  turns.replaceChildren();
  for (const entry of entries) {
    const item = document.createElement('li');
    const metadata = document.createElement('p');
    const message = document.createElement('p');
    metadata.className = 'turn-meta';
    metadata.textContent = 'Submitted locally · ' + effortLabels[entry.effort];
    message.className = 'turn-text';
    message.textContent = entry.draft;
    item.append(metadata, message);
    turns.append(item);
  }
  conversation.scrollTop = conversation.scrollHeight;
}

for (const input of modeInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    const nextMode = input.value;
    const model = previewModels[nextMode];
    composer.setContext(nextMode, model, selections[nextMode] ?? model.defaultEffort);
    renderConversation();
  });
}

draftField.addEventListener('input', () => composer.edit(draftField.value));
effortSelect.addEventListener('change', () => composer.select(effortSelect.value));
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
  const turn = composer.submit();
  if (!turn) return;
  conversations[turn.mode].push(turn);
  draftField.value = '';
  draftField.focus();
  render();
  renderConversation();
  status.textContent = 'Submitted locally with ' + effortLabels[turn.effort] + ' effort.';
});
document.querySelector('#new-conversation').addEventListener('click', () => {
  conversations[composer.mode] = [];
  draftField.value = '';
  composer.edit('');
  renderConversation();
  draftField.focus();
  status.textContent = 'New conversation started.';
});
