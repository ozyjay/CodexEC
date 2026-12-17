const { realpath } = require('node:fs/promises');
const path = require('node:path');

async function openWorkspaceFile(vscode, cwd, file, line) {
  if (!cwd || typeof file !== 'string' || !file) return;
  try {
    let endLine;
    // Chat references already supply a filesystem path and line separately.
    if (line === undefined) {
      const [pathname, fragment] = file.split('#');
      file = decodeURIComponent(pathname);
      const match = /^L(\d+)(?:-L?(\d+))?$/.exec(fragment);
      if (match) {
        line = Number(match[1]);
        endLine = Number(match[2]);
      }
    }
    if (!file || file.includes('\0')) return;
    const root = await realpath(cwd);
    const destination = await realpath(path.resolve(cwd, file));
    const relative = path.relative(root, destination);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return;
    const editor = await vscode.window.showTextDocument(vscode.Uri.file(destination));
    const { document } = editor;
    if (Number.isSafeInteger(line) && line > 0 && line <= document.lineCount) {
      const last = endLine !== undefined && Number.isSafeInteger(endLine) && endLine >= line ? Math.min(endLine, document.lineCount) : line;
      editor.selection = new vscode.Selection(document.lineAt(line - 1).range.start, document.lineAt(last - 1).range.end);
      editor.revealRange(editor.selection);
    }
  } catch {
    void vscode.window.showWarningMessage('Could not open this workspace file.');
  }
}

module.exports = { openWorkspaceFile };
