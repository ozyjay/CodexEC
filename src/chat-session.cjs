const { randomUUID } = require('node:crypto');
const { Research } = require('./research.cjs');
const { OpenAI } = require('openai');
const { turnText } = require('./handover.cjs');
const { isUsageLimit } = require('./chatgpt-assessment.cjs');

const failureMessages = {
  timeout: 'ChatGPT sent no updates for two minutes.',
  network: 'The connection to ChatGPT was interrupted.',
  usage: 'ChatGPT plan usage is unavailable. Check your ChatGPT usage settings.',
  connection: 'Reconnect to ChatGPT to continue.',
  response: 'ChatGPT could not finish this reply.',
};

function failureReason(error, connected) {
  if (isUsageLimit(error)) return 'usage';
  if (!connected) return 'connection';
  if (error?.name === 'TimeoutError' || error instanceof OpenAI.APIConnectionTimeoutError) return 'timeout';
  if (error instanceof OpenAI.APIConnectionError) return 'network';
  return 'response';
}

// API messages and arbitrary field values can echo private request content.
const diagnosticCodes = new Set([
  'subscription_sharing_unsupported_capability', 'subscription_sharing_usage_limit_exceeded',
  'subscription_sharing_usage_unavailable', 'subscription_sharing_route_not_supported',
  'subscription_sharing_invalid_user', 'subscription_sharing_user_unavailable',
  'chatpass_v2_scope_not_authorized', 'chatpass_v2_invalid_authorization_context',
  'invalid_request_error', 'invalid_value', 'invalid_tool', 'invalid_function_parameters',
  'unsupported_value', 'unsupported_parameter', 'missing_required_parameter', 'model_not_found',
  'context_length_exceeded', 'rate_limit_exceeded', 'server_error', 'content_filter',
]);

function failureDetails(error) {
  const details = {};
  if (Number.isInteger(error.status) && error.status >= 400 && error.status <= 599) details.status = error.status;
  if (['response.failed','response.incomplete','error','stream.ended','response.empty'].includes(error.event)) {
    details.event = error.event;
  }
  if (['max_output_tokens','content_filter'].includes(error.incomplete)) details.incomplete = error.incomplete;
  if (typeof error.code === 'string') {
    details.code = diagnosticCodes.has(error.code) ? error.code : 'other';
  }
  if (typeof error.param === 'string') {
    details.param = /^(?:tools|input|model|reasoning|include|tool_choice)(?:\[\d{1,5}\]|\.(?:tools|type|name|parameters|effort|role|content|strict|description)){0,10}$/.test(error.param)
      ? error.param : 'other';
  }
  return details;
}

class ChatSession {
  constructor(connection, onChange, onSave = () => {}, onFailure = () => {}, log = () => {}) {
    this.connection = connection;
    this.onChange = onChange;
    this.onSave = onSave;
    this.onFailure = onFailure;
    this.log = log;
    this.access = {mode:'chat', web:false, files:false};
    this.attempt = 0;
    this.entries = [];
    this.historyRevision = 0;
    this.conversationRevision = 0;
  }

  setAccess({mode, files, web}) {
    if (this.active || !['chat','read','act'].includes(mode)) {
      this.log('Chat access ignored', {reason:this.active ? 'busy' : 'invalid', ...this.access});
      return false;
    }
    const previous = this.access.mode;
    this.access = {mode, web:mode !== 'chat' && web === true,
      files:mode !== 'chat' && files === true && !!this.workspace?.()};
    this.log('Chat access selected', {previous, ...this.access, requestedFiles:files === true,
      workspaceAvailable:!!this.workspace?.()});
    this.onChange();
    return true;
  }

  resetAccess(reason) {
    const previous = this.access.mode;
    this.access = {mode:'chat', web:false, files:false};
    this.log('Chat access reset', {reason, previous, ...this.access});
  }

  get continuationId() {
    const entry = this.entries.at(-1);
    if (!this.active && ['failed', 'interrupted'].includes(entry?.status) && entry.reply?.trim()) {
      return this.attempt;
    }
  }

  snapshot() {
    return {
      type: 'chatState', access:this.access, workspaceAvailable:!!this.workspace?.(), tasks:this.tasks?.(),
      continuationId: this.continuationId,
      entries: this.entries,
      historyRevision: this.historyRevision,
      conversationRevision: this.conversationRevision,
      busy: !!this.active,
      stopping: !!this.active?.signal.aborted,
    };
  }

  send(draft, effort, attachment, _task, options) {
    return this.start({ id: randomUUID(), draft, ...(this.access.mode === 'act' && {proposal:true}), ...(attachment && { attachment }), reply: '' }, effort, false, options);
  }

  continueReply({ continuationId, modelId, effort }) {
    if (!Number.isSafeInteger(continuationId) || continuationId !== this.continuationId ||
        modelId !== this.connection.chatModel?.id) return false;
    return this.start(this.entries.at(-1), effort, true);
  }

