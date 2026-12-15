import { Composer } from './composer.mjs';
import { AssessmentController } from './assessment-controller.mjs';
import { effortLabels } from './assessment.mjs';

export function createResearch(post, nextId, handover, preferences, getAssessment) {
  const el = id => document.getElementById(id);
  const mode = el('access'), web = el('access-web'), files = el('access-files');
  const panel = el('task'), draft = el('task-draft'), effort = el('task-effort');
  const checks = new AssessmentController(post, nextId);
  const task = (action, fields) => post({type:'task', action, ...fields});
  let preview, editor, sending;
  for (const field of [mode,web,files]) field.onchange = () => {
    post({type:'chatAccess', mode:mode.value, web:web.checked, files:files.checked});
  };

  function render(chat, codex, connected) {
    el('research').hidden = !connected;
    mode.value = chat.access?.mode ?? 'chat';
    web.checked = !!chat.access?.web;
    files.checked = !!chat.access?.files;
    mode.disabled = web.disabled = chat.busy;
    files.disabled = chat.busy || !chat.workspaceAvailable;
    el('permissions').hidden = mode.value === 'chat';
    el('access-hint').textContent = [
      'Web search depends on account and model support.',
      !chat.workspaceAvailable && 'Files require one trusted local folder.',
      files.checked && 'ChatGPT receives file excerpts. Replies may quote them.',
      mode.value === 'act' && (codex.error || (codex.needsLogin ? 'Sign in to Codex to run tasks.' :
        'Review each task before running. Codex uses its own workspace permissions.')),
    ].filter(Boolean).join(' ');
  }

  function result(container, entry, index, chat, codex) {
    const record = chat.tasks?.find(t => t.index === index);
    const canReview = entry.proposal && entry.status === 'completed' && chat.access?.mode === 'act';
    const signature = JSON.stringify([record, entry.references, canReview, chat.busy, codex.busy,
      codex.needsLogin, !!codex.model, record?.live && codex.taskStatus, !!handover.attachment]);
    if (container.renderKey === signature) return;
    container.renderKey = signature;
    container.replaceChildren();
    container.hidden = !record && !canReview && !entry.references?.length;
    if (container.hidden) return;
    const add = (tag, text, parent = container) => {
      const node = document.createElement(tag);
      node.textContent = text;
      parent.append(node);
      return node;
    };
    if (entry.references?.length) {
      const details = add('details','');
      add('summary', 'Research · ' + entry.references.length, details);
      for (const ref of entry.references) {
        if (ref.url && /^https?:\/\//i.test(ref.url)) {
          const link = add('a',ref.title || ref.url, details);
          link.href = ref.url;
          link.title = ref.url;
        } else if (ref.file) {
          const range = ref.end && ref.end !== ref.line ? '–' + ref.end : '';
          add('button',ref.file + ':' + ref.line + range,details).onclick = () =>
            post({type:'openReference', index, file:ref.file, line:ref.line});
        } else add('p',ref.action === 'web' ? 'Web search' : ref.action + ' · ' + ref.directory, details);
      }
    }
    container.classList.toggle('task-card', !!record);
    if (record) {
      add('strong','Codex · ' + (record.live ? codex.taskStatus || 'Starting…' : record.state));
      if (record.summary) add('p','Included in future Chat replies\n' + record.summary);
      if (record.state === 'unknown') add('p','Outcome unknown. Review the task before starting more work.');
      add('button','Open in Codex').onclick = () => task('open',{id:record.id});
      if (record.live) add('button','Stop task').onclick = () => task('stop',{id:record.id});
      else if (!record.summary) add('button','Refresh result').onclick = () => task('refresh',{id:record.id});
    } else if (canReview) {
      const button = add('button',codex.busy ? 'Codex busy · Review later' : 'Review Codex task');
      button.disabled = chat.busy || codex.busy || !codex.model || !!codex.needsLogin || !!handover.attachment;
      if (button.disabled) button.title = handover.attachment ? 'Remove attached context first.' :
        chat.busy || codex.busy ? 'Wait for the current task or reply to finish.' : 'Connect to Codex and sign in first.';
      button.onclick = () => task('review',{index});
    }
  }

  function update() {
    if (!editor) return;
    const advice = editor.advice;
    el('task-check').hidden = editor.assessmentTrigger !== 'manual' || !!advice;
    el('task-check').disabled = editor.assessmentState === 'checking';
    el('task-advice').textContent = advice?.question || (advice ?
      [advice.purpose,advice.work,advice.reason].filter(Boolean).join(' ') :
      editor.assessmentState === 'checking' ? 'Checking…' : editor.assessmentState === 'noAdvice' ? 'No suggestion available.' : '');
    el('task-apply').hidden = !advice?.effort;
    if (advice?.effort) el('task-apply').textContent = 'Apply ' + effortLabels[advice.effort];
    effort.value = editor.effort;
    el('task-run').disabled = sending || !editor.draft.trim();
  }
  draft.oninput = () => editor.edit(draft.value);
  effort.onchange = () => editor.select(effort.value);
  el('task-check').onclick = () => editor.checkDraft();
  el('task-apply').onclick = () => editor.apply(editor.advice);
  el('task-cancel').onclick = () => panel.close();
  panel.onclose = () => {
    if (!sending) task('cancel');
    editor?.edit('');
    editor = preview = undefined;
  };
  el('task-run').onclick = () => {
    if (sending || !preview) return;
    sending = true;
    task('run',{id:preview.id, draft:editor.draft, effort:editor.effort});
    update();
  };

  function receive(data, trigger) {
    if (data.type === 'assessmentResult') return checks.receive(data);
    if (data.type === 'taskAccepted') { panel.close(); return true; }
    if (data.type === 'taskError') {
      if (panel.open) el('task-error').textContent = data.error;
      else handover.receive({type:'handoverError', error:data.error});
      return true;
    }
    if (data.type !== 'taskPreview') return false;
    handover.preview = undefined;
    handover.panel.close();
    preview = data;
    sending = false;
    const {model, attachment} = data;
    el('task-error').textContent = '';
    el('task-context').parentElement.open = false;
    el('task-target').textContent = [data.cwd,data.destination,model.name].join(' · ');
    el('task-context').textContent = attachment.text;
    effort.replaceChildren(...(model.efforts.length ? model.efforts : ['']).map(e => new Option(effortLabels[e] || 'Default',e)));
    draft.value = data.draft;
    editor = new Composer({mode:'codex', model, trigger, onChange:update, assess:(context, signal) => {
      const a = getAssessment();
      return checks.assess(context, signal, trigger, a.enabled, attachment, a.localProvider, a.modelId);
    }});
    editor.select(preferences['codex.' + model.id]);
    editor.edit(data.draft);
    panel.showModal();
    return true;
  }
  return {render, result, receive, invalidate() { if (panel.open && !sending) panel.close(); }};
}
