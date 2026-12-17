import { byId as el } from './sidebar.mjs';
import { Composer } from './composer.mjs';
import { AssessmentController } from './assessment-controller.mjs';
import { effortLabels, interactionFor } from './assessment.mjs';

export function createResearch(post, nextId, handover, preferences, getAssessment) {
  const web = el('access-web'), files = el('access-files');
  const panel = el('task'), draft = el('task-draft'), effort = el('task-effort');
  const checks = new AssessmentController(post, nextId);
  const task = (action, fields) => post({type:'task', action, ...fields});
  let preview, editor, sending;
  function render(chat, codex, connected) {
    el('research').hidden = !connected;
    const choose = files => post({type:'chatAccess', web:web.checked, files, root:chat.root});
    web.onchange = () => post({type:'chatAccess', web:web.checked});
    files.onchange = () => choose(files.checked);
    el('file-choice').hidden = !connected || !chat.askFiles || chat.busy;
    el('allow-files').onclick = () => choose(true);
    el('deny-files').onclick = () => choose(false);
    web.checked = !!chat.access?.web;
    files.checked = !!chat.access?.files;
    web.disabled = chat.busy || !!chat.ollama;
    el('files-provider').textContent = chat.ollama ? 'local Ollama' : 'OpenAI';
    files.disabled = chat.busy || !chat.workspaceAvailable;
    el('access-hint').textContent = [
      chat.ollama ? 'Web search is off for Ollama.' : 'Web search depends on account and model support.',
      !chat.workspaceAvailable && 'Files require one trusted local folder.',
      chat.workspaceAvailable && !chat.ollama && 'Workspace reads share names, matches and excerpts with OpenAI.',
      (codex.error || (codex.needsLogin ? 'Sign in to Codex to run tasks.' :
        'Review each task before running. Codex uses its own workspace permissions.')),
    ].filter(Boolean).join(' ');
  }

  function result(container, entry, index, chat, codex, automatic) {
    const record = chat.tasks?.find(t => t.index === index);
    const canReview = entry.proposal && entry.status === 'completed';
    const activity = record?.live ? codex.entries?.find(e => e.taskId === record.id)?.activities ?? [] : [];
    const signature = JSON.stringify([automatic, record, entry.dismissed, activity.length, activity.at(-1)?.status,
      entry.references, canReview, chat.busy, codex.busy, codex.loading, codex.error, codex.needsLogin, codex.model?.id,
      codex.cwd, record?.live && codex.taskStatus, !!handover.attachment]);
    if (container.renderKey === signature) return;
    container.renderKey = signature;
    const expanded = container.querySelector('.task-activity')?.open;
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
    const suggested = canReview && interactionFor(entry.draft) === 'execute';
    container.classList.toggle('task-card', !!record || suggested);
    if (record) {
      add('strong','Codex · ' + (record.live ? codex.taskStatus || 'Starting…' : record.state));
      if (record.model) add('small', [record.destination, record.model, effortLabels[record.effort]].filter(Boolean).join(' · '));
      if (record.summary) {
        add('p', (record.share === false ? 'Codex only' : 'Included in Chat') + '\n' + record.summary);
        const link = add('button','Link next correction');
        link.title = 'Mark this result unsuccessful and link the next Chat request. No Codex text is shared.';
        link.onclick = () => document.dispatchEvent(new window.CustomEvent('linkCorrection',{detail:record.id}));
        if (record.canShare) {
          const share = add('button', automatic ? 'Finish and return to Guided' : 'Share additional context');
          if (automatic) share.className = 'primary';
          share.disabled = chat.busy || codex.busy || !!handover.attachment;
          share.onclick = () => task(automatic ? 'finish' : 'share',{id:record.id});
        }
      }
      if (record.live) {
        if (activity.length) {
          const details = add('details','');
          details.className = 'task-activity';
          details.open = !!expanded;
          add('summary', 'Codex only · ' + activity.length + ' activities', details);
          for (const item of activity.slice(-6)) add('p',item.kind + ' · ' + item.status,details);
        }
      }
      if (record.state === 'unknown') add('p','Outcome unknown. Refresh the result before starting more work.');
      add('button','Open in Codex').onclick = () => task('open',{id:record.id});
      if (record.live) {
        const stop = add('button',codex.stopping ? 'Stopping…' : 'Stop task');
        stop.disabled = !!codex.stopping;
        stop.onclick = () => task('stop',{id:record.id});
      }
      else if (!record.summary) add('button','Refresh result').onclick = () => task('refresh',{id:record.id});
    } else if (canReview) {
      if (entry.dismissed) {
        add('button','Restore proposal').onclick = () => task('dismiss',{index, dismissed:false});
        return;
      }
      const controls = suggested ? container : add('details','');
      if (!suggested) add('summary','Codex task',controls);
      if (codex.needsLogin || !codex.model) {
        if (codex.error) add('p',codex.error,controls);
        const connect = add('button',codex.needsLogin ? 'Sign in to Codex' : 'Connect to review in Codex',controls);
        connect.disabled = chat.busy || codex.loading;
        connect.onclick = () => post({type:codex.needsLogin ? 'codexSignIn' : 'codexConnect'});
        return;
      }
      const button = add('button',codex.busy ? 'Codex busy · Review later' : 'Review Codex task',controls);
      button.disabled = chat.busy || codex.busy || !codex.model || !!codex.needsLogin || !!handover.attachment;
      if (button.disabled) button.title = handover.attachment ? 'Remove attached context first.' :
        chat.busy || codex.busy ? 'Wait for the current task or reply to finish.' : 'Connect to Codex and sign in first.';
      button.onclick = () => task('review',{index});
      if (suggested) add('button','Dismiss').onclick = () => task('dismiss',{index, dismissed:true});
    }
  }

  function update() {
    if (!editor) return;
    const advice = editor.advice;
    el('task-check').hidden = editor.assessmentTrigger !== 'manual' || !!advice;
    el('task-check').disabled = editor.assessmentState === 'checking';
    el('task-advice').textContent = advice?.question || (advice ?
      ['Cona suggests ' + effortLabels[advice.effort] + '.',advice.purpose,advice.work,advice.factors?.join(' • ') || advice.reason].filter(Boolean).join(' ') :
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
    if (panel.open) return;
    if (!sending) task('cancel');
    editor?.edit('');
    editor = preview = undefined;
  };
  el('task-run').onclick = () => {
    if (sending || !preview) return;
    sending = true;
    task('run',{id:preview.id, draft:editor.draft, effort:editor.effort,
      ...(!el('task-share').checked && {share:false}),
      ...(editor.advice?.effort && {recommendation:editor.advice.effort, applied:editor.applied, checkId:checks.checkId})});
    update();
  };

  function receive(data, trigger) {
    if (data.type === 'assessmentResult') return checks.receive(data);
    if (data.type === 'taskAccepted') { panel.close(); return true; }
    if (data.type === 'taskError') {
      if (panel.open) { sending = false; update(); el('task-error').textContent = data.error; }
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
    /** @type {HTMLDetailsElement} */ (el('task-context').closest('details')).open = false;
    el('task-target').textContent = [data.cwd,data.destination,data.threadId,model.name].filter(Boolean).join(' · ');
    el('task-share').checked = true;
    el('return-notice').hidden = false;
    const disclosure = 'Future Chat requests may send status, changed filenames and verification results. Commands, logs and diffs stay in Codex.';
    el('return-notice').textContent = disclosure;
    el('task-share').onchange = () => {
      el('return-notice').textContent = el('task-share').checked ? disclosure :
        'Codex only. The result stays visible on this device and is excluded from future Chat requests.';
    };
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
