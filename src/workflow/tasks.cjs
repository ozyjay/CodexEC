const { asError } = require('../errors.cjs');
const {randomUUID} = require('node:crypto');

const key = 'codex.taskJournal';
const unresolved = new Set(['dispatching', 'running', 'unknown']);

const {summary} = require('../usage/task-result.cjs');

class TaskCoordinator {
  /** @type {import('./workflow.cjs').WorkflowCoordinator | undefined} */
  workflow;
  constructor(storage, handover, warn) {
    this.storage = storage;
    this.handover = handover;
    this.warn = warn;
    // beforeTurn persists the thread ID before turn/start can be sent.
    const journal = storage.get(key) ?? [];
    this.tasks = journal.filter(t => t.state !== 'dispatching' || t.threadId || t.turnId)
      .map(t => unresolved.has(t.state) ? {...t,state:'unknown'} : t);
    this.tail = Promise.resolve();
    // Rebuild older summaries from saved activity without running Codex again.
    for (const task of this.tasks) {
      if (task.state !== 'completed') continue;
      const entry = handover.stores.codex.records.get(task.codex)?.entries.find(e => e.taskId === task.id);
      if (entry?.status !== 'completed') continue;
      try { task.summary = summary(entry); }
      catch { this.warn('Could not refresh a saved task summary. Review its Codex thread.'); }
    }
    if (this.tasks.length !== journal.length) void this.save();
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
    if (!Number.isSafeInteger(index) || !entry?.proposal ||
        entry.status !== 'completed' || this.tasks.some(t => t.chat === this.handover.stores.chat.activeId && t.index === index))
      throw Error('Choose an available Guide reply.');
    if (!this.codex.model || this.codex.needsLogin) throw Error('Connect to Codex and sign in first.');
    if (this.handover.pending) throw Error('Remove the attached context first.');
    this.handover.review('chat', 'act', index, undefined, undefined, this.workflow?.projectFor(entry));
  }

  prepare(message) {
    const h = this.handover;
    const {option, sourceId, items, text, index, inline} = h.selection(message);
    if (!inline || (option.replace && !message.replace)) throw Error('Review this proposal again.');
    const brief = message.format === 'brief';
    if (brief && (typeof message.brief !== 'string' || !message.brief.trim())) throw Error('Enter a brief.');
    const attachment = {id:randomUUID(), source:'chat', sourceId, destinationId:option.id,
      format:brief ? 'brief' : 'original', text:brief ? message.brief : text,
      indices:items.map(e => e.index), position:items.at(-1).index+1};
    const {model, cwd} = this.codex;
    if (!this.chat.entries[index]?.proposal || this.tasks.some(t => t.chat === sourceId && t.index === index))
      throw Error('This proposal is no longer available.');
    if (!model || !this.codex.canUseWorkspace(cwd)) throw Error('Codex is unavailable.');
    this.preview = {id:randomUUID(), token:message.token, index, revision:h.revision(), attachment, model, cwd, destination:option.label, threadId:h.stores.codex.records.get(option.id)?.threadId, access:this.chat.access};
    h.post({type:'taskPreview', id:this.preview.id, attachment, model, cwd, destination:option.label, threadId:this.preview.threadId,
      token:message.token, selectionId:message.selectionId, draft:this.chat.entries[index].instructions ?? this.chat.entries[index].reply});
  }

  valid(p) {
    return p && p === this.preview && p.token === this.handover.preview?.token && p.access === this.chat.access && p.revision === this.handover.revision()
      && p.model === this.codex.model && p.cwd === this.codex.cwd && this.codex.canUseWorkspace(p.cwd)
      && !this.chat.active && !this.codex.active && !this.codex.needsLogin;
  }

  /** @param {{id:string, draft:string, effort:string, automation?:{version:number, runUntilComplete?:boolean, commitMilestones?:boolean, plan?:{pending:string[],notes:string}}, guidance?:boolean, share?:boolean, recommendation?:string, applied?:boolean, checkId?:number|string}} request */
  async run({id, draft, effort, automation, guidance = false, share = true, recommendation, applied, checkId}) {
    const p = this.preview;
    if (typeof guidance !== 'boolean' || typeof share !== 'boolean' || !p || !this.valid(p) || p.id !== id || typeof draft !== 'string' || !draft.trim() ||
        !(p.model.efforts.length ? p.model.efforts.includes(effort) : effort === ''))
      throw Error('Proposal changed. Review the task again.');
    const source = automation && this.workflow?.projectFor(this.chat.entries[p.index]);
    const previous = this.workflow?.validate(automation,share,p.attachment.destinationId,source);
    let git;
    if (automation?.commitMilestones) {
      git = await this.workflow?.startGit(p.cwd);
      if (!git || !this.valid(p)) throw Error('Proposal changed. Review the task again.');
      this.workflow?.validate(automation,share,p.attachment.destinationId,source);
    }
    this.preview = undefined;
    this.handover.clear();
    this.dispatch(p,{id,draft,effort,automation,guidance,share,recommendation,applied,checkId},previous,git);
  }

