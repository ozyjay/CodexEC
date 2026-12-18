const {activityCounts,verificationEvidence} = require('./verification.cjs');

function failedVerification(entry) {
  return verificationEvidence(entry).outcome === 'failed';
}

function formatReport(report) {
  if (!report) return;
  switch (report.kind) {
    case 'suite': return report.passed + ' tests passed, type checking and git diff --check passed';
    case 'counts': return report.passed + ' passed, ' + report.failed + ' failed' +
      (report.skipped !== undefined ? ', ' + report.skipped + ' skipped' : '');
    case 'check': return (report.typescript ? 'TypeScript checks passed, ' : '') + report.passed + ' tests passed';
    case 'tests': return report.outcome === 'failed' ? 'Tests failed' : 'Tests passed';
  }
}

function summary(entry) {
  const activities = entry.activities ?? [];
  const changes = activities.filter(a => a.kind === 'files' && a.status === 'completed');
  const files = new Map();
  for (const item of changes) {
    item.lines.forEach((file,i) => files.set(file,item.operations?.[i] ?? 'Changed'));
  }
  const {counts,checks,report,outcome,otherFailure,unconfirmed} = verificationEvidence(entry);
  const {succeeded, failures:failed} = counts;
  // Shell writes have no fileChange event. Only recognise a literal, relative
  // here-document target at the start of a successful command.
  for (const item of activities) {
    if (item.kind !== 'command' || item.status !== 'completed' || item.exitCode !== 0) continue;
    const target = /^(?:\/(?:usr\/)?bin\/(?:ba|z)?sh -lc ["'])?cat +>>? +(?:\.\/)?([\w-][\w./-]{0,199}) +<< *['"]?\w+['"]?\r?\n/.exec(item.lines?.[0] ?? '')?.[1];
    if (target && !target.split('/').includes('..') && !files.has(target)) files.set(target, 'Shell write to');
  }
  const checkFailed = outcome === 'failed';
  return [
    'Codex task · ' + entry.status,
    files.size ? 'Recorded changes · ' + files.size + (files.size === 1 ? ' file' : ' files') +
      [...files].slice(0, 10).map(([file,operation]) =>
        '\n' + operation + ' ' + file.replace(/[\r\n]/g, ' ').slice(0, 100)).join('') +
      (files.size > 10 ? '\nAdditional files in Codex.' : '') : 'No completed file changes recorded.',
    'Commands · ' + succeeded + ' succeeded, ' + failed + ' failed, ' +
      unconfirmed + ' unconfirmed.',
    ...checks.map(check => check.outcome === 'unknown' ? 'Unconfirmed · ' + check.command :
      'Observed · ' + check.command + (check.exitCode === undefined ? '' : ' · exit ' + check.exitCode) +
      (check.status === 'failed' ? ' (failed)' : '')),
    report ? 'Codex reported · ' + formatReport(report) : !checks.length && 'Verification · No recognised test result.',
    failed && !otherFailure && !checkFailed && 'Earlier failed checks passed on rerun.',
    (checkFailed || otherFailure || entry.status !== 'completed') && 'Outstanding · Review incomplete work or failures in Codex.',
  ].filter(Boolean).join('\n');
}

module.exports = {activityCounts, summary, failedVerification, verificationEvidence};
