// Recover the exact pre-image of a Codex update from the observed result.
// Matching the whole pre-image against Git also checks lines outside the hunks.
function previousText(result, diff) {
  const invalid = () => { throw Error('Cannot verify Work patch contents.'); };
  if (!diff || !diff.endsWith('\n') || diff.includes('\0')) invalid();
  const patch = diff.slice(0,-1).split('\n');
  const after = result.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const before = [];
  let cursor = 0, i = 0;
  while (i < patch.length) {
    const header = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@$/.exec(patch[i++]);
    if (!header) throw Error('Unsupported Work patch header.');
    const oldCount = Number(header[2] ?? 1), newCount = Number(header[4] ?? 1);
    const oldStart = Number(header[1]) - Number(oldCount > 0);
    const newStart = Number(header[3]) - Number(newCount > 0);
    if (newStart < cursor || newStart > after.length) invalid();
    while (cursor < newStart) before.push(after[cursor++]);
    if (oldStart !== before.length) invalid();
    let changed = false;
    while (i < patch.length && !patch[i].startsWith('@@')) {
      const row = patch[i++];
      const op = row[0];
      if (op !== ' ' && op !== '+' && op !== '-') invalid();
      const noNewline = patch[i] === '\\ No newline at end of file';
      if (noNewline) i++;
      const line = row.slice(1) + (noNewline ? '' : '\n');
      if (op !== '-' && after[cursor++] !== line) invalid();
      if (op !== '+') before.push(line);
      if (op !== ' ') changed = true;
    }
    if (!changed || before.length !== oldStart + oldCount || cursor !== newStart + newCount) invalid();
  }
  while (cursor < after.length) before.push(after[cursor++]);
  if (before.some((line,index) => index < before.length - 1 && !line.endsWith('\n'))) invalid();
  return before.join('');
}

module.exports = {previousText};