  continuePlan(w, review, previous) {
    const h = this.handover;
    h.idle();
    const index = this.chat.entries.indexOf(review);
    const {model, cwd, threadId} = this.codex;
    if (index < 0 || index !== this.chat.entries.length - 1 || review.dismissed ||
        review.reviewTask !== previous.id || this.tasks.some(t => t.origin === review.id) ||
        h.pending || h.preview || h.link('chat')?.codex !== w.codex ||
        !threadId || threadId !== previous.threadId || cwd !== previous.cwd ||
        !model || model.id !== previous.model || this.codex.needsLogin || !this.codex.canUseWorkspace(cwd))
      throw Error('Check the linked Work session.');
    // Only the approved checklist supplies the request. Guide's suggestion is background.
    const attachment = {id:randomUUID(),source:'chat',sourceId:w.chat,destinationId:w.codex,
      format:'original',text:review.instructions,indices:[index],position:index+1};
    const automation = {goal:w.goal,plan:w.plan,adaptive:w.adaptive,effort:w.effort,
      planTask:w.task,version:this.workflow?.version,runUntilComplete:true,commitMilestones:this.workflow?.git ? true : undefined};
    this.workflow?.validate(automation,true,w.codex);
    this.dispatch({index,attachment,model,cwd,threadId,destination:'Linked Work thread'},
      {id:randomUUID(),draft:w.plan.pending[0],effort:previous.effort,automation,guidance:false,share:true},w,this.workflow?.git);
  }

  dispatch(p, request, previous, git) {
    const {id,draft,effort,automation,guidance,share,recommendation,applied,checkId} = request;
    const {sourceId:chat, destinationId:codex} = p.attachment;
    const record = {id, chat, codex, index:p.index, origin:this.chat.entries[p.index].id, state:'dispatching', cwd:p.cwd,
      links:this.handover.linkSnapshot(chat,codex), share, guidance, model:p.model.id, effort, destination:p.destination};
    const store = this.handover.stores.codex;
    const target = store.records.get(codex);
    if (target?.threadId !== p.threadId) throw Error('Destination changed. Review the task again.');
    if (target?.cwd && target.cwd !== p.cwd) throw Error('Open the original workspace first.');
    const prepared = this.workflow?.prepare(automation,previous);
    this.tasks.push(record);
    const task = {
      id, guidance, commitMilestones:!!git, planFile:prepared?.project?.name, milestone:this.workflow && automation?.plan?.pending[0], origin:record.origin, recommendation, applied, checkId,
      persist:() => this.save(),
      beforeTurn: async threadId => {
        record.threadId = threadId;
        await store.flush();
        await this.save();
        if (!this.tasks.includes(record) || !this.codex.canUseWorkspace(p.cwd)) throw Error('Workspace changed.');
      },
      running: turnId => {
        if (record.state !== 'dispatching' || !this.tasks.includes(record)) return;
        Object.assign(record, {turnId, state:'running'});
        void this.save();
        this.chat.onChange();
      },
      finish: (entry, turnId) => {
        this.complete(record, entry, turnId);
        // The session saves the terminal turn and link after finish returns.
        queueMicrotask(() => this.workflow?.finished(record));
      },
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
    this.workflow?.accepted(record,automation,prepared,git);
    if (automation) Object.assign(task,{workflow:this.workflow?.state.id,
      correction:this.chat.entries[p.index].decision === 'correct' ? this.chat.entries[p.index].reviewTask : undefined});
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
      } catch { this.warn('Task finished. Refresh its summary in Guide.'); }
    }
    void this.save();
    if (record.chat === this.handover.stores.chat.activeId) {
      if (record.summary && record.share !== false) this.chat.historyRevision++;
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
          t.items.some(i => i.type === 'userMessage' && i.clientId === record.id));
        if (matches.length !== 1 || matches[0].status === 'inProgress') continue;
        const turn = matches[0];
        const store = this.handover.stores.codex;
        const saved = store.records.get(record.codex);
        const index = saved?.entries.findIndex(e => e.taskId === record.id);
        if (!(index >= 0) || (turn.itemsView !== undefined && turn.itemsView !== 'full')) continue;
        const entry = this.codex.recoverEntry(saved.entries[index], turn);
        if (!await store.replaceEntry(saved, index, entry)) continue;
        if (!this.tasks.includes(record) || record.state !== 'unknown') continue;
        this.handover.recoverLink(record, entry);
        this.handover.sync();
        if (store.activeId === record.codex && !this.codex.active) this.codex.restoreConversation(store.current());
        this.complete(record, entry, turn.id);
        this.workflow?.finished(record,true);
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
      if (message.action === 'cancel') { if (h.preview?.inline) h.clear(); this.preview = undefined; return; }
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
      if (['share', 'finish'].includes(message.action) && record.state === 'completed') {
        if (h.pending) throw Error('Remove or send the attached context before reviewing another task.');
        const index = h.stores.codex.records.get(record.codex)?.entries.findIndex(e => e.taskId === record.id);
        if (!(index >= 0)) throw Error('Task exchange unavailable.');
        return h.review('chat', 'taskReturn', index, record.codex, message.action === 'finish' ? record : undefined);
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
    } catch (error) { h.post?.({type:'taskError', error:asError(error).message}); }
  }
}
module.exports = {TaskCoordinator};
