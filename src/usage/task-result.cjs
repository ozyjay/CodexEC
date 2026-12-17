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
  const suite = /^(?:\*\*Verification:\*\* )?All (\d{1,8}) tests passed, type checking passed and `git diff --check` passed\.(?: Live development-host verification was not performed\.)?$/im.exec(reply);
  if (suite) return suite[1] + ' tests passed, type checking and git diff --check passed';
  const counts = /^(?:[-*] )?(?:\*\*)?Tests:(?:\*\*)? (\d{1,8}) passed, (\d{1,8}) failed(?:, (\d{1,8}) skipped)?\.?[ \t]*$/im.exec(reply);
  if (counts) return counts[1] + ' passed, ' + counts[2] + ' failed' +
    (counts[3] ? ', ' + counts[3] + ' skipped' : '');
  const checks = /^(?:\*\*)?Verification:(?:\*\*)? `npm run check` passed (both TypeScript checks and )?all (\d{1,8}) tests\.?[ \t]*$/im.exec(reply);
  if (checks) return (checks[1] ? 'TypeScript checks passed, ' : '') + checks[2] + ' tests passed';
  const result = /^(?:[ \t]*[-*] )?Tests (passed|failed)\.?[ \t]*$/im.exec(reply);
  if (result) return 'Tests ' + result[1].toLowerCase();
}

// Match whole commands only. Never infer a check result from a pipeline,
// command sequence or an arbitrary substring in a script.
function verification(activity) {
  if (activity.kind !== 'command' || !Number.isInteger(activity.exitCode) ||
      !['completed','failed'].includes(activity.status)) return;
  const raw = activity.lines?.[0] ?? '';
  const shell = /^\/(?:usr\/)?bin\/(?:bash|zsh|sh) -lc (['"])([^'"\r\n]+)\1$/.exec(raw);
  const command = shell?.[2] ?? raw;
  if (!/^(?:npm (?:run (?:check|typecheck|test|lint|build|bundle)|test)|node --test|git diff --check|cargo (?:test|check)|go test \.\/\.\.|python3 -m (?:pytest|unittest)|pytest)$/.test(command)) return;
  return command;
}

// Keep command totals for the audit trail, but judge each check by its latest result.
function verificationResults(entry) {
  const latest = new Map();
  let otherFailure = false;
  for (const activity of entry.activities ?? []) {
    if (activity.kind !== 'command') continue;
    const check = verification(activity);
    const failed = activity.status === 'failed' || (Number.isInteger(activity.exitCode) && activity.exitCode !== 0);
    if (check) latest.set(check,{activity,failed});
    else if (failed) otherFailure = true;
  }
  const report = testReport(entry);
  const failed = [...latest.values()].some(result => result.failed) || /Tests failed|[1-9]\d* failed/i.test(report ?? '');
  return {latest,report,failed,otherFailure};
}

function failedVerification(entry) {
  return verificationResults(entry).failed;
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
  const {latest,report,failed:checkFailed,otherFailure} = verificationResults(entry);
  const checks = [...latest].map(([command,{activity}]) =>
    command + ' · exit ' + activity.exitCode + (activity.status === 'failed' ? ' (failed)' : ''));
  return [
    'Codex task · ' + entry.status,
    files.size ? 'Recorded changes · ' + files.size + (files.size === 1 ? ' file' : ' files') +
      [...files].slice(0, 10).map(([file,operation]) =>
        '\n' + operation + ' ' + file.replace(/[\r\n]/g, ' ').slice(0, 100)).join('') +
      (files.size > 10 ? '\nAdditional files in Codex.' : '') : 'No completed file changes recorded.',
    'Commands · ' + succeeded + ' succeeded, ' + failed + ' failed, ' +
      (commands - succeeded - failed) + ' unconfirmed.',
    ...checks.map(check => 'Observed · ' + check),
    report ? 'Codex reported · ' + report : !checks.length && 'Verification · No recognised test result.',
    failed && !otherFailure && !checkFailed && 'Earlier failed checks passed on rerun.',
    (checkFailed || otherFailure || entry.status !== 'completed') && 'Outstanding · Review incomplete work or failures in Codex.',
  ].filter(Boolean).join('\n');
}

module.exports = {activityCounts, summary, failedVerification};
