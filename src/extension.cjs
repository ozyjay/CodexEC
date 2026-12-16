const {createRuntime, locateCodex, localWorkspace} = require('./runtime-host.cjs');
const {registerCommands} = require('./commands.cjs');
const {createAssessments, assessmentModes, assessmentTriggers} = require('./assessment-host.cjs');
const vscode = require('vscode');
const { openWorkspaceFile } = require('./workspace-file.cjs');
const { readFile } = require('node:fs/promises');
const { promptRequest } = require('./requests.cjs');
const { CodexSession } = require('./codex-session.cjs');
const { ChatGptAuth } = require('./chatgpt-auth.cjs');
const { ChatGptConnection } = require('./chatgpt-assessment.cjs');
const { listLocalModels, assessWithOllama } = require('./ollama-assessment.cjs');
const apple = require('./apple-assessment.cjs');
const { ChatSession } = require('./chat-session.cjs');
const { Metrics } = require('./metrics.cjs');
const { TaskCoordinator } = require('./tasks.cjs');
const { Handover } = require('./handover.cjs');
const { ConversationStore } = require('./conversation-store.cjs');
const assessmentModelKey = 'effortCheck.model';
const chatModelKey = 'chat.model';
const codexModelKey = 'codex.model';
const preferencePrefix = 'composer.';

function composerPreferences(storage) {
  return Object.fromEntries(storage.keys()
    .filter(key => key.startsWith(preferencePrefix))
    .map(key => [key.slice(preferencePrefix.length), storage.get(key)]));
}

