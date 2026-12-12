const { AppServer } = require('./app-server.cjs');

const supportedEfforts = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']);

class CodexSession {
  constructor({ locate, canUseWorkspace, version, onChange, approve }) {
    this.locate = locate;
    this.canUseWorkspace = canUseWorkspace;
    this.version = version;
    this.onChange = onChange;
    this.approve = approve;
    this.entries = [];
    this.model = null;
    this.error = '';
    this.loading = false;
    this.disposed = false;
  }

  snapshot() {
    return {
      type: 'codexState',
      model: this.model,
      entries: this.entries,
      error: this.error,
      loading: this.loading,
      busy: !!this.active,
      stopping: !!this.active?.cancelled,
    };
  }

  async connect() {
    if (this.loading || this.model || this.disposed) return;
    this.error = '';
    this.loading = true;
    this.onChange();
    try {
      const { executable, cwd } = await this.locate();
      if (this.disposed) return;
      this.server = new AppServer(executable, cwd, {
        onNotification: (method, params) => this.notify(method, params),
        onRequest: (method, params) => this.serverRequest(method, params),
        onClose: error => this.disconnect(error),
      });
      this.cwd = cwd;
      await this.server.initialise(this.version);
      const { config } = await this.server.request('config/read', { cwd });
      const models = [];
      let cursor = null;
      do {
        const page = await this.server.request('model/list', { cursor, includeHidden: !!config.model });
        models.push(...page.data);
        cursor = page.nextCursor;
      } while (cursor);
      const selected = config.model
        ? models.find(model => model.model === config.model || model.id === config.model)
        : models.find(model => model.isDefault) ?? models.find(model => !model.hidden);
      if (!selected) throw new Error('Codex did not list the configured model. Check your Codex configuration.');
      const efforts = selected.supportedReasoningEfforts
        .map(option => option.reasoningEffort)
        .filter(effort => supportedEfforts.has(effort));
      const defaultEffort = [config.model_reasoning_effort, selected.defaultReasoningEffort, efforts[0]]
        .find(effort => efforts.includes(effort));
      if (!defaultEffort) throw new Error('The selected Codex model has no supported thinking efforts.');
      this.model = { id: selected.model, name: selected.displayName, efforts, defaultEffort };
    } catch (error) {
      this.server?.close(error);
      this.error = error.message;
    } finally {
      this.loading = false;
      if (!this.disposed) this.onChange();
    }
  }

  send(draft, effort) {
    if (this.active || !this.model?.efforts.includes(effort) || !this.canUseWorkspace(this.cwd)) return false;
    const entry = { draft, effort, reply: '', status: 'inProgress', error: '' };
    const active = { entry, parts: new Map(), approvalItems: new Map() };
    this.active = active;
    this.entries.push(entry);
    this.error = '';
    this.onChange();
    void this.runTurn(active, draft, effort);
    return true;
  }

  async runTurn(active, draft, effort) {
    try {
      const server = this.server;
      if (!this.threadId) {
        const { thread } = await server.request('thread/start', { cwd: this.cwd, model: this.model.id });
        this.threadId = thread.id;
      }
      if (active.cancelled) {
        this.finish(active, 'interrupted');
        return;
      }
      const { turn } = await server.request('turn/start', {
        threadId: this.threadId,
        input: [{ type: 'text', text: draft, text_elements: [] }],
        effort,
      });
      if (this.active === active && turn.status === 'inProgress') {
        active.turnId = turn.id;
        if (active.cancelled) await this.interrupt(active);
      } else {
        this.finish(active, turn.status, turn.error?.message);
      }
    } catch (error) {
      this.finish(active, 'failed', error.message);
    }
  }

  async stop() {
    const active = this.active;
    if (!active || active.cancelled) return;
    active.cancelled = true;
    this.onChange();
    if (active.turnId) await this.interrupt(active);
  }

  async interrupt(active) {
    if (active.interrupting) return;
    active.interrupting = true;
    try {
      await this.server.request('turn/interrupt', { threadId: this.threadId, turnId: active.turnId });
    } catch (error) {
      if (this.active !== active) return;
      active.cancelled = false;
      active.interrupting = false;
      this.error = error.message;
      this.onChange();
    }
  }

  notify(method, params) {
    const active = this.active;
    if (!active || !params || params.threadId !== this.threadId) return;
    const turnId = params.turnId ?? params.turn?.id;
    if (active.turnId && active.turnId !== turnId) return;
    if (method === 'turn/started') {
      active.turnId = turnId;
      if (active.cancelled) void this.interrupt(active);
    } else if (method === 'item/started' &&
        ['commandExecution', 'fileChange'].includes(params.item?.type)) {
      active.approvalItems.set(params.item.id, params.item);
    } else if (method === 'item/agentMessage/delta') {
      active.parts.set(params.itemId, (active.parts.get(params.itemId) ?? '') + params.delta);
      this.updateReply(active);
    } else if (method === 'item/completed' && params.item?.type === 'agentMessage') {
      active.parts.set(params.item.id, params.item.text);
      this.updateReply(active);
    } else if (method === 'item/completed') {
      active.approvalItems.delete(params.item?.id);
    } else if (method === 'turn/completed') {
      for (const item of params.turn.items ?? []) {
        if (item.type === 'agentMessage') active.parts.set(item.id, item.text);
      }
      active.entry.reply = [...active.parts.values()].join('\n\n');
      this.finish(active, params.turn.status, params.turn.error?.message);
    }
  }

  updateReply(active) {
    active.entry.reply = [...active.parts.values()].join('\n\n');
    this.onChange();
  }

  finish(active, status, error = '') {
    if (this.active !== active) return;
    active.entry.status = status;
    active.entry.error = error;
    this.active = undefined;
    this.onChange();
  }

  async serverRequest(method, params) {
    if (method !== 'item/commandExecution/requestApproval' && method !== 'item/fileChange/requestApproval') {
      return undefined;
    }
    const active = this.active;
    if (!active || params?.threadId !== this.threadId || active.cancelled ||
        (active.turnId && params.turnId !== active.turnId)) return { decision: 'cancel' };
    const decision = await this.approve(method, params, active.approvalItems.get(params.itemId));
    return { decision: this.active === active && !active.cancelled ? decision : 'cancel' };
  }

  newConversation() {
    if (this.active) return;
    this.threadId = undefined;
    this.entries = [];
    this.onChange();
  }

  disconnect(error) {
    this.model = null;
    this.threadId = undefined;
    this.error = this.entries.length
      ? error.message + ' Reconnecting starts a new Codex thread.'
      : error.message;
    if (this.active) this.finish(this.active, 'failed', error.message);
    else if (!this.disposed) this.onChange();
  }

  dispose() {
    this.disposed = true;
    this.server?.close();
  }
}

module.exports = { CodexSession };
