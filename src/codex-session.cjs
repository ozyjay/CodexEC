const { turnText } = require('./handover.cjs');
const { AppServer } = require('./app-server.cjs');
const path = require('node:path');
const { realpath } = require('node:fs/promises');
const { modelEfforts } = require('./model-efforts.cjs');

const supportedEfforts = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']);
const activityTypes = new Set(['commandExecution', 'fileChange']);

function displayPath(file, directories) {
  if (!path.isAbsolute(file)) return file;
  for (const cwd of directories) {
    const relative = path.relative(cwd, file);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) continue;
    return relative || '.';
  }
  return file;
}

function findModel(models, id) {
  return models.find(model => model.model === id || model.id === id);
}

function usesOpenaiProvider(config) {
  return config.model_provider == null || config.model_provider === 'openai';
}

function resolveModel(config, models, accountType) {
  const configured = config.model ? findModel(models, config.model) : undefined;
  const openaiProvider = usesOpenaiProvider(config);
  const useCatalogue = openaiProvider && accountType !== 'apiKey';
  const unavailableModel = useCatalogue && !configured ? config.model : undefined;
  const selected = configured ?? (!config.model || unavailableModel
    ? models.find(model => model.isDefault && !model.hidden) ?? models.find(model => !model.hidden)
    : undefined);
  const id = selected?.model ?? (!unavailableModel ? config.model : undefined);
  if (!id && unavailableModel) throw new Error('The configured model is unavailable and Codex listed no alternative.');
  if (!id) throw new Error('Codex did not return a model. Check your Codex configuration.');
  const documentedEfforts = !selected && openaiProvider && accountType === 'apiKey' ? modelEfforts.get(id) : undefined;
  const advertisedEfforts = selected?.supportedReasoningEfforts?.map(option => option.reasoningEffort);
  const efforts = (advertisedEfforts ?? documentedEfforts ?? []).filter(effort =>
    supportedEfforts.has(effort) || (advertisedEfforts && effort === 'max'));
  const modelDefault = documentedEfforts ? 'medium' : selected?.defaultReasoningEffort;
  const defaultEffort = [config.model_reasoning_effort, modelDefault, efforts[0]]
    .find(effort => efforts.includes(effort)) ?? '';
  return { id, name: selected?.displayName ?? id, efforts, defaultEffort, ...(unavailableModel ? { unavailableModel } : {}) };
}

function turnErrorMessage(message) {
  if (!message?.startsWith('{')) return message;
  try {
    const { error } = JSON.parse(message) ?? {};
    if (error?.subreason === 'model_not_in_accessible_catalog') {
      return 'This task model is unavailable for your Codex account.';
    }
  } catch {
    // Keep messages that are not structured errors.
  }
  return message;
}

class CodexSession {
  constructor({ locate, canUseWorkspace, version, onChange, approve, modelPreference = '', onSave = () => {} }) {
    this.modelPreference = modelPreference;
    this.models = new Map();
    this.locate = locate;
    this.canUseWorkspace = canUseWorkspace;
    this.version = version;
    this.onChange = onChange;
    this.approve = approve;
    this.onSave = onSave;
    this.entries = [];
    this.historyRevision = 0;
    this.conversationRevision = 0;
    this.threadLoaded = false;
    this.model = null;
    this.error = '';
    this.loading = false;
    this.disposed = false;
  }

  snapshot() {
    return {
      type: 'codexState',
      model: this.model,
      automaticModel: this.automaticModel?.name,
      modelPreference: this.modelPreference,
      modelOptions: Array.from(this.models.values(), ({ id, name }) => ({ id, name })),
      entries: this.entries,
      historyRevision: this.historyRevision,
      conversationRevision: this.conversationRevision,
      error: this.error,
      loading: this.loading,
      busy: !!this.active,
      stopping: !!this.active?.cancelled,
      taskStatus: this.active?.cancelled ? 'Stopping…' : this.active?.taskStatus ?? '',
    };
  }

  async connect() {
    if (this.loading || this.model || this.disposed) return;
    this.error = '';
    this.loading = true;
    this.onChange();
    try {
      const { executable, cwd } = await this.locate();
      const physicalCwd = await realpath(cwd);
      if (this.disposed) return;
      this.server = new AppServer(executable, cwd, {
        onNotification: (method, params) => this.notify(method, params),
        onRequest: (method, params) => this.serverRequest(method, params),
        onClose: error => this.disconnect(error),
      });
      this.cwd = cwd;
      this.activityDirectories = [cwd, physicalCwd];
      await this.server.initialise(this.version);
      const { config } = await this.server.request('config/read', { cwd });
      const models = [];
      let cursor = null;
      do {
        const page = await this.server.request('model/list', { cursor, includeHidden: !!config.model });
        models.push(...page.data);
        cursor = page.nextCursor;
      } while (cursor);
      const accountType = config.model && usesOpenaiProvider(config) && !findModel(models, config.model)
        ? (await this.server.request('account/read', { refreshToken: false })).account?.type
        : undefined;
      this.configureModels(config, models, accountType);
    } catch (error) {
      this.server?.close(error);
      this.error = error.message;
    } finally {
      this.loading = false;
      if (!this.disposed) this.onChange();
    }
  }

