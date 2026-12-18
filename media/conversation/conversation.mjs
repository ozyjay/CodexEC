import { byId } from '../sidebar.mjs';
import { effortLabels } from '../assessment/assessment.mjs';
import { renderReply } from './reply-markdown.mjs';

const turnPhases = { unknown:'Outcome unknown', inProgress: 'Running', interrupted: 'Stopped', failed: 'Failed' };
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

export function createConversation({composer, handover, research, draftField, persist, isPending, post}) {
  const conversation = byId('conversation');
  const turns = byId('turns');
  const other = byId('other-conversation');
  const otherTurns = byId('other-turns');
  byId('panes').addEventListener('click', event => {
    const link = /** @type {HTMLAnchorElement} */ (/** @type {Element} */ (event.target).closest('a[data-workspace-file]'));
    if (!link) return;
    event.preventDefault();
    post({ type: 'openWorkspaceFile', path: link.dataset.workspaceFile });
  });
  const turnTemplate = byId('turn-template');
  const welcome = byId('welcome');
  const welcomeIcon = byId('welcome-icon');
  const welcomeTitle = byId('welcome-title');
  const welcomeDescription = byId('welcome-description');
  const starters = byId('starters');
  // A conversation can move between panes. Keep its reading position with the mode.
  const positions = new Map();
  function followPane(pane, list, button) {
    let position;
    function follow() {
      if (position?.following && pane.clientHeight) pane.scrollTop = pane.scrollHeight;
    }
    pane.addEventListener('scroll', () => {
      if (!position || !pane.clientHeight) return;
      position.top = pane.scrollTop;
      position.following = pane.scrollHeight - pane.clientHeight - pane.scrollTop <= 2;
      button.hidden = position.following;
    });
    button.onclick = () => {
      position.following = true;
      button.hidden = true;
      pane.focus({preventScroll:true});
      follow();
    };
    // Streaming, diagrams and resizing the composer can all move the bottom.
    if (window.ResizeObserver) {
      const observer = new window.ResizeObserver(follow);
      observer.observe(list);
      observer.observe(pane);
    }
    return (mode, revision) => {
      if (!mode) {
        position = undefined;
        return;
      }
      let next = positions.get(mode);
      if (!next || next.revision !== revision) {
        next = {revision, following:true, top:0};
        positions.set(mode, next);
      }
      if (position !== next && !next.following) pane.scrollTop = next.top;
      position = next;
      button.hidden = position.following;
      button.setAttribute('aria-label', 'Resume auto-scroll in ' + (mode === 'chat' ? 'Guide' : 'Work'));
      follow();
    };
  }
  const followActive = followPane(conversation, turns, byId('follow-active'));
  const followOther = followPane(other, otherTurns, byId('follow-other'));
  let renderedMode;
  let renderedConversation, otherRevision;

  function updateControls() {
    for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ (turns.querySelectorAll('.restore-draft:not([hidden])'))) {
      button.disabled = !!composer.draft.trim() || !!isPending();
    }
    starters.hidden = !!composer.draft.trim();
  }

  function renderConversation({chat, codex, legacyChatEntries, split}) {
    const isCodex = composer.mode === 'codex';
    const session = isCodex ? codex : chat;
    const entries = isCodex ? session.entries : [...legacyChatEntries, ...session.entries];
    const activeName = isCodex ? 'Work' : 'Guide';
    const otherName = isCodex ? 'Guide' : 'Work';
    byId('other-pane').hidden = byId('active-title').hidden = byId('send-target').hidden = !split;
    byId('panes').dataset.mode = composer.mode;
    byId('active-title').textContent = activeName;
    byId('send-target').textContent = 'Send to ' + activeName;
    byId('switch-pane').textContent = otherName + ' · Switch here';
    other.setAttribute('aria-label', otherName + ' conversation');
    conversation.setAttribute('aria-label', activeName + ' conversation');
    const modeChanged = renderedMode !== composer.mode;
    const conversationChanged = modeChanged || renderedConversation !== session.conversationRevision;
    renderedConversation = session.conversationRevision;
    welcome.hidden = entries.length > 0;
    if (modeChanged) {
      renderedMode = composer.mode;
      welcomeIcon.dataset.mode = renderedMode;
      welcomeTitle.textContent = isCodex ? 'Work with Cona' : 'Ask Cona';
      welcomeDescription.textContent = isCodex
        ? 'Ask about your codebase or describe a change for Codex to make.'
        : 'Discuss an idea, research a question or plan a change.';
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

    renderTurns(turns, entries, isCodex, conversationChanged, true);
    followActive(composer.mode, renderedConversation);
    if (!split) {
      followOther(undefined, undefined);
      otherTurns.replaceChildren();
      otherRevision = undefined;
      return;
    }
    const background = isCodex ? chat : codex;
    const history = isCodex ? [...legacyChatEntries, ...chat.entries] : codex.entries;
    const changed = modeChanged || background.conversationRevision !== otherRevision || !otherTurns.children.length;
    otherRevision = background.conversationRevision;
    byId('other-empty').hidden = history.length > 0;
    renderTurns(otherTurns, history, !isCodex, changed, false);
    followOther(isCodex ? 'chat' : 'codex', otherRevision);

    function renderTurns(turns, entries, isCodex, changed, active) {
      const latestProposal = active && !isCodex ? entries.findLastIndex(e => e.proposal && e.status === 'completed') : -1;
      if (changed || turns.children.length > entries.length) turns.replaceChildren();
      for (const [index, entry] of entries.entries()) {
        let item = /** @type {HTMLElement} */ (turns.children[index]);
        if (!item) {
          item = /** @type {HTMLElement} */ (/** @type {HTMLElement} */ (turnTemplate.content.firstElementChild).cloneNode(true));
          turns.append(item);
        }
        if (active) handover.turn(item, entry, index - (isCodex ? 0 : legacyChatEntries.length));
        const draft = /** @type {HTMLElement} */ (item.querySelector('.turn-draft'));
        const display = entry.reviewTask ? 'Automatic review · ' + entry.draft : entry.draft;
        if (draft.textContent !== display) draft.textContent = display;
        item.dataset.status = entry.status ?? '';
        const phase = entry.status === 'completed' ? (entry.ollama ? 'Cona · Ollama · ' + entry.ollama : isCodex ? 'Cona · Codex' : 'Cona · ChatGPT')
          : turnPhases[entry.status] ?? 'Saved locally';
        const metadata = /** @type {HTMLElement} */ (item.querySelector('.turn-meta'));
        const label = phase + ' · ' + (effortLabels[entry.effort] ?? 'Default effort') + (entry.fallback ? ' · Fallback effort' : '');
        if (metadata.textContent !== label) metadata.textContent = label;
        renderActivity(item.querySelector('.turn-activity'), entry.activities ?? []);
        renderReply(item.querySelector('.turn-reply'), entry.reviewTask && entry.status === 'inProgress' ? 'Reviewing progress…' : entry.reply ?? '', entry.status === 'inProgress');
        if (active && !isCodex) research.result(item.querySelector('.research-result'), entry, index - legacyChatEntries.length, chat, codex, index === latestProposal);
        const error = /** @type {HTMLElement} */ (item.querySelector('.turn-error'));
        if (error.textContent !== (entry.error ?? '')) error.textContent = entry.error ?? '';
        error.hidden = !entry.error;
        if (!active) continue;
        const restore = /** @type {HTMLButtonElement} */ (item.querySelector('.restore-draft'));
        restore.hidden = !isCodex || entry.status !== 'failed';
        restore.disabled = !!composer.draft.trim() || !!isPending();
        restore.onclick = restore.hidden ? null : () => {
          if (composer.draft.trim() || isPending()) return;
          draftField.value = entry.draft;
          draftField.focus();
          composer.edit(entry.draft);
          persist();
        };
      }
    }
  }

  return {renderConversation, updateControls};
}
