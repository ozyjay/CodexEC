const {randomUUID} = require('node:crypto');

const key = 'codex.taskJournal';
const unresolved = new Set(['dispatching', 'running', 'unknown']);

// Only return facts derived from recorded activity. Never copy free-form agent output.
function summary(entry) {
  const activities = entry.activities ?? [];
  const changes = activities.filter(a => a.kind === 'files' && a.status === 'completed');
  const files = new Map();
  for (const item of changes) {
    item.lines.forEach((file,i) => files.set(file,item.operations?.[i] ?? 'Changed'));
  }
  const commands = activities.filter(a => a.kind === 'command');
  const succeeded = commands.filter(a => a.status === 'completed' && a.exitCode === 0).length;
  const failed = commands.filter(a => a.status === 'failed' || (Number.isInteger(a.exitCode) && a.exitCode !== 0)).length;
  const report = entry.status === 'completed' && /^(?:[ \t]*[-*] )?Tests (passed|failed)\.?[ \t]*$/im.exec(entry.reply ?? '');
  return [
    'Codex task · ' + entry.status,
    files.size ? 'Recorded changes · ' + files.size + (files.size === 1 ? ' file' : ' files') +
      [...files].slice(0, 10).map(([file,operation]) =>
        '\n' + operation + ' ' + file.replace(/[\r\n]/g, ' ').slice(0, 100)).join('') +
      (files.size > 10 ? '\nAdditional files in Codex.' : '') : 'No completed file changes recorded.',
    'Commands · ' + succeeded + ' succeeded, ' + failed + ' failed, ' +
      (commands.length - succeeded - failed) + ' unconfirmed.',
    report && 'Codex reported · Tests ' + report[1].toLowerCase(),
    'Verification · Test coverage and acceptance criteria unconfirmed.',
    (failed || entry.status !== 'completed') && 'Outstanding · Review incomplete work or failures in Codex.',
  ].filter(Boolean).join('\n');
}

class TaskCoordinator {
  constructor(storage, handover, warn) {
    this.storage = storage;
    this.handover = handover;
    this.warn = warn;
    this.tasks = (storage.get(key) ?? []).map(t => unresolved.has(t.state) ? {...t,state:'unknown'} : t);
    this.tail = Promise.resolve();
    const {chat, codex} = handover.sessions;
    this.chat = chat;
    this.codex = codex;
    chat.tasks = () => this.visible();
    codex.onConnected = () => void this.reconcile();
  }

  visible() {
    const id = this.handover.stores.chat.activeId;
    const positions = new Map(this.chat.entries.map((entry, index) => [entry.id, index]));
    return this.tasks.filter(t => t.chat === id && (!t.origin || positions.has(t.origin))).map(t => ({
      id:t.id, index:t.origin ? positions.get(t.origin) : t.index, state:t.state, summary:t.summary,
      share:t.share !== false, model:t.model, effort:t.effort, destination:t.destination,
      canShare:t.state === 'completed' && !this.codex.active,
      live:this.codex.active?.task?.id === t.id,
    }));
  }

  save() {
    const snapshot = structuredClone(this.tasks);
    const saved = this.tail.then(() => this.storage.update(key, snapshot));
    this.tail = saved.catch(() => this.warn('Could not save task history. Check Codex before retrying.'));
    return saved;
  }

  clear() {
    this.preview = undefined;
    this.tasks = [];
    return this.save();
  }

  review(index) {
    const entry = this.chat.entries[index];
    if (this.chat.access.mode !== 'act' || !Number.isSafeInteger(index) || !entry?.proposal ||
        entry.status !== 'completed' || this.tasks.some(t => t.chat === this.handover.stores.chat.activeId && t.index === index))
      throw Error('Choose an available Act proposal.');
    if (!this.codex.model || this.codex.needsLogin) throw Error('Connect to Codex and sign in first.');
    this.handover.review('chat', 'act', index);
  }