  configureModels(config, models, accountType) {
    this.automaticModel = resolveModel(config, models, accountType);
    this.models.clear();
    for (const item of models) {
      if (item.hidden || !item.model) continue;
      const model = resolveModel({ ...config, model: item.model }, [item], accountType);
      this.models.set(model.id, model);
    }
    this.model = this.models.get(this.modelPreference) ?? this.automaticModel;
  }

  selectModel(id) {
    if (this.active || this.loading || !this.model || this.disposed) return false;
    const model = id === '' ? this.automaticModel : this.models.get(id);
    if (!model) return false;
    this.modelPreference = id;
    this.model = model;
    this.error = '';
    this.onChange();
    return true;
  }

  send(draft, effort, attachment) {
    if (this.active || !this.model || !this.canUseWorkspace(this.cwd)) return false;
    const validEffort = this.model.efforts.length ? this.model.efforts.includes(effort) : effort === '';
    if (!validEffort) return false;
    if (this.threadId && this.threadCwd && this.threadCwd !== this.cwd) {
      this.error = 'Open the original workspace folder to continue this Codex conversation.';
      this.onChange();
      return false;
    }
    const entry = { draft, effort, ...(attachment && { attachment }), reply: '', status: 'inProgress', error: '', activities: [] };
    const active = { entry, parts: new Map(), approvalItems: new Map(), taskStatus: 'Starting task…' };
    this.active = active;
    this.entries.push(entry);
    this.saveConversation();
    this.error = '';
    this.onChange();
    void this.runTurn(active, turnText(entry), effort);
    return true;
  }

