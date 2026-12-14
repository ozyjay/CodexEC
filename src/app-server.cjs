const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');

class AppServer {
  constructor(executable, cwd, { onNotification, onRequest, onClose }) {
    this.pending = new Map();
    this.nextId = 0;
    this.closed = false;
    this.child = spawn(executable, ['app-server', '--listen', 'stdio://'], {
      cwd,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const lines = createInterface({ input: this.child.stdout });
    lines.on('line', line => {
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        this.close(new Error('Codex App Server returned invalid JSON.'));
        return;
      }
      if (!message || typeof message !== 'object') return;
      if (typeof message.method === 'string') {
        if (message.id === undefined) {
          onNotification(message.method, message.params);
        } else {
          this.handleRequest(message, onRequest);
        }
        return;
      }
      this.pending.get(message.id)?.(message);
    });
    this.child.on('error', error => this.close(error));
    this.child.stdin.on('error', error => this.close(error));
    this.child.on('close', code => this.close(new Error(`Codex App Server exited (${code ?? 'signal'}).`)));
    this.onClose = onClose;
  }

  async initialise(version) {
    await this.request('initialize', {
      clientInfo: { name: 'thinkdial', title: 'ThinkDial', version },
      capabilities: null,
    });
    this.write({ method: 'initialized' });
  }

  request(method, params) {
    if (this.closed) return Promise.reject(new Error('Codex App Server is disconnected.'));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.close(new Error(`Codex App Server timed out during ${method}.`));
      }, 30000);
      this.pending.set(id, message => {
        clearTimeout(timeout);
        this.pending.delete(id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      this.write({ id, method, params });
    });
  }

  async handleRequest({ id, method, params }, onRequest) {
    try {
      const result = await onRequest(method, params);
      this.write(result === undefined
        ? { id, error: { code: -32601, message: 'Request unsupported by ThinkDial.' } }
        : { id, result });
    } catch {
      this.write({ id, error: { code: -32603, message: 'Could not complete the ThinkDial request.' } });
    }
  }

  write(message) {
    if (!this.closed) this.child.stdin.write(JSON.stringify(message) + '\n');
  }

  close(error = new Error('Codex App Server disconnected.')) {
    if (this.closed) return;
    this.closed = true;
    this.child.kill();
    for (const settle of this.pending.values()) settle({ error });
    this.onClose(error);
  }
}

module.exports = { AppServer };
