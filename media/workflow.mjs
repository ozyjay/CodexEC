import {byId as el} from './sidebar.mjs';
import {effortLabels} from './assessment.mjs';

const stages = {working:'Working',waiting:'Waiting for Guide',checking:'Preparing review',
  reviewing:'Reviewing',approval:'Awaiting approval',paused:'Paused',complete:'Complete'};

export function workflowControls(post, assessment, preferences, update) {
  const fields = el('flow-fields'), goal = el('flow-goal'), adaptive = el('flow-adaptive');
  const effort = el('flow-effort'), toggle = el('automate'), dialog = el('flow-dialog');
  let state, version;
  const action = (action, config) => post({type:'workflow',action,id:state.workflow.id,config});
  const config = () => ({version, goal:goal.value.trim(),adaptive:adaptive.checked,effort:effort.value});
  const valid = () => version === state?.version && !!state?.env.model && !!goal.value.trim();

  function refresh() {
    fields.hidden = !dialog.open && !toggle.checked;
    effort.setAttribute('aria-label', adaptive.checked ? 'Fallback effort' : 'Guide review effort');
    el('flow-effort-label').textContent = adaptive.checked ? 'Fallback effort' : 'Guide review effort';
    const env = state?.env;
    if (env) {
      el('flow-access').textContent = [env.local ? 'Ollama' : 'ChatGPT · Uses your plan',env.model,
        env.web && 'Web search',env.files && 'Workspace reads'].filter(Boolean).join(' · ');
      el('flow-check-info').textContent = adaptive.checked ?
        'Automatic review checks use ' + [env.checker,env.checkModel].filter(Boolean).join(' · ') +
        ' with the goal, instructions, result and recent conversation excerpts. Model checks may use your plan.' : '';
    }
    el('flow-resume').disabled = !valid();
    update();
  }

  function setup(w, initial) {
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
  toggle.onchange = adaptive.onchange = goal.oninput = refresh;
  return {
    begin(request) {
      const w = state?.active && state.workflow.stage === 'approval' ? state.workflow : undefined;
      toggle.checked = !!w;
      toggle.disabled = !state?.env.model;
      setup(w,request);
    },
    destination(value) {
      if (value !== 'current' && toggle.checked && state?.active) {
        toggle.checked = false;
        refresh();
      }
    },
    share(enabled) {
      toggle.disabled = !enabled || !state?.env.model;
      if (!enabled) toggle.checked = false;
      refresh();
    },
    valid:() => !toggle.checked || valid(),
    fields:() => toggle.checked ? {automation:config()} : {},
    receive(data) {
      state = data;
      const w = data.workflow;
      el('workflow').hidden = !w || !data.active;
      if (dialog.open && (!data.active || data.version !== version)) dialog.close();
      if (el('task').open && version !== data.version) {
        toggle.checked = false;
        toggle.disabled = true;
        fields.hidden = true;
        el('task-error').textContent = 'Guide settings changed. Reopen review to automate.';
      }
      if (!w) return;
      el('flow-title').textContent = el('flow-title').title = w.goal;
      el('flow-stage').textContent = [w.count + ' completed',stages[w.stage],w.reason].filter(Boolean).join(' · ');
      el('flow-pause').textContent = w.stage === 'paused' ? (/retry/i.test(w.reason) ? 'Retry review' : 'Resume') : 'Pause';
      el('flow-edit').hidden = el('flow-pause').hidden = w.stage === 'complete';
    },
  };
}
