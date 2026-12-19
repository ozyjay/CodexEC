const { asError } = require('./errors.cjs');
const {createRuntime, locateCodex, localWorkspace} = require('./runtime/runtime-host.cjs');
const {registerCommands} = require('./messages/commands.cjs');
const {createAssessments} = require('./assessment/assessment-host.cjs');
const vscode = require('vscode');
const { openWorkspaceFile } = require('./workspace/workspace-file.cjs');
const { readFile } = require('node:fs/promises');
const { promptRequest } = require('./codex/requests.cjs');
const { CodexSession } = require('./codex/codex-session.cjs');
const { ChatGptAuth } = require('./providers/chatgpt-auth.cjs');
const { ChatGptConnection } = require('./providers/chatgpt-assessment.cjs');
const { listLocalModels, assessWithOllama, briefWithOllama } = require('./providers/ollama-assessment.cjs');
const apple = require('./providers/apple-assessment.cjs');
const {qwenProfiles, workProfile} = require('./providers/local-routing.cjs');
const {localChatModel, replyLocal} = require('./providers/ollama-chat.cjs');
const { ChatSession } = require('./conversations/chat-session.cjs');
const {planBenchmark} = require('./usage/plan-benchmark.cjs');
const { Metrics } = require('./usage/metrics.cjs');
const { ProjectPlans } = require('./workflow/project-plans.cjs');
const { WorkflowApplication } = require('./workflow/application.cjs');
const { TaskCoordinator } = require('./workflow/tasks.cjs');
const { Handover } = require('./handover/handover.cjs');
const { ConversationStore } = require('./conversations/conversation-store.cjs');
const { matchesProvider } = require('./conversations/conversation-history.cjs');
const { createConversationHandlers } = require('./messages/conversation-handlers.cjs');
const { createProviderHandlers, assessmentModelKey, chatModelKey, codexModelKey, localKey, consentKey } = require('./messages/provider-handlers.cjs');
const { createMessageHandler, preferencePrefix } = require('./messages/extension-messages.cjs');

