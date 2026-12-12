const vscode = require('vscode');
const { readFile } = require('node:fs/promises');

function activate(context) {
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');

  const provider = {
    async resolveWebviewView(view) {
      const { webview } = view;
      webview.options = { enableScripts: true, localResourceRoots: [media] };
      const html = await readFile(vscode.Uri.joinPath(media, 'index.html').fsPath, 'utf8');
      webview.html = html
        .replaceAll('{{cspSource}}', webview.cspSource)
        .replace('{{media}}', webview.asWebviewUri(media).toString());
    },
  };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('codexec.conversation', provider),
  );
}

module.exports = { activate };
