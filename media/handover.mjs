const largeSelectionChars = 100_000;
const name = mode => mode === 'chat' ? 'Chat' : 'Codex';
const other = mode => mode === 'chat' ? 'codex' : 'chat';
const label = a => 'Context from ' + name(a.source) + ' · ' +
  (a.format === 'brief' ? 'Project brief' : 'Original messages');

export class HandoverView {
  constructor({ post, switchMode, invalidate }) {
    this.post = post;
    this.switchMode = switchMode;
    this.invalidate = invalidate;
    this.links = {};
    this.sequence = 0;
    const byId = id => document.getElementById(id);
    this.el = byId;
    this.panel = byId('handover');
    this.linked = byId('linked');
    this.format = byId('context-format');
    this.destination = byId('destination');
    this.replace = byId('replace-link').querySelector('input');
    this.brief = byId('brief');
    this.attach = byId('attach-context');
    this.generate = byId('generate-brief');
    byId('continue').onclick = () => this.request('continue');
    for (const button of this.linked.querySelectorAll('button')) {
      button.onclick = () => {
        this.linked.open = false;
        this.request(button.dataset.link, { linkId: this.links[this.mode]?.id });
      };
    }
    byId('remove-context').onclick = () => this.remove();
    byId('review-context').onclick = () => this.review();
    byId('connect-brief').onclick = () => this.post({ type: 'chatConnect' });
    byId('cancel-handover').onclick = () => this.panel.close();
    this.panel.onclose = () => {
      if (this.panel.open) return;
      if (this.preview) this.request('cancel');
      this.preview = undefined;
      this.generating = undefined;
      this.el('exchanges').replaceChildren();
      this.el('context-preview').replaceChildren();
      this.brief.value = '';
    };
    this.destination.onchange = () => this.selectDestination();
    this.format.onchange = () => {
      if (this.generating) this.stopGeneration();
      this.update();
    };
    this.replace.onchange = () => this.update();
    this.brief.oninput = () => this.update();
    this.generate.onclick = () => {
      this.generating = ++this.sequence;
      this.el('handover-error').textContent = '';
      this.request('generate', { ...this.selection(), requestId: this.generating, modelId: this.model.id });
      this.update();
    };
    this.attach.onclick = () => {
      this.attach.disabled = true;
      if (this.preview) {
        this.request('attach', { ...this.selection(), format: this.format.value,
          brief: this.brief.value, replace: this.replace.checked });
      } else {
        this.request('edit', { id: this.attachment.id, brief: this.brief.value });
      }
    };
  }

  request(action, fields = {}) {
    this.post({ type: 'handover', mode: this.mode, action, ...fields });
  }

  render(mode, model, busy, submitting) {
    if (mode !== this.mode) this.linked.open = false;
    const modelChanged = this.model?.id !== model?.id;
    this.mode = mode;
    this.model = model;
    if (!model && this.generating) this.stopGeneration();
    if (modelChanged && this.preview) this.update();
    const link = this.links[mode];
    this.linked.hidden = !link;
    if (link) {
      this.linked.querySelector('summary').textContent = 'Linked to ' + name(other(mode)) +
        (link.updates ? ' · ' + link.updates + ' new' : '');
      this.el('linked-title').textContent = link.title;
      for (const button of this.linked.querySelectorAll('button')) {
        button.disabled = busy || submitting || !!this.attachment;
      }
    }
    this.el('continue').disabled = busy || submitting || !!this.attachment;
    this.el('continue').title = busy ? 'Wait for both replies to finish first.'
      : this.attachment ? 'Send or remove your attached context first.' : '';
    this.el('attachment').hidden = !this.attachment;
    this.el('remove-context').disabled = this.el('review-context').disabled = submitting;
    if (this.attachment) this.el('review-context').textContent = label(this.attachment);
  }

  turns(entries) {
    const button = this.el('continue');
    button.hidden = !entries.some(e => e.status === 'completed' && e.reply?.trim());
    button.textContent = 'Continue in ' + name(other(this.mode));
  }

  turn(item, entry, index) {
    const details = item.querySelector('.turn-context');
    const retry = item.querySelector('.retry-context');
    details.hidden = !entry.attachment;
    retry.hidden = !entry.attachment || !['failed', 'interrupted'].includes(entry.status);
    if (!entry.attachment) return;
    details.querySelector('summary').textContent = label(entry.attachment);
    const body = details.querySelector('p');
    if (body.textContent !== entry.attachment.text) body.textContent = entry.attachment.text;
    retry.onclick = () => {
      if (this.attachment || this.el('draft').value.trim()) {
        return this.notice('Clear your draft and any attached context before retrying.');
      }
      this.request('retry', { index });
    };
  }

  notice(text) {
    this.el('handover-notice').textContent = text;
    this.el('handover-notice').hidden = !text;
  }

  remove() {
    if (!this.attachment) return;
    this.request('cancel');
    this.attachment = undefined;
    this.invalidate();
  }

  show(title, selecting, editable) {
    this.notice('');
    this.el('handover-title').textContent = title;
    this.el('handover-error').textContent = '';
    this.el('handover-selection').hidden = !selecting;
    this.el('brief-field').hidden = !editable;
    this.el('context-disclosure').hidden = this.attach.hidden = !editable && !selecting;
    this.el('cancel-handover').textContent = this.attach.hidden ? 'Close' : 'Cancel';
    this.el('context-preview').replaceChildren();
    this.panel.showModal();
    this.panel.scrollTop = 0;
  }

