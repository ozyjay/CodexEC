const {randomUUID} = require('node:crypto');

const key = 'codex.taskJournal';
const unresolved = new Set(['dispatching', 'running', 'unknown']);

function summary(entry) {
  const files = entry.activities.filter(a => a.kind === 'files').flatMap(a => a.lines);
  const commands = entry.activities.filter(a => a.kind === 'command');
  const failed = commands.filter(a => a.exitCode || a.status === 'failed').length;
  const tests = commands.filter(a => a.lines.some(line => /\b(?:test|pytest|jest|vitest|unittest|xcodebuild)\b/.test(line)));
  const outcomes = tests.map(a => a.exitCode === 0 && a.status === 'completed' ? 'passed' :
    a.status === 'failed' || a.exitCode ? 'failed' : 'unconfirmed');
  return [entry.status, entry.reply.trim().slice(0, 900),
    tests.length && 'Test commands · ' + outcomes.slice(0,10).join(', '),
    files.length && 'File activity · ' + files.slice(0, 10).join(', ').slice(0, 400),
    commands.length && 'Commands · ' + commands.length + ' recorded, ' + failed + ' failed',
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
    return this.tasks.filter(t => t.chat === id).map(t => ({
      id:t.id, index:t.index, state:t.state, summary:t.summary,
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
    this.preview = {id:randomUUID(), index, revision:h.revision(), attachment, model, cwd, access:this.chat.access};
    h.post({type:'taskPreview', id:this.preview.id, attachment, model, cwd, destination:option.label,
      draft:this.chat.entries[index].reply});
  }

  valid(p) {
    return p && p === this.preview && p.access === this.chat.access && p.revision === this.handover.revision()
      && p.model === this.codex.model && p.cwd === this.codex.cwd && this.codex.canUseWorkspace(p.cwd)
      && !this.chat.active && !this.codex.active && !this.codex.needsLogin;
  }

  async run({id, draft, effort}) {
    const p = this.preview;
    if (!this.valid(p) || p.id !== id || typeof draft !== 'string' || !draft.trim() ||
        !(p.model.efforts.length ? p.model.efforts.includes(effort) : effort === ''))
      throw Error('Proposal changed. Review the task again.');
    this.preview = undefined;
    const {sourceId:chat, destinationId:codex} = p.attachment;
    const record = {id, chat, codex, index:p.index, state:'dispatching', cwd:p.cwd};
    const store = this.handover.stores.codex;
    const target = store.records.get(codex);
    if (target?.cwd && target.cwd !== p.cwd) throw Error('Open the original workspace first.');
    this.tasks.push(record);
    const task = {
      id,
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
    record.state = entry.status;
    record.turnId = turnId ?? record.turnId;
    if (record.state !== 'unknown') {
      try { record.summary = summary(entry); } catch { this.warn('Task finished. Refresh its summary in Chat.'); }
    }
    void this.save();
    if (record.chat === this.handover.stores.chat.activeId) {
      this.chat.historyRevision++;
      this.chat.onChange();
    }
  }

  async reconcile() {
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
        if (!this.tasks.includes(record)) continue;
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
