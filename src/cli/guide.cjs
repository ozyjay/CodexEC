const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { ChatGptAuth, sessionKey, hostKey } = require('../providers/chatgpt-auth.cjs');
const { ChatGptConnection } = require('../providers/chatgpt-assessment.cjs');
const { localChatModel, replyLocal } = require('../providers/ollama-chat.cjs');
const { openStorage, prepareState } = require('./storage.cjs');

function guideProvider(config, stateDirectory) {
  if (config.ollama) {
    let local;
    const connection = {
      get local() { return local; },
      get chatModel() { return local; },
      reply(model, history, effort, signal, delta, research, onUsage, review) {
        return replyLocal(model, history, effort, signal, delta, research, 'balanced', onUsage, review);
      },
    };
    return {
      connection,
      async connect(signal) {
        local = await localChatModel(config.ollama, signal);
        if (!local.tools) throw Error('Choose an Ollama model with tools for Work.');
      },
      close() {},
    };
  }

  // Persist only registration identifiers. Credentials stay in this process.
  prepareState(stateDirectory);
  const registration = openStorage(stateDirectory);
  let current;
  const secrets = {
    async get(key) { return key === sessionKey ? current ?? registration.get(key) : registration.get(key); },
    async store(key, value) {
      if (key === hostKey) return registration.update(key, value);
      if (key !== sessionKey) throw Error('Unsupported ChatGPT credential field.');
      const { clientId, subject } = JSON.parse(value);
      await registration.update(key, JSON.stringify({ clientId, subject }));
      current = value;
    },
    onDidChange() { return { dispose() {} }; },
  };
  const auth = new ChatGptAuth({ secrets, storagePath: stateDirectory, async openExternal(value) {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.origin !== 'https://auth.openai.com') return false;
    const opener = process.platform === 'darwin' ? '/usr/bin/open' : process.platform === 'linux' ? 'xdg-open' : undefined;
    if (!opener) throw Error('Interactive ChatGPT sign-in is supported on macOS and Linux.');
    try {
      await promisify(execFile)(opener, [url.href]);
      return true;
    } catch {
      return false;
    }
  } });
  const connection = new ChatGptConnection(auth, () => {}, { chatModelPreference: config.guideModel });
  return {
    connection,
    async connect(signal) {
      const abort = () => connection.disconnect();
      signal.throwIfAborted();
      signal.addEventListener('abort', abort, { once: true });
      try {
        await connection.connect();
        signal.throwIfAborted();
        if (!connection.chatModel) throw Error(connection.error || 'Connect to ChatGPT to use Guide.');
        if (config.guideModel && connection.chatModel.id !== config.guideModel) {
          throw Error('The requested Guide model is not in the ChatGPT catalogue.');
        }
      } finally {
        signal.removeEventListener('abort', abort);
      }
    },
    close() { connection.disconnect(); current = undefined; },
  };
}

module.exports = { guideProvider };
