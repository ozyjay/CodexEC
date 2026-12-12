const vscode = require('vscode');
const { constants } = require('node:fs');
const { access, readFile } = require('node:fs/promises');
const { homedir } = require('node:os');
const path = require('node:path');
const { CodexSession } = require('./codex-session.cjs');
const { ChatGptAuth } = require('./chatgpt-auth.cjs');
const { ChatGptConnection, isUsageLimit } = require('./chatgpt-assessment.cjs');
const { ChatSession } = require('./chat-session.cjs');
const assessmentModelKey = 'effortCheck.model';
const chatModelKey = 'chat.model';

function localWorkspace() {
  const folders = vscode.workspace.workspaceFolders;
  if (vscode.env.remoteName || folders?.length !== 1 || folders[0].uri.scheme !== 'file') return undefined;
  return folders[0].uri.fsPath;
}

async function locateCodex() {
  const cwd = localWorkspace();
  if (!cwd) throw new Error('Open one local folder to use Codex mode.');
  if (!vscode.workspace.isTrusted) throw new Error('Trust this workspace in VS Code to use Codex mode.');
  const configured = vscode.workspace.getConfiguration('codexec').get('codexPath');
  if (configured && !path.isAbsolute(configured)) {
    throw new Error('Set CodexEC: Codex Path to an absolute executable path.');
  }
  const name = process.platform === 'win32' ? 'codex.exe' : 'codex';
  const directories = [...(process.env.PATH ?? '').split(path.delimiter), path.join(homedir(), '.local', 'bin')];
  if (process.platform === 'darwin') directories.push('/opt/homebrew/bin', '/usr/local/bin');
  const candidates = configured ? [configured] : directories.filter(path.isAbsolute).map(dir => path.join(dir, name));
  for (const executable of candidates) {
    try {
      await access(executable, constants.X_OK);
      return { executable, cwd };
    } catch {
      // Continue through the user environment's executable search path.
    }
  }
  throw new Error('Codex CLI was not found. Install it or set CodexEC: Codex Path.');
}

async function approve(method, params, item) {
  const network = params.networkApprovalContext;
  const command = method === 'item/commandExecution/requestApproval';
  const changes = item?.type === 'fileChange' ? item.changes.map(change => {
    const destination = change.kind.move_path;
    return destination
      ? `Move ${change.path} → ${destination}`
      : `${change.kind.type} ${change.path}`;
  }).join('\n') : '';
  const title = network ? 'Allow Codex network access?'
    : command ? 'Allow Codex to run this command?' : 'Allow Codex to write files?';
  const detail = [
    network ? `${network.protocol} ${network.host}` : params.command ?? item?.command,
    !network && (params.cwd ?? item?.cwd),
    changes,
    params.grantRoot,
    params.reason,
  ].filter(Boolean).join('\n\n');
  const decision = await vscode.window.showWarningMessage(title, { modal: true, detail }, 'Allow once', 'Decline');
  if (decision === 'Allow once') return 'accept';
  return decision === 'Decline' ? 'decline' : 'cancel';
}