  prepare(message) {
    const h = this.handover;
    const {option, sourceId, items, text, index, inline} = h.selection(message);
    if (!inline || this.chat.access.mode !== 'act' || (option.replace && !message.replace)) throw Error('Review this proposal again.');
    const brief = message.format === 'brief';
    if (brief && (typeof message.brief !== 'string' || !message.brief.trim())) throw Error('Enter a brief.');
    const attachment = {id:randomUUID(), source:'chat', sourceId, destinationId:option.id,
      format:brief ? 'brief' : 'original', text:brief ? message.brief : text,
      indices:items.map(e => e.index), position:items.at(-1).index+1};
    const {model, cwd} = this.codex;
    if (!this.chat.entries[index]?.proposal || this.tasks.some(t => t.chat === sourceId && t.index === index))
      throw Error('This proposal is no longer available.');
    if (!model || !this.codex.canUseWorkspace(cwd)) throw Error('Codex is unavailable.');
    h.clear();
    this.preview = {id:randomUUID(), index, revision:h.revision(), attachment, model, cwd, destination:option.label, threadId:h.stores.codex.records.get(option.id)?.threadId, access:this.chat.access};
    h.post({type:'taskPreview', id:this.preview.id, attachment, model, cwd, destination:option.label, threadId:this.preview.threadId,
      draft:this.chat.entries[index].reply});
  }

  valid(p) {
    return p && p === this.preview && p.access === this.chat.access && p.revision === this.handover.revision()
      && p.model === this.codex.model && p.cwd === this.codex.cwd && this.codex.canUseWorkspace(p.cwd)
      && !this.chat.active && !this.codex.active && !this.codex.needsLogin;
  }

  async run({id, draft, effort, share = true, recommendation, applied, checkId}) {
    const p = this.preview;
    if (typeof share !== 'boolean' || !this.valid(p) || p.id !== id || typeof draft !== 'string' || !draft.trim() ||
        !(p.model.efforts.length ? p.model.efforts.includes(effort) : effort === ''))
      throw Error('Proposal changed. Review the task again.');
    this.preview = undefined;
    const {sourceId:chat, destinationId:codex} = p.attachment;
    const record = {id, chat, codex, index:p.index, origin:this.chat.entries[p.index].id, state:'dispatching', cwd:p.cwd,
      share, model:p.model.id, effort, destination:p.destination};
    const store = this.handover.stores.codex;
    const target = store.records.get(codex);
    if (target?.threadId !== p.threadId) throw Error('Destination changed. Review the task again.');
    if (target?.cwd && target.cwd !== p.cwd) throw Error('Open the original workspace first.');
    this.tasks.push(record);
    const task = {
      id, origin:record.origin, recommendation, applied, checkId,
      persist:() => this.save(),
      beforeTurn: async threadId => {
        record.threadId = threadId;
        await store.flush();
        await this.save();
        if (!this.codex.canUseWorkspace(p.cwd)) throw Error('Workspace changed.');
      },
      running: turnId => {
        if (record.turnId === turnId) return;
        Object.assign(record, {turnId, state:'running'});
        void this.save();
        this.chat.onChange();
      },
      finish: (entry, turnId) => this.complete(record, entry, turnId),
    };
    if (store.activeId !== codex) {
      if (target) this.codex.restoreConversation(store.open(codex));
      else {
        store.activeId = codex;
        this.codex.newConversation();
      }
    }
    if (!this.codex.send(draft, effort, p.attachment, task)) {
      this.tasks.pop();
      throw Error('Codex is busy. Review the task again.');
    }
    this.chat.onChange();
  }

  complete(record, entry, turnId) {
    if (!this.tasks.includes(record) || (record.summary && !unresolved.has(record.state))) return;
    if (record.state === 'unknown' && entry.status !== 'unknown')
      this.codex.metrics?.resolveTask(record.id,entry);
    record.state = entry.status;
    record.turnId = turnId ?? record.turnId;
    if (record.state !== 'unknown') {
      try {
        record.summary = summary(entry);
        record.resultRevision = 1;
        record.included = record.share !== false;
      } catch { this.warn('Task finished. Refresh its summary in Chat.'); }
    }
    void this.save();
    if (record.chat === this.handover.stores.chat.activeId) {
      if (record.included) this.chat.historyRevision++;
      this.chat.onChange();
    }
  }