function activate(context) {
  const resolver = createRuntime(context);
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');
  const log = vscode.window.createOutputChannel('Conatus', { log: true });
  const chatStore = new ConversationStore(context.workspaceState, 'chat',
    () => log.warn('Could not save Chat conversation history.'));
  const codexStore = new ConversationStore(context.workspaceState, 'codex',
    () => log.warn('Could not save Codex conversation history.'));
  let local = context.workspaceState.get(localKey);
  let currentView;
  /** @type {WorkflowApplication['workflow'] | undefined} */
  let workflow;
  const workflowChanged = () => queueMicrotask(() => workflow?.onChange());
  const publish = () => currentView?.webview.postMessage(session.snapshot());
  const session = new CodexSession({
    locate: probe => locateCodex(resolver, probe),
    modelPreference: context.globalState.get(codexModelKey, ''),
    canUseWorkspace: cwd => vscode.workspace.isTrusted && localWorkspace() === cwd,
    version: context.extension.packageJSON.version,
    onChange() { workflowChanged(); publish(); },
    onSave: record => handover.save('codex', record),
    log: (event, details) => log.info(event, details),
    approve: (...args) => promptRequest(vscode, ...args),
  });
  session.ollama = workProfile(local);
  async function signInCodex() {
    if (local) return;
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
          if (!('loginId' in login && 'authUrl' in login)) throw Error('Missing ChatGPT login details.');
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
    } catch (error) { void vscode.window.showErrorMessage('Codex sign-in failed. ' + asError(error).message); }
  }
  const auth = new ChatGptAuth({
    secrets: context.secrets,
    storagePath: context.globalStorageUri.fsPath,
    openExternal: url => vscode.env.openExternal(vscode.Uri.parse(url)),
  });
  let localChecker;
  function publishAssessment() {
    const state = assessment.snapshot();
    if (local) {
      Object.assign(state, {chatModel:local, ollama:local.tag, modelOptions:[], enabled:false,
        account:'', error:'', model:'', modelId:'', connecting:false});
    }
    state.appleSupported = apple.supported;
    if (localChecker) {
      state.enabled = true;
      state.model = localChecker.model;
      state.modelId = localChecker.model;
      state.localProvider = localChecker.provider;
    }
    void currentView?.webview.postMessage(state);
  }
  const assessment = new ChatGptConnection(auth, () => { workflowChanged(); publishAssessment(); }, {
    assessmentModelPreference: context.globalState.get(assessmentModelKey, ''),
    chatModelPreference: context.globalState.get(chatModelKey, ''),
    responseLength: context.globalState.get(preferencePrefix + 'responseLength', 'balanced'),
  });
  const connection = {
    get local() { return local; },
    get chatModel() { return local ?? assessment.chatModel; },
    reply(...args) {
      if (!local) return assessment.reply(...args);
      const [model, history, effort, signal, delta, research] = args;
      return replyLocal(model, history, effort, signal, delta, research, assessment.responseLength);
    },
  };
  const chat = new ChatSession(connection, () => { workflowChanged(); currentView?.webview.postMessage(chat.snapshot()); },
    (record, continuationRevision) => handover.save('chat', record, continuationRevision),
    (reason, attempt, details) => log.warn('Chat reply failed', { attempt, reason, ...details }),
    (event, details) => log.info(event, details));
  chat.workspace = () => vscode.workspace.isTrusted && localWorkspace();
  const accessKey = () => local ? 'ollama.permissions' : 'chat.permissions';
  chat.preferences = () => context.workspaceState.get(accessKey());
  const sessions = { chat, codex: session };
  const handover = new Handover(context.workspaceState, { chat: chatStore, codex: codexStore },
    sessions, () => log.warn('Could not save conversation links.'));
  const tasks = new TaskCoordinator(context.workspaceState, handover, message => void vscode.window.showWarningMessage(message));
  let showingMetrics = false;
  const metrics = new Metrics(context.workspaceState,
    data => { if (showingMetrics && currentView?.visible) void currentView.webview.postMessage(data); },
    () => void vscode.window.showWarningMessage('Could not update local metrics. Check retention or clear metrics again.'));
  metrics.readAllowance = () => session.allowance();
  chat.metrics = session.metrics = handover.metrics = metrics;
  const plans = new ProjectPlans(() => chat.workspace?.(),
    file => vscode.workspace.textDocuments.some(d => d.isDirty && d.uri.fsPath === file),
    () => {
      const git = vscode.extensions.getExtension('vscode.git');
      const root = localWorkspace();
      if (!git?.isActive || !root) return '';
      const commit = git.exports.getAPI(1).getRepository(vscode.Uri.file(root))?.state.HEAD?.commit;
      return /^[a-f0-9]{40,64}$/.test(commit) ? commit : '';
    });
  metrics.readRevision = () => plans.revision();
  const application = new WorkflowApplication(tasks,{
    storage:context.workspaceState, plans,
    dirtyWorkspace:() => vscode.workspace.textDocuments.some(d => d.isDirty && vscode.workspace.getWorkspaceFolder(d.uri)),
    checker:() => {
      const selected = localChecker;
      if (selected) return {...selected,verify:selected.provider === 'apple' ? apple.brief :
        (prompt,text,signal)=>briefWithOllama(selected.model,prompt,text,'',signal)};
      return !local && assessment.assessmentEnabled ?
        {provider:'chatgpt',model:assessment.model?.id,assess:(input,signal) => assessment.assess(input,signal)} : undefined;
    },
    publish:data => currentView?.webview.postMessage(data),
    warn:message => void vscode.window.showWarningMessage(message),
  });
  workflow = application.workflow;
  const expiry = setInterval(() => metrics.prune(), 3600000);
  context.subscriptions.push({dispose:() => clearInterval(expiry)});
  // A provider change and conversation writes can finish separately during shutdown.
  for (const store of [chatStore, codexStore]) {
    if (store.activeId && !matchesProvider(store.records.get(store.activeId), !!local)) store.startNew();
  }
  chat.restoreConversation(chatStore.current());
  session.restoreConversation(codexStore.current());

  let signingOut = false;
  let cancelCurrentCheck;

  async function connectChatGPT(enableChecks = false) {
    if (local || signingOut) return;
    if (!context.globalState.get(consentKey)) {
      const choice = await vscode.window.showInformationMessage('Connect Conatus to ChatGPT?', {
        modal: true,
        detail: [
          'Guide sends messages, completed Guide history and attached context to OpenAI. Generating a brief with ChatGPT sends selected exchanges. These requests use your ChatGPT plan.',
          'Web search starts on. Allowing workspace reads shares file excerpts with OpenAI. A reviewed Codex task includes a summary in future Guide requests unless you opt out before running.',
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
    if (local || signingOut || (enableChecks && localChecker)) return;
    if (enableChecks) await assessment.enable();
    else await assessment.connect();
    if (assessment.chatModel && !context.globalState.get('chatgpt.welcomed')) {
      await context.globalState.update('chatgpt.welcomed', true);
      const choice = await vscode.window.showInformationMessage('You’re using your ChatGPT plan', {
        modal: true, detail: 'Guide, ChatGPT briefs and ChatGPT Effort Check use your plan. Manage usage in ChatGPT settings.',
      }, 'Got it', 'Manage usage');
      if (choice === 'Manage usage') await manageUsage();
    }
  }

  function manageUsage() {
    return vscode.env.openExternal(vscode.Uri.parse('https://chatgpt.com/settings/usage'));
  }

  function disconnect() {
    workflow?.pause('Signed out. Review Guide settings.');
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
      detail: 'This permanently removes local Guide and Work conversations, workflow progress, links, metrics and attachments. Markdown plans in docs/plans remain on disk. Codex CLI threads are stored separately.',
    }, 'Clear history');
    if (choice !== 'Clear history') return;
    if (chat.active || session.active) {
      return vscode.window.showWarningMessage('Finish or stop both replies before clearing history.');
    }
    cancelCurrentCheck?.('history cleared');
    try {
      await workflow?.clear();
      await handover.clearHistory();
      await tasks.clear();
      await metrics.clear();
      await context.workspaceState.update('clearedLegacyHistory', true);
      void currentView?.webview.postMessage({ type: 'clearLegacyHistory' });
    } catch {
      void vscode.window.showErrorMessage('Some history could still be on disk. Try clearing history again.');
    }
  }

  const providers = {
    get local() { return local; },
    set local(model) { local = model; },
    get checker() { return localChecker; },
    set checker(checker) { localChecker = checker; workflowChanged(); },
  };

  const provider = {
    async resolveWebviewView(view) {
      currentView = view;
      const { webview } = view;
      webview.options = { enableScripts: true, localResourceRoots: [media] };
      const post = data => void webview.postMessage(data);
      handover.post = post;
      const checks = createAssessments({
        webview, log, chat, session, tasks, handover, codexStore, assessment, metrics, getChecker:() => localChecker,
      });
      const { cancelAssessment } = checks;
      cancelCurrentCheck = cancelAssessment;
      const isCurrent = () => currentView === view;
      const { globalState, workspaceState } = context;
      const conversations = createConversationHandlers({
        sessions, connection, chatStore, codexStore, handover, assessment, workflow, plans, tasks:application,
        post, publish, workflowChanged, signInCodex, cancelAssessment, workspaceState, accessKey,
        isCurrent, vscode, openFile: (file, line) => openWorkspaceFile(vscode, localWorkspace(), file, line),
      });
      const providerHandlers = createProviderHandlers({
        providers, assessment, checks, sessions, chatStore, codexStore, handover, globalState, workspaceState,
        publish, publishAssessment, post, connectChatGPT, manageUsage, isCurrent, isSigningOut: () => signingOut,
        window: vscode.window, apple, listLocalModels, localChatModel, assessWithOllama, qwenProfiles, workProfile,
      });
      const messages = webview.onDidReceiveMessage(createMessageHandler({
        conversations, providers: providerHandlers, globalState, assessment, post, log, metrics,
        setShowingMetrics: visible => { showingMetrics = visible; },
      }));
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
          if (!chat.active) {
            chat.resetAccess('sidebar disposed');
            workflow?.reconcile();
          }
          handover.clear();
          handover.post = undefined;
          currentView = undefined;
        }
      });
      const html = await readFile(vscode.Uri.joinPath(media, 'index.html').fsPath, 'utf8');
      webview.html = html
        .replace('{{version}}', context.extension.packageJSON.version)
        .replace('{{build}}', process.env.CONATUS_BUILD_NUMBER ?? 'development')
        .replaceAll('{{cspSource}}', webview.cspSource)
        .replace('{{media}}', webview.asWebviewUri(media).toString());
    },
  };

  function benchmarkPlan(file) {
    const doc = plans.read(require('node:path').basename(file));
    if (doc.file !== file) throw Error('Choose a saved plan in this workspace.');
    metrics.prune();
    return planBenchmark(doc,metrics.rows);
  }
  registerCommands(context, {benchmarkPlan,connection, getChecker:() => localChecker, assessment, session, resolver, log, signInCodex, signOut, clearHistory});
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
      session.server?.close?.(new Error('The VS Code workspace changed.'));
    }),
    vscode.window.registerWebviewViewProvider('conatus.conversation', provider),
  );
}

module.exports = { activate };
