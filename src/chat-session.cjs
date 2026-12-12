const { isUsageLimit } = require('./chatgpt-assessment.cjs');

class ChatSession {
  constructor(connection, onChange) {
    this.connection = connection;
    this.onChange = onChange;
    this.entries = [];
    this.historyRevision = 0;
  }

  snapshot() {
    return {
      type: 'chatState',
      entries: this.entries,
      historyRevision: this.historyRevision,
      busy: !!this.active,
      stopping: !!this.active?.signal.aborted,
    };
  }

  send(draft, effort) {
    const model = this.connection.chatModel;
    if (!model || this.active) return false;
    if (model.efforts.length ? !model.efforts.includes(effort) : effort !== '') return false;

    const history = this.entries.filter(entry => entry.status === 'completed').flatMap(entry => [
      { role: 'user', content: entry.draft },
      { role: 'assistant', content: entry.reply },
    ]);
    history.push({ role: 'user', content: draft });
    const entry = { draft, effort, reply: '', status: 'inProgress', error: '' };
    const controller = new AbortController();
    this.active = controller;
    this.entries.push(entry);
    this.onChange();
    void this.runTurn(entry, model, history, controller);
    return true;
  }

  async runTurn(entry, model, history, controller) {
    const { signal } = controller;
    try {
      const reply = await this.connection.reply(model, history, entry.effort, signal, delta => {
        if (signal.aborted) return;
        entry.reply += delta;
        this.onChange();
      });
      signal.throwIfAborted();
      entry.reply = reply || entry.reply;
      if (!entry.reply.trim()) throw new Error('Empty response.');
      entry.status = 'completed';
      this.historyRevision++;
    } catch (error) {
      entry.status = signal.aborted ? 'interrupted' : 'failed';
      if (!signal.aborted) {
        entry.error = isUsageLimit(error) ? 'ChatGPT plan usage is unavailable. Check your ChatGPT usage settings.'
          : !this.connection.chatModel ? 'Reconnect to ChatGPT, then send your message again.'
            : 'ChatGPT could not finish this reply. You can send your message again.';
      }
    } finally {
      this.active = undefined;
      this.onChange();
    }
  }

  stop() {
    if (!this.active || this.active.signal.aborted) return;
    this.active.abort();
    this.onChange();
  }

  newConversation() {
    if (this.active) return;
    this.entries = [];
    this.historyRevision++;
    this.onChange();
  }
}

module.exports = { ChatSession };
