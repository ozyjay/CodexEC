import {byId as el} from './sidebar.mjs';
import {effortLabels} from './assessment.mjs';

const stages = {working:'Working',waiting:'Waiting for Guide',checking:'Preparing review',
  reviewing:'Reviewing',approval:'Awaiting approval',paused:'Paused',complete:'Complete'};

export function workflowControls(post, assessment, preferences, update, invalidateTask) {
  const fields = el('flow-fields'), goal = el('flow-goal'), adaptive = el('flow-adaptive');
  const effort = el('flow-effort'), toggle = el('automate'), dialog = el('flow-dialog');
  const pending = el('plan-pending'), notes = el('plan-notes'), panel = el('plan');
  let state, version, editing;
  function remaining() {
    return pending.value.split(/\r?\n/).map(line => line.trim())
      .filter(line => line && !/^[-*] \[x\]/i.test(line))
      .map(line => line.replace(/^(?:[-*]\s+(?:\[ \]\s*)?|\d+[.)]\s+)/,'').trim());
  }
  function planError() {
    const lines = remaining();
    if (!lines.length && (editing?.plan || notes.value.trim() || pending.value.trim())) return 'Enter a remaining milestone.';
    if (lines.length + (editing?.plan?.completed.length ?? 0) > 30 || lines.some(line => !line || line.length > 300))
      return 'Use up to 30 milestones of 1–300 characters each.';
    return '';
  }
  const action = (action, config) => post({type:'workflow',action,id:state.workflow.id,config});
  const config = () => ({version, goal:goal.value.trim(),adaptive:adaptive.checked,effort:effort.value,
    ...(editing?.plan && {planTask:editing.task}),
    ...(remaining().length && {plan:{pending:remaining(),notes:notes.value.trim()}})});
  const valid = () => version === state?.version && !!state?.env.model && !!goal.value.trim() && !planError();

  const current = () => toggle.checked && !planError() ? remaining()[0] : undefined;
  let lastMilestone;
  function refresh() {
    const step = current();
    if (lastMilestone !== step) {
      lastMilestone = step;
      invalidateTask();
    }
    fields.hidden = !dialog.open && !toggle.checked;
    effort.setAttribute('aria-label', adaptive.checked ? 'Fallback effort' : 'Guide review effort');
    el('flow-effort-label').textContent = adaptive.checked ? 'Fallback effort' : 'Guide review effort';
    el('plan-warning').textContent = planError();
    el('plan-count').textContent = remaining().length ? '· ' + remaining().length + ' remaining' : '· Optional';
    const env = state?.env;
    if (env) {
      el('flow-access').textContent = [env.local ? 'Ollama' : 'ChatGPT · Uses your plan',env.model,
        env.web && 'Web search',env.files && 'Workspace reads',env.skills && 'Repository skills'].filter(Boolean).join(' · ');
      el('flow-check-info').textContent = adaptive.checked ?
        'Automatic review checks use ' + [env.checker,env.checkModel].filter(Boolean).join(' · ') +
        ' with the goal, current milestone, instructions, result and recent conversation excerpts. Model checks may use your plan.' : '';
    }
    el('flow-resume').disabled = !valid();
    update();
  }

  function setup(w, initial, proposal = '') {
    editing = w;
    const suggested = proposal.split(/\r?\n/).filter(line => /^\s*[-*] \[ \] +/.test(line));
    pending.value = w?.plan?.pending.join('\n') ?? (suggested.length > 1 ? suggested.join('\n') : '');
    notes.value = w?.plan?.notes ?? '';
    el('plan-editor').open = !!pending.value;
    version = state?.version;
    const model = assessment().chatModel;
    const levels = model?.efforts?.length ? model.efforts : [''];
    effort.replaceChildren(...levels.map(e => new Option(effortLabels[e] || 'Model default',e)));
    const selected = w?.effort ?? preferences.chat;
    effort.value = levels.includes(selected) ? selected : model?.defaultEffort ?? levels[0];
    goal.value = w?.goal ?? (/^(?:okay|ok|great|fantastic|thanks|what.?s next|go ahead|continue|do it)\b.{0,32}$/i.test(initial.trim()) ? '' : initial.slice(0,4000));
    adaptive.checked = !!w?.adaptive;
    refresh();
  }

  function edit() {
    if (state.workflow.stage !== 'paused') action('pause');
    el('flow-edit-fields').append(fields);
    dialog.showModal();
    setup(state.workflow,'');
    goal.focus();
  }
  el('flow-edit').onclick = edit;
  el('flow-pause').onclick = () => state.workflow.stage === 'paused' ? edit() : action('pause');
  el('flow-end').onclick = () => action('end');
  el('flow-cancel').onclick = () => dialog.close();
  el('flow-resume').onclick = () => {
    if (valid()) { action('resume',config()); dialog.close(); }
  };
  dialog.onclose = () => { el('automation').append(fields); fields.hidden = true; };
  el('plan-export').onclick = () => action('export');
  el('plan-draft').onclick = () => {
    const draft = el('draft'), step = state?.workflow?.plan?.pending[0];
    if (draft.value || !step) return;
    draft.value = step;
    draft.dispatchEvent(new window.Event('input'));
    draft.focus();
  };
  toggle.onchange = adaptive.onchange = goal.oninput = pending.oninput = notes.oninput = refresh;
  function renderPlan(w) {
    const plan = w?.plan;
    if (panel.dataset.workflow !== w?.id) panel.open = false;
    panel.dataset.workflow = w?.id ?? '';
    panel.hidden = !plan;
    const list = el('plan-items');
    list.replaceChildren();
    if (!plan) {
      panel.open = false;
      el('plan-summary').textContent = el('plan-decisions').textContent = '';
      return;
    }
    const done = plan.completed.length, total = done + plan.pending.length;
    el('plan-progress').max = total;
    el('plan-progress').value = done;
    el('plan-progress').setAttribute('aria-valuetext',done + ' of ' + total + ' milestones met');
    el('plan-summary').textContent = done + '/' + total + ' milestones met · ' + (plan.pending[0] ?? 'Plan complete');
    el('plan-decisions').textContent = plan.notes ? 'Decisions and dependencies · ' + plan.notes : '';
    el('plan-draft').hidden = !plan.pending.length || w.stage !== 'approval';
    for (const [index,title] of [...plan.completed.map(step => step.title),...plan.pending].entries()) {
      const item = document.createElement('li');
      item.textContent = (index < done ? '✓ ' : index === done ? 'Next · ' : '') + title;
      if (index === done) item.setAttribute('aria-current','step');
      const record = plan.completed[index] ?? (index === done && plan.last);
      if (record) {
        const detail = document.createElement('p');
        detail.textContent = record.evidence + '\nDocumentation · ' + record.documentation;
        item.append(detail);
      }
      list.append(item);
    }
  }
  return {
    begin(request, proposal) {
      const w = state?.active && state.workflow.stage !== 'complete' ? state.workflow : undefined;
      toggle.checked = w?.stage === 'approval';
      toggle.disabled = !state?.env.model;
      setup(w,request,proposal);
    },
    destination(value) {
      if (value !== 'current' && state?.active && editing) {
        toggle.checked = false;
        setup(undefined,'');
      } else if (value === 'current' && !editing && state?.active && state.workflow.stage !== 'complete') {
        setup(state.workflow,'');
      }
    },
    share(enabled) {
      toggle.disabled = !enabled || !state?.env.model;
      if (!enabled) toggle.checked = false;
      refresh();
    },
    current,
    valid:() => !toggle.checked || valid(),
    fields:() => toggle.checked ? {automation:config()} : {},
    receive(data) {
      state = data;
      const w = data.active ? data.workflow : undefined;
      el('workflow').hidden = !w || !data.active;
      if (dialog.open && (!data.active || data.version !== version)) dialog.close();
      if (el('task').open && version !== data.version) {
        toggle.checked = false;
        toggle.disabled = true;
        fields.hidden = true;
        el('task-error').textContent = 'Guide settings changed. Reopen review to automate.';
      }
      renderPlan(w);
      if (!w) return;
      el('flow-title').textContent = el('flow-title').title = w.goal;
      el('flow-stage').textContent = [w.count + (w.count === 1 ? ' Work run completed' : ' Work runs completed'),stages[w.stage],w.reason].filter(Boolean).join(' · ');
      el('flow-pause').textContent = w.stage === 'paused' ? (/retry/i.test(w.reason) ? 'Retry review' : 'Resume') : 'Pause';
      el('flow-edit').hidden = el('flow-pause').hidden = w.stage === 'complete';
    },
  };
}