function activate(context) {
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');
  const markdown = vscode.Uri.joinPath(context.extensionUri, 'node_modules', 'markdown-it', 'dist', 'browser');
  let currentView;
  const publish = () => currentView?.webview.postMessage(session.snapshot());
  const session = new CodexSession({
    locate: locateCodex,
    canUseWorkspace: cwd => vscode.workspace.isTrusted && localWorkspace() === cwd,
    version: context.extension.packageJSON.version,
    onChange: publish,
    approve,
  });
  const auth = new ChatGptAuth({
    secrets: context.secrets,
    storagePath: context.globalStorageUri.fsPath,
    openExternal: url => vscode.env.openExternal(vscode.Uri.parse(url)),
  });
  const assessment = new ChatGptConnection(auth, () => currentView?.webview.postMessage(assessment.snapshot()), {
    assessmentModelPreference: context.globalState.get(assessmentModelKey, ''),
    chatModelPreference: context.globalState.get(chatModelKey, ''),
  });
  const chat = new ChatSession(assessment, () => currentView?.webview.postMessage(chat.snapshot()));

  const provider = {
    async resolveWebviewView(view) {
      currentView = view;
      const { webview } = view;
      webview.options = { enableScripts: true, localResourceRoots: [media, markdown] };
      let pendingAssessment;
      function cancelAssessment() {
        pendingAssessment?.controller.abort();
        pendingAssessment = undefined;
      }
      async function assess(message) {
        const { requestId, draft, mode } = message;
        if (!Number.isSafeInteger(requestId) || typeof draft !== 'string' ||
            draft.length > 32000 || !['chat', 'codex'].includes(mode)) return;
        cancelAssessment();
        const controller = new AbortController();
        pendingAssessment = { requestId, controller };
        const signal = controller.signal;
        const model = mode === 'chat' ? assessment.chatModel : session.model;
        const allowedEfforts = model?.efforts ?? [];
        try {
          const result = await assessment.assess({ draft, mode, allowedEfforts }, signal);
          if (!signal.aborted) await webview.postMessage({ type: 'assessmentResult', requestId, result });
        } catch (error) {
          if (!signal.aborted) await webview.postMessage({
            type: 'assessmentResult', requestId, error: isUsageLimit(error) ? 'usage' : 'unavailable',
          });
        } finally {
          if (pendingAssessment?.controller === controller) pendingAssessment = undefined;
        }
      }

      const messages = webview.onDidReceiveMessage(message => {
        if (!message || typeof message !== 'object') return;
        switch (message.type) {
          case 'codexSync':
            publish();
            break;
          case 'codexConnect':
            void session.connect();
            break;
          case 'chatSync':
            void webview.postMessage(chat.snapshot());
            break;
          case 'chatRestore':
            void assessment.connect(false);
            break;
          case 'chatConnect':
            void assessment.connect();
            break;
          case 'chatCancelConnect':
            assessment.cancelConnection();
            break;
          case 'chatModel':
            if (typeof message.id === 'string' && !chat.active && assessment.selectChatModel(message.id)) {
              cancelAssessment();
              void context.globalState.update(chatModelKey, message.id);
            } else {
              void webview.postMessage(assessment.snapshot());
            }
            break;
          case 'codexSend':
          case 'chatSend': {
            if (typeof message.draft !== 'string' || !message.draft.trim() ||
                typeof message.effort !== 'string' || !Number.isSafeInteger(message.requestId)) return;
            const target = message.type === 'chatSend' ? chat : session;
            const accepted = target.send(message.draft, message.effort);
            void webview.postMessage({ type: 'submission', accepted, requestId: message.requestId });
            break;
          }
          case 'codexStop':
            void session.stop();
            break;
          case 'codexNew':
            session.newConversation();
            break;
          case 'chatStop':
            chat.stop();
            break;
          case 'chatNew':
            chat.newConversation();
            break;
          case 'assessmentSync':
            void webview.postMessage(assessment.snapshot());
            break;
          case 'assessmentEnable':
            void assessment.enable();
            break;
          case 'assessmentDisable':
            cancelAssessment();
            if (assessment.connection) assessment.cancelConnection();
            assessment.disable();
            break;
          case 'assessmentModel':
            if (typeof message.id === 'string' && assessment.selectAssessmentModel(message.id)) {
              cancelAssessment();
              void context.globalState.update(assessmentModelKey, message.id);
            }
            break;
          case 'assessmentRequest':
            void assess(message);
            break;
          case 'assessmentCancel':
            if (message.requestId === pendingAssessment?.requestId) cancelAssessment();
            break;
          case 'assessmentUsage':
            void vscode.env.openExternal(vscode.Uri.parse('https://chatgpt.com/settings/usage'));
            break;
        }
      });
      const visibility = view.onDidChangeVisibility(() => {
        if (!view.visible) cancelAssessment();
      });
      view.onDidDispose(() => {
        cancelAssessment();
        visibility.dispose();
        messages.dispose();
        if (currentView === view) currentView = undefined;
      });
      const html = await readFile(vscode.Uri.joinPath(media, 'index.html').fsPath, 'utf8');
      webview.html = html
        .replaceAll('{{cspSource}}', webview.cspSource)
        .replace('{{media}}', webview.asWebviewUri(media).toString());
    },
  };

  context.subscriptions.push(
    session,
    { dispose() { chat.stop(); assessment.disconnect(); } },
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      session.server?.close(new Error('The VS Code workspace changed.'));
    }),
    vscode.window.registerWebviewViewProvider('codexec.conversation', provider),
  );
}

module.exports = { activate };