  start(entry, effort, continuing = false, options = {}) {
    const model = this.connection.chatModel;
    if (!model || this.active) return false;
    if (model.efforts.length ? !model.efforts.includes(effort) : effort !== '') return false;

    const tasks = this.tasks?.() ?? [];
    const history = this.entries.flatMap((entry, index) => entry.status !== 'completed' ? [] : [
      { role: 'user', content: turnText(entry) },
      { role: 'assistant', content: entry.reply },
      ...tasks.filter(task => task.index === index && task.share !== false && task.summary)
        .map(task => ({role:'assistant',content:'Codex task result · ' + task.summary})),
    ]);
    history.push({ role: 'user', content: turnText(entry) });
    if (continuing) {
      history.push({ role: 'assistant', content: entry.reply }, {
        role: 'user',
        content: 'Continue your interrupted answer exactly where it stopped. Return only the remaining text, including any necessary leading whitespace. Do not repeat or introduce the continuation.',
      });
    } else {
      this.entries.push(entry);
    }
    Object.assign(entry, { effort, status: 'inProgress', error: '' });
    const controller = new AbortController();
    this.active = controller;
    this.attempt++;
    const continuationRevision = continuing ? this.historyRevision : undefined;
    this.onSave({ entries: this.entries }, continuationRevision);
    this.onChange();
    void this.runTurn(entry, model, history, controller, continuationRevision, options);
    return true;
  }

  async runTurn(entry, model, history, controller, continuationRevision, options) {
    const { signal } = controller;
    const prefix = entry.reply;
    const attempt = this.attempt;
    const started = Date.now();
    const usage = [];
    let toolCalls = 0;
    try {
      const access = this.access;
      const root = this.workspace?.();
      const research = continuationRevision !== undefined || access.mode === 'chat' ? undefined :
        new Research(access, root, () => this.access === access && (!access.files || (!!root && this.workspace() === root)), ref => {
          if (signal.aborted) return;
          entry.references ??= [];
          if (!entry.references.some(r => JSON.stringify(r) === JSON.stringify(ref))) {
            entry.references.push(ref);
            this.onChange();
          }
        }, (tool, outcome) => {
          toolCalls++;
          this.log('Chat research tool', {attempt, tool, outcome});
        });
      this.log('Chat reply started', {attempt, ...access, workspaceAvailable:!!root,
        continuation:continuationRevision !== undefined,
        tools:research ? [...(access.web ? ['web_search'] : []), ...(access.files ? ['workspace'] : [])] : []});
      const reply = await this.connection.reply(model, history, entry.effort, signal, delta => {
        if (signal.aborted) return;
        entry.reply += delta;
        this.onChange();
      }, research, u => usage.push(u));
      signal.throwIfAborted();
      if (reply) entry.reply = prefix + reply;
      if (!entry.reply.slice(prefix.length).trim()) {
        if (research?.emptyOutput) this.log('Chat empty output', {attempt, types:research.emptyOutput});
        throw Object.assign(new Error('Empty response.'), {event:'response.empty'});
      }
      entry.status = 'completed';
      this.historyRevision++;
    } catch (error) {
      entry.status = signal.aborted ? 'interrupted' : 'failed';
      if (!signal.aborted) {
        const reason = failureReason(error, this.connection.chatModel);
        entry.error = failureMessages[reason];
        const details = failureDetails(error);
        if (continuationRevision === undefined && details.code === 'subscription_sharing_unsupported_capability' && this.access.web && this.access.files &&
            /^(tools|input\[0\]\.tools)/.test(details.param)) {
          entry.error = 'ChatGPT rejected a research tool. Try enabling just one of the two tools.';
        }
        this.onFailure(reason, attempt, details);
      }
    } finally {
      this.metrics?.record('chat', {...options, start:started, model:model.id, effort:entry.effort,
        turn:entry.id, origin:continuationRevision !== undefined ? entry.id : options.origin,
        status:entry.status, chars:entry.attachment?.text.length, usage:entry.status === 'completed' ? usage : [...usage, undefined]});
      this.log('Chat reply finished', {attempt, status:entry.status, toolCalls, elapsedMs:Date.now()-started});
      this.active = undefined;
      this.onSave({ entries: this.entries }, continuationRevision);
      this.onChange();
    }
  }

  stop() {
    if (!this.active || this.active.signal.aborted) return;
    this.active.abort();
    this.onChange();
  }

  newConversation() {
    this.restoreConversation();
  }

  restoreConversation(record) {
    if (this.active) return;
    this.resetAccess(record ? 'conversation restored' : 'new conversation');
    this.entries = record?.entries ?? [];
    this.historyRevision++;
    this.attempt++;
    this.conversationRevision++;
    this.onChange();
  }
}

module.exports = { ChatSession };