  async runTurn(active, draft, effort) {
    try {
      const server = this.server;
      if (!this.threadId) {
        const { thread } = await server.request('thread/start', { cwd: this.cwd, model: this.model.id });
        if (this.active !== active) return;
        this.threadId = thread.id;
        this.threadCwd = this.cwd;
        this.threadLoaded = true;
        this.saveConversation();
      } else if (!this.threadLoaded) {
        await server.request('thread/resume', { threadId: this.threadId, cwd: this.cwd, model: this.model.id });
        if (this.active !== active) return;
        this.threadLoaded = true;
      }
      if (active.cancelled) {
        this.finish(active, 'interrupted');
        return;
      }
      const { turn } = await server.request('turn/start', {
        threadId: this.threadId,
        model: this.model.id,
        input: [{ type: 'text', text: draft, text_elements: [] }],
        ...(effort ? { effort } : {}),
      });
      if (this.active === active && turn.status === 'inProgress') {
        active.turnId = turn.id;
        if (active.taskStatus === 'Starting task…') this.setTaskStatus(active, 'Waiting for Codex…');
        if (active.cancelled) await this.interrupt(active);
      } else {
        this.finishTurn(active, turn);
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
    if (method === 'thread/status/changed') {
      const flags = params.status?.activeFlags ?? [];
      if (flags.includes('waitingOnApproval')) this.setTaskStatus(active, 'Waiting for your approval…');
      else if (flags.includes('waitingOnUserInput')) this.setTaskStatus(active, 'Waiting for your input…');
      return;
    }
    const turnId = params.turnId ?? params.turn?.id;
    if (!turnId || (active.turnId && active.turnId !== turnId)) return;
    if (method === 'turn/started') {
      active.turnId = turnId;
      this.setTaskStatus(active, 'Waiting for Codex…');
      if (active.cancelled) void this.interrupt(active);
      return;
    }
    if (!active.turnId) return;
    if (method === 'error') {
      if (params.willRetry) {
        const reason = params.error?.codexErrorInfo === 'serverOverloaded'
          ? 'OpenAI servers are busy.' : 'The connection was interrupted.';
        this.setTaskStatus(active, reason + ' Codex will retry automatically.');
      } else this.setTaskStatus(active, 'Codex reported an error. Waiting for the task to finish…');
      return;
    }
    if (method === 'item/started') {
      const labels = {
        reasoning: 'Thinking…', agentMessage: 'Writing a response…',
        commandExecution: 'Running a command…', fileChange: 'Editing files…',
        mcpToolCall: 'Using a tool…', webSearch: 'Searching the web…',
      };
      this.setTaskStatus(active, labels[params.item?.type] ?? 'Working…');
    }
    if (method === 'item/reasoning/summaryTextDelta') {
      this.setTaskStatus(active, 'Thinking…');
    }
    if ((method === 'item/started' || method === 'item/completed') && activityTypes.has(params.item?.type)) {
      if (method === 'item/started') active.approvalItems.set(params.item.id, params.item);
      else active.approvalItems.delete(params.item.id);
      this.recordActivity(active, params.item);
      this.onChange();
    } else if (method === 'item/agentMessage/delta') {
      active.parts.set(params.itemId, (active.parts.get(params.itemId) ?? '') + params.delta);
      this.updateReply(active);
    } else if (method === 'item/completed' && params.item?.type === 'agentMessage') {
      active.parts.set(params.item.id, params.item.text);
      this.updateReply(active);
    } else if (method === 'turn/completed') {
      this.finishTurn(active, params.turn);
    }
  }

  recordActivity(active, item) {
    const command = item.type === 'commandExecution';
    const directories = this.activityDirectories;
    const lines = command ? [item.command] : item.changes.map(change => {
      const file = displayPath(change.path, directories);
      return change.kind.move_path ? file + ' → ' + displayPath(change.kind.move_path, directories) : file;
    });
    const activity = {
      id: item.id,
      kind: command ? 'command' : 'files',
      status: item.status,
      lines,
      exitCode: command ? item.exitCode : null,
    };
    const activities = active.entry.activities;
    const index = activities.findIndex(previous => previous.id === item.id);
    if (index === -1) activities.push(activity);
    else activities[index] = activity;
  }

  finishTurn(active, turn) {
    if (this.active !== active) return;
    for (const item of turn.items ?? []) {
      if (item.type === 'agentMessage') active.parts.set(item.id, item.text);
      if (activityTypes.has(item.type)) this.recordActivity(active, item);
    }
    active.entry.reply = [...active.parts.values()].join('\n\n');
    this.finish(active, turn.status, turn.error?.message);
  }

  updateReply(active) {
    active.entry.reply = [...active.parts.values()].join('\n\n');
    active.taskStatus = 'Writing a response…';
    this.onChange();
  }

  setTaskStatus(active, status) {
    if (this.active !== active || active.taskStatus === status) return;
    active.taskStatus = status;
    this.onChange();
  }

  finish(active, status, error = '') {
    if (this.active !== active) return;
    active.entry.status = status;
    active.entry.error = turnErrorMessage(error);
    if (status === 'completed' && active.entry.reply.trim()) this.historyRevision++;
    for (const activity of active.entry.activities) {
      if (activity.status === 'inProgress') activity.status = status === 'interrupted' ? 'interrupted' : 'incomplete';
    }
    this.active = undefined;
    this.saveConversation();
    this.onChange();
  }

  async serverRequest(method, params) {
    if (method !== 'item/commandExecution/requestApproval' && method !== 'item/fileChange/requestApproval') {
      return undefined;
    }
    const active = this.active;
    if (!active || params?.threadId !== this.threadId || active.cancelled ||
        (active.turnId && params.turnId !== active.turnId)) return { decision: 'cancel' };
    this.setTaskStatus(active, 'Waiting for your approval…');
    const decision = await this.approve(method, params, active.approvalItems.get(params.itemId));
    if (this.active === active) this.setTaskStatus(active, 'Working…');
    return { decision: this.active === active && !active.cancelled ? decision : 'cancel' };
  }

  newConversation() {
    this.restoreConversation();
  }

  restoreConversation(record) {
    if (this.active) return;
    this.threadId = record?.threadId;
    this.threadCwd = record?.cwd;
    this.threadLoaded = false;
    this.entries = (record?.entries ?? []).map(entry =>
      entry.error ? { ...entry, error: turnErrorMessage(entry.error) } : entry);
    if (this.model) this.error = '';
    this.historyRevision++;
    this.conversationRevision++;
    this.onChange();
  }

  disconnect(error) {
    this.models.clear();
    this.automaticModel = undefined;
    this.model = null;
    this.threadLoaded = false;
    this.error = this.threadId
      ? error.message + ' Reconnect to continue this Codex conversation.'
      : error.message;
    if (this.active) this.finish(this.active, 'failed', error.message);
    else if (!this.disposed) this.onChange();
  }

  saveConversation() {
    this.onSave({ entries: this.entries, threadId: this.threadId, cwd: this.threadCwd });
  }

  dispose() {
    this.disposed = true;
    this.server?.close();
  }
}

module.exports = { CodexSession, resolveModel };