function validPreference(key, value) {
  if (key === 'responseLength') return ['concise', 'balanced', 'detailed'].includes(value);
  if (key === 'selection') return ['manual', 'recommendations'].includes(value);
  if (['localTrigger', 'chatgptTrigger', 'ollamaTrigger', 'appleTrigger'].includes(key)) return assessmentTriggers.includes(value);
  return typeof key === 'string' && (key === 'chat' || /^codex\..{1,256}$/.test(key)) &&
    typeof value === 'string' && /^[a-z]{1,20}$/.test(value);
}
function activate(context) {
  const resolver = createRuntime(context);
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');
  const log = vscode.window.createOutputChannel('Conatus', { log: true });
  const chatStore = new ConversationStore(context.workspaceState, 'chat',
    () => log.warn('Could not save Chat conversation history.'));
  const codexStore = new ConversationStore(context.workspaceState, 'codex',
    () => log.warn('Could not save Codex conversation history.'));
  let currentView;
  const publish = () => currentView?.webview.postMessage(session.snapshot());
  const session = new CodexSession({
    locate: probe => locateCodex(resolver, probe),
    modelPreference: context.globalState.get(codexModelKey, ''),
    canUseWorkspace: cwd => vscode.workspace.isTrusted && localWorkspace() === cwd,
    version: context.extension.packageJSON.version,
    onChange: publish,
    onSave: record => handover.save('codex', record),
    approve: (...args) => promptRequest(vscode, ...args),
  });
  async function signInCodex() {
    if (session.active || session.loading || session.loginComplete) return;
    await session.connect();
    if (!session.server || session.server.closed) {
      void vscode.window.showWarningMessage(session.error || 'Connect to Codex first.');
      return;
    }
    if (session.active || session.loginComplete) return;
    const client = session.client;
    try {
      await vscode.window.withProgress({location:vscode.ProgressLocation.Notification,
        title:'Signing in to Codex…', cancellable:true}, async (_, token) => {
        let finish;
        const done = new Promise(resolve => { finish = resolve; });
        let loginId;
        session.loginComplete = result => {
          if (!result.loginId || result.loginId === loginId) finish(result);
        };
        const sub = token.onCancellationRequested(() => finish({cancel:true}));
        try {
          const login = await client.login();
          loginId = login.loginId;
          const url = new URL(login.authUrl);
          if (token.isCancellationRequested || url.protocol !== 'https:' ||
              !await vscode.env.openExternal(vscode.Uri.parse(url.href))) {
            await client.cancelLogin(loginId);
            return;
          }
          const result = await done;
          if (result.cancel) return client.cancelLogin(loginId);
          if (!result.success) throw Error(result.error || 'Sign-in failed.');
          await session.refresh();
          session.error = '';
          publish();
        } finally {
          sub.dispose();
          session.loginComplete = undefined;
        }
      });
    } catch (error) { void vscode.window.showErrorMessage('Codex sign-in failed. ' + error.message); }
  }
  const auth = new ChatGptAuth({
    secrets: context.secrets,
    storagePath: context.globalStorageUri.fsPath,
    openExternal: url => vscode.env.openExternal(vscode.Uri.parse(url)),
  });
  let localChecker;
  function publishAssessment() {
    const state = assessment.snapshot();
    state.appleSupported = apple.supported;
    if (localChecker) {
      state.enabled = true;
      state.model = localChecker.model;
      state.modelId = localChecker.model;
      state.localProvider = localChecker.provider;
    }
    void currentView?.webview.postMessage(state);
  }
  const assessment = new ChatGptConnection(auth, publishAssessment, {
    assessmentModelPreference: context.globalState.get(assessmentModelKey, ''),
    chatModelPreference: context.globalState.get(chatModelKey, ''),
    responseLength: context.globalState.get(preferencePrefix + 'responseLength', 'balanced'),
  });
  const chat = new ChatSession(assessment, () => currentView?.webview.postMessage(chat.snapshot()),
    (record, continuationRevision) => handover.save('chat', record, continuationRevision),
    (reason, attempt, details) => log.warn('Chat reply failed', { attempt, reason, ...details }),
    (event, details) => log.info(event, details));
  chat.workspace = () => vscode.workspace.isTrusted && localWorkspace();
  const accessKey = 'chat.permissions';
  chat.preferences = () => context.workspaceState.get(accessKey);
  const handover = new Handover(context.workspaceState, { chat: chatStore, codex: codexStore },
    { chat, codex: session }, () => log.warn('Could not save conversation links.'));
  const tasks = new TaskCoordinator(context.workspaceState, handover, message => void vscode.window.showWarningMessage(message));
  let showingMetrics = false;
  const metrics = new Metrics(context.workspaceState,
    data => { if (showingMetrics && currentView?.visible) void currentView.webview.postMessage(data); },
    () => void vscode.window.showWarningMessage('Could not update local metrics. Check retention or clear metrics again.'));
  chat.metrics = session.metrics = handover.metrics = metrics;
  const expiry = setInterval(() => metrics.prune(), 3600000);
  context.subscriptions.push({dispose:() => clearInterval(expiry)});
  chat.restoreConversation(chatStore.current());
  session.restoreConversation(codexStore.current());

  const consentKey = 'chatgpt.privacy.v2';
  let signingOut = false;
  let cancelCurrentCheck;

  async function connectChatGPT(enableChecks = false) {
    if (signingOut) return;
    if (!context.globalState.get(consentKey)) {
      const choice = await vscode.window.showInformationMessage('Connect Conatus to ChatGPT?', {
        modal: true,
        detail: [
          'Chat sends messages, completed Chat history and attached context to OpenAI. Generating a brief with ChatGPT sends selected exchanges. These requests use your ChatGPT plan.',
          'Web search starts on. Allowing workspace reads shares file excerpts with OpenAI. A reviewed Codex task includes a summary in future Chat requests unless you opt out before running.',
          'Optional ChatGPT Effort Check sends drafts, attached context and excerpts from up to four completed turns. Automatic checks send as you type, before Send.',
          'VS Code stores credentials and account details in local SecretStorage. Conversation text, attachments and command activity stay in workspace history until cleared. Use the Conatus view menu to sign out or clear history.',
        ].join('\n\n'),
      }, 'Continue with ChatGPT', 'Privacy notice');
      if (choice === 'Privacy notice') {
        await vscode.commands.executeCommand('conatus.privacy');
        return;
      }
      if (choice !== 'Continue with ChatGPT') return;
      await context.globalState.update(consentKey, true);
    }
    if (signingOut || (enableChecks && localChecker)) return;
    if (enableChecks) await assessment.enable();
    else await assessment.connect();
    if (assessment.chatModel && !context.globalState.get('chatgpt.welcomed')) {
      await context.globalState.update('chatgpt.welcomed', true);
      const choice = await vscode.window.showInformationMessage('You’re using your ChatGPT plan', {
        modal: true, detail: 'Chat, ChatGPT briefs and ChatGPT Effort Check use your plan. Manage usage in ChatGPT settings.',
      }, 'Got it', 'Manage usage');
      if (choice === 'Manage usage') await manageUsage();
    }
  }

  function manageUsage() {
    return vscode.env.openExternal(vscode.Uri.parse('https://chatgpt.com/settings/usage'));
  }

  function disconnect() {
    cancelCurrentCheck?.('signed out');
    chat.stop();
    if (handover.generation?.provider === 'chatgpt') handover.generation.abort();
    assessment.disconnect();
  }

  async function signOut() {
    if (signingOut) return;
    signingOut = true;
    disconnect();
    try {
      const confirmed = await auth.signOut();
      if (confirmed) void vscode.window.showInformationMessage('Signed out of ChatGPT in Conatus.');
      else void vscode.window.showWarningMessage('Signed out locally. Revocation could not be confirmed. Disconnect Conatus in ChatGPT settings.');
    } catch {
      void vscode.window.showErrorMessage('Could not clear the saved ChatGPT connection. Try signing out again.');
    } finally {
      signingOut = false;
    }
  }

  async function clearHistory() {
    const choice = await vscode.window.showWarningMessage('Clear Conatus history for this workspace?', {
      modal: true,
      detail: 'This permanently removes local Chat and Codex conversations, links, metrics and attachments. Codex CLI threads are stored separately.',
    }, 'Clear history');
    if (choice !== 'Clear history') return;
    if (chat.active || session.active) {
      return vscode.window.showWarningMessage('Finish or stop both replies before clearing history.');
    }
    cancelCurrentCheck?.('history cleared');
    try {
      await handover.clearHistory();
      await tasks.clear();
      await metrics.clear();
      await context.workspaceState.update('clearedLegacyHistory', true);
      void currentView?.webview.postMessage({ type: 'clearLegacyHistory' });
    } catch {
      void vscode.window.showErrorMessage('Some history could still be on disk. Try clearing history again.');
    }
  }

  async function openHistory(mode) {
    const target = mode === 'chat' ? chat : session;
    const store = mode === 'chat' ? chatStore : codexStore;
    if (target.active) return;
    const items = store.list().map(record => ({
      id: record.id,
      label: record.entries[0].draft.trim().replace(/\s+/g, ' ').slice(0, 80),
      description: record.id === store.activeId ? 'Current conversation' : undefined,
    }));
    const name = mode === 'chat' ? 'Chat' : 'Codex';
    if (!items.length) {
      void vscode.window.showInformationMessage('No saved ' + name + ' conversations yet.');
      return;
    }
    const picked = await vscode.window.showQuickPick(items, { placeHolder: 'Open a saved ' + name + ' conversation' });
    if (!picked || target.active || picked.id === store.activeId) return;
    const record = store.open(picked.id);
    if (record) {
      target.restoreConversation(record);
      handover.changed();
    }
  }

  const provider = {
    async resolveWebviewView(view) {
      currentView = view;
      const { webview } = view;
      webview.options = { enableScripts: true, localResourceRoots: [media] };
      handover.post = data => void webview.postMessage(data);
      const {assess, cancelAssessment, cancelRequest, recordLocal} = createAssessments({
        webview, log, chat, session, tasks, handover, codexStore, assessment, metrics, getChecker:() => localChecker,
      });
      let choosingModel = false;
      async function chooseLocalModel(provider) {
        if (choosingModel || assessment.assessmentEnabled || assessment.connection) return;
        choosingModel = true;
        try {
          if (provider === 'apple') {
            const status = await apple.availability();
            if (currentView !== view || assessment.assessmentEnabled || assessment.connection) return;
            if (status !== 'available') {
              const reason = status === 'disabled' ? 'Turn on Apple Intelligence in System Settings and try again.'
                : status === 'downloading' ? 'Apple Intelligence is preparing the model. Try again when it is ready.'
                  : 'Apple Foundation Models is unavailable on this Mac.';
              void vscode.window.showWarningMessage(reason);
              return;
            }
            cancelAssessment('Apple model selected');
            localChecker = { provider, model: apple.model, assess: apple.assess };
            publishAssessment();
            return;
          }
          const names = await listLocalModels();
          if (!names.length) {
            void vscode.window.showInformationMessage('Install a local chat model in Ollama, then choose it again.');
            return;
          }
          const name = await vscode.window.showQuickPick(names, {
            title: 'Effort Check · Ollama',
            placeHolder: 'Choose an installed model for local draft checks',
          });
          if (!name || name === localChecker?.model || currentView !== view || assessment.assessmentEnabled || assessment.connection) return;
          cancelAssessment('Ollama model changed');
          localChecker = { provider, model: name, assess: (input, signal) => assessWithOllama(name, input, signal) };
          publishAssessment();
        } catch {
          void vscode.window.showWarningMessage('Could not list local models. Start Ollama on 127.0.0.1:11434 and try again.');
        } finally {
          choosingModel = false;
        }
      }
      cancelCurrentCheck = cancelAssessment;
      const messages = webview.onDidReceiveMessage(message => {
        if (!message || typeof message !== 'object') return;
        switch (message.type) {
          case 'usage':
            showingMetrics = message.action !== 'close';
            if (showingMetrics) void metrics.handle(message);
            break;
          case 'composerSync':
            void webview.postMessage({ type: 'composerPreferences', preferences: composerPreferences(context.globalState) });
            break;
          case 'composerPreference':
            if (validPreference(message.key, message.value)) {
              if (message.key === 'responseLength') assessment.responseLength = message.value;
              void context.globalState.update(preferencePrefix + message.key, message.value)
                .then(undefined, () => log.warn('Could not save the composer preference.'));
            }
            break;
          case 'task':
            void tasks.handle(message);
            break;
          case 'handover':
            void handover.handle(message, assessment);
            break;
          case 'openReference': {
            const root = chat.workspace();
            if (root && Number.isSafeInteger(message.index) && typeof message.file === 'string' &&
                chat.entries[message.index]?.references?.some(ref => ref.file === message.file && ref.line === message.line)) {
              void openWorkspaceFile(vscode, localWorkspace(), message.file, message.line);
            }
            break;
          }
          case 'openWorkspaceFile':
            void openWorkspaceFile(vscode, localWorkspace(), message.path);
            break;
          case 'codexSignIn':
            void signInCodex();
            break;
          case 'codexSync':
            publish();
            break;
          case 'codexConnect':
            void session.connect();
            break;
          case 'chatAccess':
            if (chat.setAccess(message)) {
              cancelAssessment('access changed');
              void context.workspaceState.update(accessKey, {...chat.access, root:chat.chosenRoot}).then(
                undefined, () => vscode.window.showWarningMessage('Could not save Chat permissions. Check them when reopening this workspace.'));
            } else chat.onChange();
            break;
          case 'chatSync':
            if (context.workspaceState.get('clearedLegacyHistory')) {
              void webview.postMessage({ type: 'clearLegacyHistory' });
            }
            void webview.postMessage(chat.snapshot());
            break;
          case 'chatRestore':
            if (!signingOut && context.globalState.get(consentKey)) void assessment.connect(false);
            break;
          case 'chatConnect':
            void connectChatGPT();
            break;
          case 'chatCancelConnect':
            assessment.cancelConnection();
            break;
          case 'codexModel':
            if (typeof message.id === 'string' && session.selectModel(message.id)) {
              void context.globalState.update(codexModelKey, message.id);
            } else {
              publish();
            }
            break;
          case 'chatModel':
            if (typeof message.id === 'string' && !chat.active && assessment.selectChatModel(message.id)) {
              cancelAssessment('reply model changed');
              void context.globalState.update(chatModelKey, message.id);
            } else {
              publishAssessment();
            }
            void webview.postMessage({ type: 'chatModelSelected' });
            break;
          case 'codexSend':
          case 'chatSend': {
            if (typeof message.draft !== 'string' || !message.draft.trim() ||
                typeof message.effort !== 'string' || !Number.isSafeInteger(message.requestId)) return;
            const isChat = message.type === 'chatSend';
            const model = isChat ? assessment.chatModel : session.model;
            const accepted = !!model && message.modelId === model.id &&
              handover.send(isChat ? 'chat' : 'codex', message);
            void webview.postMessage({ type: 'submission', accepted, requestId: message.requestId });
            break;
          }
          case 'codexStop':
            void session.stop();
            break;
          case 'codexNew':
            if (!session.active) {
              codexStore.startNew();
              session.newConversation();
              handover.changed();
            }
            break;
          case 'chatContinue':
            if (!chat.continueReply(message)) void webview.postMessage(chat.snapshot());
            break;
          case 'chatStop':
            chat.stop();
            break;
          case 'chatNew':
            if (!chat.active) {
              chatStore.startNew();
              chat.newConversation();
              handover.changed();
            }
            break;
          case 'conversationHistory':
            if (assessmentModes.includes(message.mode)) void openHistory(message.mode);
            break;
          case 'assessmentSync':
            publishAssessment();
            break;
          case 'chooseOllama':
            void chooseLocalModel('ollama');
            break;
          case 'chooseApple':
            void chooseLocalModel('apple');
            break;
          case 'assessmentEnable':
            if (!localChecker) void connectChatGPT(true);
            break;
          case 'assessmentDisable':
            cancelAssessment('assessment disabled');
            if (localChecker) {
              localChecker = undefined;
              publishAssessment();
              break;
            }
            if (assessment.connection) assessment.cancelConnection();
            assessment.disable();
            break;
          case 'assessmentModel':
            if (typeof message.id === 'string' && assessment.selectAssessmentModel(message.id)) {
              cancelAssessment('checking model changed');
              void context.globalState.update(assessmentModelKey, message.id);
            }
            break;
          case 'assessmentRequest':
            void assess(message);
            break;
          case 'assessmentCancel':
            cancelRequest(message);
            break;
          case 'assessmentLocal':
            recordLocal(message);
            break;
          case 'assessmentUsage':
            void manageUsage();
            break;
        }
      });
      const visibility = view.onDidChangeVisibility(() => {
        if (!view.visible) cancelAssessment('sidebar hidden');
        else if (showingMetrics) metrics.handle({action:'sync'});
      });
      view.onDidDispose(() => {
        cancelAssessment('sidebar disposed');
        visibility.dispose();
        messages.dispose();
        if (currentView === view) {
          showingMetrics = false;
          cancelCurrentCheck = undefined;
          tasks.preview = undefined;
          if (!chat.active) chat.resetAccess('sidebar disposed');
          handover.clear();
          handover.post = undefined;
          currentView = undefined;
        }
      });
      const html = await readFile(vscode.Uri.joinPath(media, 'index.html').fsPath, 'utf8');
      webview.html = html
        .replaceAll('{{cspSource}}', webview.cspSource)
        .replace('{{media}}', webview.asWebviewUri(media).toString());
    },
  };

  registerCommands(context, {getChecker:() => localChecker, assessment, session, resolver, log, signInCodex, signOut, clearHistory});
  context.subscriptions.push(
    auth.onSignOut(disconnect),
    log,
    session,
    { dispose() { chat.stop(); assessment.disconnect(); } },
    vscode.workspace.onDidGrantWorkspaceTrust(() => { chat.resetAccess('trust granted'); chat.onChange(); }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      chat.stop();
      chat.resetAccess('workspace changed');
      chat.onChange();
      session.server?.close(new Error('The VS Code workspace changed.'));
    }),
    vscode.window.registerWebviewViewProvider('conatus.conversation', provider),
  );
}

module.exports = { activate };
