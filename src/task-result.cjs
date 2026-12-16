function activityCounts(entry) {
  const activities = entry.activities ?? [];
  const commands = activities.filter(a => a.kind === 'command');
  return {
    commands: commands.length,
    succeeded: commands.filter(a => a.status === 'completed' && a.exitCode === 0).length,
    failures: commands.filter(a => a.status === 'failed' || (Number.isInteger(a.exitCode) && a.exitCode !== 0)).length,
    changes: activities.filter(a => a.kind === 'files' && a.status === 'completed').length,
  };
}

// Only return facts derived from recorded activity. Never copy free-form agent output.
function summary(entry) {
  const activities = entry.activities ?? [];
  const changes = activities.filter(a => a.kind === 'files' && a.status === 'completed');
  const files = new Map();
  for (const item of changes) {
    item.lines.forEach((file,i) => files.set(file,item.operations?.[i] ?? 'Changed'));
  }
  const {commands, succeeded, failures:failed} = activityCounts(entry);
  const report = entry.status === 'completed' && /^(?:[ \t]*[-*] )?Tests (passed|failed)\.?[ \t]*$/im.exec(entry.reply ?? '');
  return [
    'Codex task · ' + entry.status,
    files.size ? 'Recorded changes · ' + files.size + (files.size === 1 ? ' file' : ' files') +
      [...files].slice(0, 10).map(([file,operation]) =>
        '\n' + operation + ' ' + file.replace(/[\r\n]/g, ' ').slice(0, 100)).join('') +
      (files.size > 10 ? '\nAdditional files in Codex.' : '') : 'No completed file changes recorded.',
    'Commands · ' + succeeded + ' succeeded, ' + failed + ' failed, ' +
      (commands - succeeded - failed) + ' unconfirmed.',
    report && 'Codex reported · Tests ' + report[1].toLowerCase(),
    'Verification · Test coverage and acceptance criteria unconfirmed.',
    (failed || entry.status !== 'completed') && 'Outstanding · Review incomplete work or failures in Codex.',
  ].filter(Boolean).join('\n');
}

module.exports = {activityCounts, summary};
