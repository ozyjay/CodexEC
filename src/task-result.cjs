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

// Only extract bounded facts. Never copy command bodies or free-form agent output.
function testReport(entry) {
  if (entry.status !== 'completed') return;
  const reply = entry.reply ?? '';
  const counts = /^(?:[-*] )?(?:\*\*)?Tests:(?:\*\*)? (\d{1,8}) passed, (\d{1,8}) failed(?:, (\d{1,8}) skipped)?\.?[ \t]*$/im.exec(reply);
  if (counts) return counts[1] + ' passed, ' + counts[2] + ' failed' +
    (counts[3] ? ', ' + counts[3] + ' skipped' : '');
  const checks = /^(?:\*\*)?Verification:(?:\*\*)? `npm run check` passed (both TypeScript checks and )?all (\d{1,8}) tests\.?[ \t]*$/im.exec(reply);
  if (checks) return (checks[1] ? 'TypeScript checks passed, ' : '') + checks[2] + ' tests passed';
  const result = /^(?:[ \t]*[-*] )?Tests (passed|failed)\.?[ \t]*$/im.exec(reply);
  if (result) return 'Tests ' + result[1].toLowerCase();
}

function summary(entry) {
  const activities = entry.activities ?? [];
  const changes = activities.filter(a => a.kind === 'files' && a.status === 'completed');
  const files = new Map();
  for (const item of changes) {
    item.lines.forEach((file,i) => files.set(file,item.operations?.[i] ?? 'Changed'));
  }
  const {commands, succeeded, failures:failed} = activityCounts(entry);
  // Shell writes have no fileChange event. Only recognise a literal, relative
  // here-document target at the start of a successful command.
  for (const item of activities) {
    if (item.kind !== 'command' || item.status !== 'completed' || item.exitCode !== 0) continue;
    const target = /^(?:\/(?:usr\/)?bin\/(?:ba|z)?sh -lc ["'])?cat +>>? +(?:\.\/)?([\w-][\w./-]{0,199}) +<< *['"]?\w+['"]?\r?\n/.exec(item.lines?.[0] ?? '')?.[1];
    if (target && !target.split('/').includes('..') && !files.has(target)) files.set(target, 'Shell write to');
  }
  const report = testReport(entry);
  return [
    'Codex task · ' + entry.status,
    files.size ? 'Recorded changes · ' + files.size + (files.size === 1 ? ' file' : ' files') +
      [...files].slice(0, 10).map(([file,operation]) =>
        '\n' + operation + ' ' + file.replace(/[\r\n]/g, ' ').slice(0, 100)).join('') +
      (files.size > 10 ? '\nAdditional files in Codex.' : '') : 'No completed file changes recorded.',
    'Commands · ' + succeeded + ' succeeded, ' + failed + ' failed, ' +
      (commands - succeeded - failed) + ' unconfirmed.',
    report ? 'Codex reported · ' + report : 'Verification · No recognised test result.',
    (failed || entry.status !== 'completed') && 'Outstanding · Review incomplete work or failures in Codex.',
  ].filter(Boolean).join('\n');
}

module.exports = {activityCounts, summary};
