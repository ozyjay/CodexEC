/** @typedef {import('../protocol/ClientRequest').ClientRequest} Request */
/** @typedef {import('../protocol/ServerNotification').ServerNotification} Notification */
/** @typedef {{request(method:string,params:unknown):Promise<any>}} Transport */

/** @param {any} item */
function validItem(item) {
  if (!item || typeof item.id !== 'string' || typeof item.type !== 'string') return false;
  switch (item.type) {
    case 'commandExecution': return typeof item.command === 'string';
    case 'agentMessage': return typeof item.text === 'string';
    case 'fileChange': return Array.isArray(item.changes) &&
      item.changes.every(/** @param {any} c */ c => typeof c?.path === 'string' && !!c.kind && (c.kind.move_path == null || typeof c.kind.move_path === 'string'));
    default: return true;
  }
}

/** @param {any} turn */
function validTurn(turn) {
  return typeof turn?.id === 'string' && ['inProgress','completed','failed','interrupted'].includes(turn.status)
    && (turn.items === undefined || (Array.isArray(turn.items) && turn.items.every(validItem)));
}

/** @param {Notification['method']} method @param {any} params */
function validEvent(method, params) {
  if (!params || typeof params !== 'object') return false;
  switch (method) {
    case 'account/login/completed': return typeof params.loginId === 'string' && typeof params.success === 'boolean';
    case 'turn/started': return validTurn(params.turn) && params.turn.status === 'inProgress';
    case 'turn/completed': return validTurn(params.turn) && params.turn.status !== 'inProgress';
    case 'item/started': case 'item/completed': return validItem(params.item);
    case 'item/agentMessage/delta': return typeof params.delta === 'string' && typeof params.itemId === 'string';
    case 'thread/tokenUsage/updated': return typeof params.turnId === 'string' &&
      typeof params.threadId === 'string' && !!params.tokenUsage?.total;
    case 'thread/status/changed': return !params.status?.activeFlags || Array.isArray(params.status.activeFlags);
    case 'serverRequest/resolved': case 'error': case 'item/reasoning/summaryTextDelta': return true;
    default: return false;
  }
}

class CodexClient {
  /** @param {Transport} transport */
  constructor(transport) { this.transport = transport; }

  /**
   * @template {Request['method']} M
   * @param {M} method
   * @param {Extract<Request,{method:M}>['params']} params
   * @param {(value:any)=>boolean} [valid]
   */
  async call(method, params, valid = () => true) {
    const value = await this.transport.request(method, params);
    if (!value || typeof value !== 'object' || !valid(value)) throw Error('Invalid Codex response to ' + method);
    return value;
  }

  /** @param {string} cwd @returns {Promise<import('../protocol/v2/ConfigReadResponse').ConfigReadResponse>} */
  config(cwd) { return this.call('config/read', { cwd }, r => !!r.config && typeof r.config === 'object'); }
  /** @param {string|null} cursor @param {boolean} includeHidden @returns {Promise<import('../protocol/v2/ModelListResponse').ModelListResponse>} */
  models(cursor, includeHidden) {
    return this.call('model/list', {cursor, includeHidden}, r => Array.isArray(r.data) &&
      r.data.every(/** @param {any} m */ m => typeof m?.model === 'string' && Array.isArray(m.supportedReasoningEfforts)));
  }
  /** @returns {Promise<import('../protocol/v2/GetAccountResponse').GetAccountResponse>} */
  account() { return this.call('account/read', {refreshToken:false}, r => 'account' in r); }
  /** @returns {Promise<import('../protocol/v2/LoginAccountResponse').LoginAccountResponse>} */
  login() { return this.call('account/login/start', {type:'chatgpt'}, r => typeof r.loginId === 'string' && typeof r.authUrl === 'string'); }
  /** @param {string} loginId @returns {Promise<import('../protocol/v2/CancelLoginAccountResponse').CancelLoginAccountResponse>} */
  cancelLogin(loginId) { return this.call('account/login/cancel', {loginId}); }
  /** @param {string|null} cursor @returns {Promise<import('../protocol/v2/ListMcpServerStatusResponse').ListMcpServerStatusResponse>} */
  tools(cursor) { return this.call('mcpServerStatus/list', {cursor}, r => Array.isArray(r.data)); }
  /** @param {string} cwd @param {string} model @param {string} developerInstructions @returns {Promise<import('../protocol/v2/ThreadStartResponse').ThreadStartResponse>} */
  start(cwd, model, developerInstructions) { return this.call('thread/start', {cwd, model, developerInstructions}, r => typeof r.thread?.id === 'string'); }
  /** @param {string} threadId @param {string} cwd @param {string} model @param {string} developerInstructions @returns {Promise<import('../protocol/v2/ThreadResumeResponse').ThreadResumeResponse>} */
  resume(threadId, cwd, model, developerInstructions) { return this.call('thread/resume', {threadId, cwd, model, developerInstructions}, r => r.thread?.id === threadId); }
  /** @param {string} threadId @returns {Promise<import('../protocol/v2/ThreadReadResponse').ThreadReadResponse>} */
  read(threadId) { return this.call('thread/read', {threadId, includeTurns:true}, r =>
    r.thread?.id === threadId && Array.isArray(r.thread.turns) && r.thread.turns.every(validTurn)); }
  /** @param {string} threadId @param {string} model @param {string} text
   * @param {import('../protocol/ReasoningEffort').ReasoningEffort|''} effort @param {string} [clientUserMessageId] @returns {Promise<import('../protocol/v2/TurnStartResponse').TurnStartResponse>} */
  turn(threadId, model, text, effort, clientUserMessageId) {
    return this.call('turn/start', {threadId, model, input:[{type:'text', text, text_elements:[]}],
      ...(effort && {effort}), ...(clientUserMessageId && {clientUserMessageId})}, r => validTurn(r.turn));
  }
  /** @param {string} threadId @param {string} turnId @returns {Promise<import('../protocol/v2/TurnInterruptResponse').TurnInterruptResponse>} */
  interrupt(threadId, turnId) { return this.call('turn/interrupt', {threadId, turnId}); }
}

module.exports = { CodexClient, validEvent };
