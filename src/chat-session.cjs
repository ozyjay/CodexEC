const { turnText } = require('./handover.cjs');
const { isUsageLimit } = require('./chatgpt-assessment.cjs');

class ChatSession {
  constructor(connection, onChange, onSave = () => {}) {
    this.connection = connection;
    this.onChange = onChange;
    this.onSave = onSave;
    this.entries = [];
    this.historyRevision = 0;
    this.conversationRevision = 0;
  }

  snapshot() {
    return {
      type: 'chatState',
      entries: this.entries,
      historyRevision: this.historyRevision,
      conversationRevision: this.conversationRevision,
      busy: !!this.active,
      stopping: !!this.active?.signal.aborted,
    };
  }

  send(draft, effort, attachment) {
    const model = this.connection.chatModel;
    if (!model || this.active) return false;
    if (model.efforts.length ? !model.efforts.includes(effort) : effort !== '') return false;

    const history = this.entries.filter(entry => entry.status === 'completed').flatMap(entry => [
      { role: 'user', content: turnText(entry) },
      { role: 'assistant', content: entry.reply },
    ]);
    history.push({ role: 'user', content: turnText({ draft, attachment }) });
    const entry = { draft, effort, ...(attachment && { attachment }), reply: '', status: 'inProgress', error: '' };
    const controller = new AbortController();
    this.active = controller;
    this.entries.push(entry);
    this.onSave({ entries: this.entries });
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
      this.onSave({ entries: this.entries });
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
    this.entries = record?.entries ?? [];
    this.historyRevision++;
    this.conversationRevision++;
    this.onChange();
  }
}

module.exports = { ChatSession };
