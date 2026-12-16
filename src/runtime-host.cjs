const { asError } = require('./errors.cjs');
const vscode = require('vscode');
const managed = require('./managed-runtime.cjs');
const { RuntimeResolver } = require('./runtime.cjs');

function localWorkspace() {
  const folders = vscode.workspace.workspaceFolders;
  if (vscode.env.remoteName || folders?.length !== 1 || folders[0].uri.scheme !== 'file') return undefined;
  return folders[0].uri.fsPath;
}

async function locateCodex(resolver, probe) {
  const cwd = localWorkspace();
  if (!cwd) throw new Error('Open one local folder to use Codex mode.');
  if (!vscode.workspace.isTrusted) throw new Error('Trust this workspace in VS Code to use Codex mode.');
  const configured = vscode.workspace.getConfiguration('conatus').get('codexPath');
  return resolver.resolve(cwd, configured, vscode.extensions.getExtension('openai.chatgpt')?.extensionPath, probe);
}

async function offerRuntime(root, cwd, lifetime) {
  const available = () => !lifetime.aborted && localWorkspace() === cwd && vscode.workspace.isTrusted &&
    !vscode.workspace.getConfiguration('conatus').get('codexPath');
  if (!available()) return false;
  const answer = await vscode.window.showInformationMessage('No compatible stable Codex CLI was found.', {
    modal:true,
    detail:'Conatus can download Codex ' + managed.version + ' for Apple silicon from registry.npmjs.org (83 MiB). It will verify and reuse the runtime across updates. You can also install a stable standalone CLI. Chat works without Codex.',
  }, 'Download Codex');
  if (answer !== 'Download Codex' || !available()) return false;
  return vscode.window.withProgress({location:vscode.ProgressLocation.Notification,
    title:'Downloading Codex ' + managed.version, cancellable:true}, async (progress, token) => {
    const controller = new AbortController();
    const cancel = token.onCancellationRequested(() => controller.abort());
    const timeout = AbortSignal.timeout(600000);
    const signal = AbortSignal.any([lifetime, controller.signal, timeout]);
    let previous = 0;
    try {
      await managed.install(root, signal, fraction => {
        const percent = Math.floor(fraction * 100);
        if (percent > previous) progress.report({increment:percent-previous,
          message:percent === 100 ? 'Verifying…' : percent + '%'});
        previous = percent;
      });
      return available();
    } catch (error) {
      if (controller.signal.aborted || lifetime.aborted) return false;
      throw Error('Could not install Codex. ' + (timeout.aborted ? 'Download timed out.' : asError(error).message));
    } finally { cancel.dispose(); }
  });
}

function createRuntime(context) {
  const lifetime = new AbortController();
  context.subscriptions.push({dispose:() => lifetime.abort()});
  const resolver = new RuntimeResolver(vscode.Uri.joinPath(context.globalStorageUri,'runtimes').fsPath,
    (root,cwd) => offerRuntime(root,cwd,lifetime.signal));
  return resolver;
}

module.exports = {createRuntime, locateCodex, localWorkspace};