  async reconcile() {
    if (this.reconciling) return this.reconciling;
    this.reconciling = this.recover().finally(() => { this.reconciling = undefined; });
    return this.reconciling;
  }

  async recover() {
    const client = this.codex.client;
    for (const record of this.tasks) {
      if (record.state !== 'unknown' || !record.threadId || record.cwd !== this.codex.cwd) continue;
      try {
        const {thread} = await client.read(record.threadId);
        if (this.codex.server !== client.transport || !this.tasks.includes(record) || this.codex.active) continue;
        const matches = thread.turns.filter(t => record.turnId ? t.id === record.turnId :
          t.items?.some(i => i.type === 'userMessage' && i.clientId === record.id));
        if (matches.length !== 1 || matches[0].status === 'inProgress') continue;
        const turn = matches[0];
        const store = this.handover.stores.codex;
        const saved = store.records.get(record.codex);
        const entry = saved?.entries.find(e => e.taskId === record.id);
        if (!entry) continue;
        entry.status = turn.status;
        entry.error = turn.error?.message ?? '';
        entry.reply = turn.items.filter(i => i.type === 'agentMessage').map(i => i.text).join('\n\n');
        for (const item of turn.items) {
          if (['commandExecution','fileChange'].includes(item.type)) this.codex.recordActivity({entry}, item);
        }
        await store.flush();
        if (!this.tasks.includes(record) || record.state !== 'unknown') continue;
        const linked = this.handover.link('chat',record.chat);
        if (!linked || linked.codex === record.codex) this.handover.linkCompleted('codex', record.codex, entry);
        this.handover.sync();
        if (store.activeId === record.codex && !this.codex.active) this.codex.restoreConversation(store.current());
        this.complete(record, entry, turn.id);
      } catch { this.warn('Could not confirm a Codex task. Review its thread before retrying.'); }
    }
  }

  async handle(message) {
    const h = this.handover;
    try {
      if (message.action === 'dismiss') {
        const entry = this.chat.entries[message.index];
        if (Number.isSafeInteger(message.index) && entry?.proposal && entry.status === 'completed') {
          entry.dismissed = message.dismissed === true;
          h.stores.chat.save({entries:this.chat.entries});
          this.chat.onChange();
        }
        return;
      }
      if (message.action === 'review') return this.review(message.index);
      if (message.action === 'prepare') return this.prepare(message);
      if (message.action === 'cancel') { this.preview = undefined; return; }
      if (message.action === 'run') {
        await this.run(message);
        h.post?.({type:'taskAccepted'});
        return;
      }
      const record = this.tasks.find(t => t.id === message.id && t.chat === h.stores.chat.activeId);
      if (!record) return;
      if (message.action === 'stop' && this.codex.active?.task?.id === record.id) return this.codex.stop();
      if (message.action === 'refresh') {
        if (record.state === 'unknown') {
          if (!this.codex.model) await this.codex.connect();
          else await this.reconcile();
        } else if (!unresolved.has(record.state)) {
          const entry = h.stores.codex.records.get(record.codex)?.entries.find(e => e.taskId === record.id);
          if (entry) this.complete(record, entry);
        }
      }
      if (message.action === 'share' && record.state === 'completed') {
        const index = h.stores.codex.records.get(record.codex)?.entries.findIndex(e => e.taskId === record.id);
        if (!(index >= 0)) throw Error('Task exchange unavailable.');
        return h.review('chat', 'taskReturn', index, record.codex);
      }
      if (message.action === 'open') {
        if (h.stores.codex.activeId !== record.codex) {
          if (this.codex.active) throw Error('Another Codex task is running.');
          const saved = h.stores.codex.open(record.codex);
          if (!saved) throw Error('Task history unavailable.');
          this.codex.restoreConversation(saved);
          h.changed();
        }
        h.post({type:'handoverOpen', mode:'codex'});
      }
    } catch (error) { h.post?.({type:'taskError', error:error.message}); }
  }
}
module.exports = {TaskCoordinator};
