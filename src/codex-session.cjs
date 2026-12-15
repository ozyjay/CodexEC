const { turnText } = require('./handover.cjs');
const { AppServer } = require('./app-server.cjs');
const { CodexClient, validEvent } = require('./codex-client.cjs');
const { RequestCoordinator, supported } = require('./requests.cjs');
const path = require('node:path');
const { realpath } = require('node:fs/promises');
const { modelEfforts } = require('./model-efforts.cjs');

const supportedEfforts = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']);
const activityTypes = new Set(['commandExecution', 'fileChange', 'webSearch', 'mcpToolCall']);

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
    this.requests = new RequestCoordinator();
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
      needsLogin: this.needsLogin, cwd: this.cwd,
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
      await this.locate(async ({executable, cwd}) => {
        const physicalCwd = await realpath(cwd);
        if (this.disposed || !this.canUseWorkspace(cwd)) throw Error('Workspace unavailable.');
        const server = new AppServer(executable, cwd, {
          onNotification: (method, params) => {
            if (this.server !== server || !validEvent(method, params)) return;
            if (method === 'account/login/completed') this.loginComplete?.(params);
            else if (method === 'serverRequest/resolved') this.requests.resolve(params.requestId);
            else this.notify(method, params);
          },
          onRequest: (method, params, id) => this.server === server ? this.serverRequest(method, params, id) : undefined,
          onClose: error => { if (this.server === server) this.disconnect(error); },
        });
        this.server = server;
        this.cwd = cwd;
        this.activityDirectories = [cwd, physicalCwd];
        try {
          await server.initialise(this.version);
          await this.refresh();
          this.error = '';
        } catch (error) {
          server.close(error);
          throw error;
        }
      });
      this.onConnected?.();
    } catch (error) {
      this.server?.close(error);
      this.error = error.message;
    } finally {
      this.loading = false;
      if (!this.disposed) this.onChange();
    }
  }

  get client() { return new CodexClient(this.server); }

  async refresh() {
    const client = this.client;
    const { config } = await client.config(this.cwd);
    const account = usesOpenaiProvider(config) ? await client.account() : {};
    const models = [];
    const seen = new Set();
    let cursor = null;
    do {
      if (seen.has(cursor)) throw Error('Invalid Codex model pagination.');
      seen.add(cursor);
      const page = await client.models(cursor, !!config.model);
      models.push(...page.data);
      cursor = page.nextCursor;
    } while (cursor);
    this.needsLogin = !!account.requiresOpenaiAuth && !account.account;
    this.configureModels(config, models, account.account?.type);
    this.tools = [];
    void this.discoverTools(client).catch(() => {});
  }

  async discoverTools(client) {
    let cursor = null;
    const seen = new Set();
    do {
      seen.add(cursor);
      const page = await client.tools(cursor);
      if (client.transport !== this.server || this.server.closed) return;
      this.tools.push(...page.data.map(s => ({name:s.name, auth:s.authStatus, tools:Object.keys(s.tools)})));
      cursor = page.nextCursor;
    } while (cursor && !seen.has(cursor));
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

  send(draft, effort, attachment, task) {
    if (this.active || this.loginComplete || this.needsLogin || !this.model || !this.canUseWorkspace(this.cwd)) return false;
    const validEffort = this.model.efforts.length ? this.model.efforts.includes(effort) : effort === '';
    if (!validEffort) return false;
    if (this.threadId && this.threadCwd && this.threadCwd !== this.cwd) {
      this.error = 'Open the original workspace folder to continue this Codex conversation.';
      this.onChange();
      return false;
    }
    const entry = { draft, effort, ...(task && {taskId:task.id}), ...(attachment && { attachment }), reply: '', status: 'inProgress', error: '', activities: [] };
    const active = { entry, task, parts: new Map(), approvalItems: new Map(), taskStatus: 'Starting task…' };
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
      const client = this.client;
      if (active.task) {
        await active.task.persist();
        if (this.active !== active) return;
        if (active.cancelled) return this.finish(active, 'interrupted');
      }
      if (!this.threadId) {
        const { thread } = await client.start(this.cwd, this.model.id);
        if (this.active !== active) return;
        this.threadId = thread.id;
        this.threadCwd = this.cwd;
        this.threadLoaded = true;
        this.saveConversation();
      } else if (!this.threadLoaded) {
        await client.resume(this.threadId, this.cwd, this.model.id);
        if (this.active !== active) return;
        this.threadLoaded = true;
      }
      if (active.task) await active.task.beforeTurn(this.threadId);
      if (this.active !== active) return;
      if (active.cancelled) {
        this.finish(active, 'interrupted');
        return;
      }
      active.dispatched = true;
      const { turn } = await client.turn(this.threadId, this.model.id, draft, effort, active.task?.id);
      if (this.active === active && turn.status === 'inProgress') {
        active.turnId = turn.id;
        active.task?.running(active.turnId);
        if (active.taskStatus === 'Starting task…') this.setTaskStatus(active, 'Waiting for Codex…');
        if (active.cancelled) await this.interrupt(active);
      } else {
        this.finishTurn(active, turn);
      }
    } catch (error) {
      this.finish(active, active.task && active.dispatched && !error.rejected ? 'unknown' : 'failed', error.message);
    }
  }

  async stop() {
    const active = this.active;
    if (!active || active.cancelled) return;
    active.cancelled = true;
    this.requests.clear();
    this.onChange();
    if (active.turnId) await this.interrupt(active);
  }

  async interrupt(active) {
    if (active.interrupting) return;
    active.interrupting = true;
    try {
      await this.client.interrupt(this.threadId, active.turnId);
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
    if (!active?.dispatched || !params || params.threadId !== this.threadId) return;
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
      active.task?.running(active.turnId);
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
      this.recordActivity(active, params.item, method === 'item/started');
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

  recordActivity(active, item, starting = false) {
    const command = item.type === 'commandExecution';
    const directories = this.activityDirectories;
    const tool = item.type === 'webSearch' || item.type === 'mcpToolCall';
    const lines = tool ? [item.type === 'webSearch' ? item.query || 'Web search' : item.server + ' · ' + item.tool] : command ? [item.command] : item.changes.map(change => {
      const file = displayPath(change.path, directories);
      return change.kind.move_path ? file + ' → ' + displayPath(change.kind.move_path, directories) : file;
    });
    const activity = {
      id: item.id,
      kind: tool ? 'tool' : command ? 'command' : 'files',
      status: item.status ?? (starting ? 'inProgress' : 'completed'),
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
    active.turnId = turn.id;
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
    this.requests.clear();
    active.entry.status = status;
    active.entry.error = status === 'unknown' ? 'Outcome unknown. Review the task in Chat before retrying.' : turnErrorMessage(error);
    if (status === 'completed' && active.entry.reply.trim()) this.historyRevision++;
    for (const activity of active.entry.activities) {
      if (activity.status === 'inProgress') activity.status = status === 'interrupted' ? 'interrupted' : 'incomplete';
    }
    this.active = undefined;
    active.task?.finish(active.entry, active.turnId);
    this.saveConversation();
    this.onChange();
  }

  async serverRequest(method, params, id) {
    const active = this.active;
    if (!params || typeof params.threadId !== 'string') return;
    if (!supported.has(method)) {
      this.error = 'This Codex interaction is unsupported. Check the runtime version.';
      this.onChange();
      return;
    }
    const valid = () => !!active && this.active === active && !active.cancelled && this.canUseWorkspace(this.cwd)
      && params?.threadId === this.threadId && !!active.turnId && active.turnId === params.turnId
      && (!method.startsWith('item/') || typeof params.itemId === 'string')
      && (!method.startsWith('item/fileChange') || active.approvalItems.has(params.itemId))
      && (!params.itemId || !active.entry.activities.some(a => a.id === params.itemId && a.status !== 'inProgress'));
    return this.requests.handle(id, method, valid, async signal => {
      this.setTaskStatus(active, 'Waiting for your input…');
      try {
        return await this.approve(method, params, active.approvalItems.get(params.itemId), signal);
      } catch {
        if (!signal.aborted) {
          this.error = 'Could not display this Codex interaction.';
          this.onChange();
        }
      } finally {
        if (valid()) this.setTaskStatus(active, 'Working…');
      }
    });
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
    this.needsLogin = false;
    this.tools = [];
    this.loginComplete?.({error:error.message});
    this.requests.clear();
    this.models.clear();
    this.automaticModel = undefined;
    this.model = null;
    this.threadLoaded = false;
    this.error = this.threadId
      ? error.message + ' Reconnect to continue this Codex conversation.'
      : error.message;
    if (this.active) this.finish(this.active, this.active.task && this.active.dispatched ? 'unknown' : 'failed', error.message);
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
