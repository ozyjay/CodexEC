const vscode = require('vscode');
const { constants } = require('node:fs');
const { access, readFile } = require('node:fs/promises');
const { homedir } = require('node:os');
const path = require('node:path');
const { CodexSession } = require('./codex-session.cjs');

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
  let currentView;
  const publish = () => currentView?.webview.postMessage(session.snapshot());
  const session = new CodexSession({
    locate: locateCodex,
    canUseWorkspace: cwd => vscode.workspace.isTrusted && localWorkspace() === cwd,
    version: context.extension.packageJSON.version,
    onChange: publish,
    approve,
  });

  const provider = {
    async resolveWebviewView(view) {
      currentView = view;
      const { webview } = view;
      webview.options = { enableScripts: true, localResourceRoots: [media] };
      const messages = webview.onDidReceiveMessage(message => {
        if (!message || typeof message !== 'object') return;
        switch (message.type) {
          case 'codexSync':
            publish();
            break;
          case 'codexConnect':
            void session.connect();
            break;
          case 'codexSend': {
            if (typeof message.draft !== 'string' || !message.draft.trim() ||
                typeof message.effort !== 'string' || !Number.isSafeInteger(message.requestId)) return;
            const accepted = session.send(message.draft, message.effort);
            void webview.postMessage({ type: 'codexSubmission', accepted, requestId: message.requestId });
            break;
          }
          case 'codexStop':
            void session.stop();
            break;
          case 'codexNew':
            session.newConversation();
            break;
        }
      });
      view.onDidDispose(() => {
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
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      session.server?.close(new Error('The VS Code workspace changed.'));
    }),
    vscode.window.registerWebviewViewProvider('codexec.conversation', provider),
  );
}

module.exports = { activate };