  review(shared) {
    const editable = !shared && this.attachment.format === 'brief';
    this.show(shared ? 'Shared context' : label(this.attachment), false, editable);
    if (editable) {
      this.attach.textContent = 'Save changes';
      this.brief.readOnly = false;
      this.brief.value = this.attachment.text;
      this.update();
      return;
    }
    for (const item of shared ?? [this.attachment]) {
      const heading = document.createElement('h3');
      heading.textContent = 'From ' + name(item.source);
      const text = document.createElement('p');
      text.textContent = item.text;
      this.el('context-preview').append(heading, text);
    }
  }

  start(data) {
    this.preview = data;
    this.destination.replaceChildren(...data.options.map(o => new Option(o.label, o.value)));
    this.format.value = data.retry?.format ?? 'brief';
    this.attach.textContent = 'Continue';
    this.show('Continue in ' + name(data.dest), true, true);
    this.selectDestination();
    this.brief.value = data.retry?.format === 'brief' ? data.retry.text : '';
    this.update();
  }

  selectDestination() {
    const { items, options, retry } = this.preview;
    const option = options.find(o => o.value === this.destination.value);
    this.el('replace-link').hidden = !option.replace;
    this.replace.checked = false;
    const selected = retry?.indices ?? items.filter(e => e.index >= option.position).slice(-8).map(e => e.index);
    this.el('exchanges').replaceChildren(...items.map(item => {
      const row = document.createElement('div');
      row.className = 'exchange';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = item.index;
      box.checked = selected.includes(item.index);
      const details = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = (item.index < option.position ? 'Earlier · ' : '') + item.text.slice(5, 85).split('\n')[0];
      box.setAttribute('aria-label', 'Include ' + title.textContent);
      const body = document.createElement('p');
      body.textContent = item.text;
      details.append(title, body);
      row.append(box, details);
      box.onchange = () => this.resetBrief();
      return row;
    }));
    this.resetBrief();
  }

  resetBrief() {
    if (this.generating) this.stopGeneration();
    this.brief.value = '';
    this.el('handover-error').textContent = '';
    this.update();
  }

  stopGeneration() {
    this.request('cancelBrief');
    this.generating = undefined;
  }

  selection() {
    const indices = Array.from(this.el('exchanges').querySelectorAll('input:checked'), input => Number(input.value));
    return { token: this.preview.token, destination: this.destination.value, indices };
  }

  update() {
    const limit = this.preview?.briefLimit ?? 6000;
    const validBrief = !!this.brief.value.trim() && this.brief.value.length <= limit;
    const count = this.el('brief-count');
    count.textContent = this.brief.value.length + ' / ' + limit.toLocaleString('en-AU') + ' characters';
    count.dataset.invalid = this.brief.value.length > limit;
    this.attach.disabled = !validBrief;
    if (!this.preview) return;
    const useBrief = this.format.value === 'brief';
    const indices = new Set(this.selection().indices);
    const valid = indices.size > 0;
    const info = this.el('selection-count');
    if (valid) {
      // Include the two newlines between exchanges without rebuilding the transcript on every edit.
      let length = 2 * (indices.size - 1);
      for (const item of this.preview.items) {
        if (indices.has(item.index)) length += item.text.length;
      }
      const tokens = Math.ceil(length / 4);
      info.textContent = indices.size + ' selected · ' + length.toLocaleString('en-AU') +
        ' characters · roughly ' + tokens.toLocaleString('en-AU') + ' tokens';
      if (length >= largeSelectionChars) {
        info.textContent += useBrief
          ? '. This selection may exceed the model’s context window when generating a brief. You can write your own brief.'
          : '. This selection may exceed the model’s context window. Consider sharing a brief instead.';
      }
    } else {
      info.textContent = 'Select at least one exchange to share.';
    }
    info.dataset.invalid = !valid;
    this.el('generation').hidden = this.el('brief-field').hidden = !useBrief;
    this.el('connect-brief').hidden = !!this.model;
    this.generate.hidden = !this.model;
    this.el('generation-info').textContent = this.model
      ? 'Generating sends the selected text to ChatGPT (' + this.model.name + '). Changing the selection clears your brief.'
      : 'Connect to ChatGPT to generate a brief, write one here or choose original messages.';
    this.generate.disabled = !valid || !this.model || !!this.generating;
    this.generate.textContent = this.generating ? 'Generating…' : 'Generate brief with ChatGPT';
    this.brief.readOnly = !!this.generating;
    this.attach.disabled = !valid || (useBrief && (!validBrief || !!this.generating)) ||
      (!this.el('replace-link').hidden && !this.replace.checked);
  }

  receive(data) {
    switch (data.type) {
      case 'handoverState':
        this.links = data;
        if (data.stale) {
          this.attachment = undefined;
          this.preview = undefined;
          this.panel.close();
          this.notice('Conversation changed. Review the context again before sharing.');
          this.invalidate();
        }
        break;
      case 'handoverPreview': this.start(data); break;
      case 'handoverBrief':
        if (data.token !== this.preview?.token || data.requestId !== this.generating) return;
        this.generating = undefined;
        this.el('handover-error').textContent = data.error ?? '';
        if (data.brief) this.brief.value = data.brief;
        this.update();
        break;
      case 'handoverShared': this.review(data.shared); break;
      case 'handoverOpen': this.switchMode(data.mode); break;
      case 'handoverAttached':
        this.preview = undefined;
        this.attachment = data.attachment;
        this.panel.close();
        this.switchMode(data.mode, data.draft);
        break;
      case 'handoverError':
        if (this.panel.open) {
          this.generating = undefined;
          this.el('handover-error').textContent = data.error;
          this.update();
        } else this.notice(data.error);
        break;
    }
  }
}
