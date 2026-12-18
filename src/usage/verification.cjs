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

// Interpret only recognised Work reply lines. No free-form prose enters the evidence.
function reportLine(reply) {
  const suite = /^(?:\*\*Verification:\*\* )?All (\d{1,8}) tests passed, type checking passed and `git diff --check` passed\.(?: Live development-host verification was not performed\.)?$/im.exec(reply);
  if (suite) return {kind:'suite',outcome:Number(suite[1]) ? 'reported' : 'unknown',passed:Number(suite[1])};
  const counts = /^(?:[-*] )?(?:\*\*)?Tests:(?:\*\*)? (\d{1,8}) passed, (\d{1,8}) failed(?:, (\d{1,8}) skipped)?\.?[ \t]*$/im.exec(reply);
  if (counts) {
    const passed = Number(counts[1]), failed = Number(counts[2]);
    return {kind:'counts',passed,failed,skipped:counts[3] && Number(counts[3]),
      outcome:failed ? 'failed' : passed ? 'reported' : 'unknown'};
  }
  const checks = /^(?:\*\*)?Verification:(?:\*\*)? `npm run check` passed (both TypeScript checks and )?all (\d{1,8}) tests\.?[ \t]*$/im.exec(reply);
  if (checks) return {kind:'check',typescript:!!checks[1],passed:Number(checks[2]),outcome:Number(checks[2]) ? 'reported' : 'unknown'};
  const result = /^(?:[ \t]*[-*] )?Tests (passed|failed)\.?[ \t]*$/im.exec(reply);
  if (result) return {kind:'tests',outcome:result[1].toLowerCase() === 'failed' ? 'failed' : 'reported'};
}

function testReport(entry) {
  if (entry.status !== 'completed' || typeof entry.reply !== 'string') return;
  let report;
  for (const line of entry.reply.split(/\r?\n/)) {
    const result = reportLine(line);
    if (result?.outcome === 'failed') return result;
    if (result && (!report || report.outcome === 'unknown')) report = result;
  }
  return report;
}

// A pipeline, command sequence or arbitrary script cannot establish a check result.
function checkName(activity) {
  const raw = activity.lines?.[0] ?? '';
  if (typeof raw !== 'string') return;
  const shell = /^\/(?:usr\/)?bin\/(?:bash|zsh|sh) -lc (['"])([^'"\r\n]+)\1$/.exec(raw);
  const command = shell?.[2] ?? raw;
  if (!/^(?:npm (?:run (?:check|typecheck|test|lint|build|bundle)|test)|node --test|git diff --check|cargo (?:test|check)|go test \.\/\.\.|python3 -m (?:pytest|unittest)|pytest)$/.test(command)) return;
  return command;
}

/** @typedef {'observed'|'reported'|'failed'|'unknown'} VerificationOutcome */

function verificationEvidence(entry) {
  /** @type {Map<string,{command:string,exitCode:number|undefined,status:string,outcome:VerificationOutcome}>} */
  const latest = new Map();
  let otherFailure = false;
  for (const activity of entry.activities ?? []) {
    if (activity.kind !== 'command') continue;
    const command = checkName(activity);
    const exitCode = Number.isInteger(activity.exitCode) ? activity.exitCode : undefined;
    const failed = activity.status === 'failed' || (exitCode !== undefined && exitCode !== 0);
    if (!command) {
      if (failed) otherFailure = true;
      continue;
    }
    const outcome = failed ? 'failed' : activity.status === 'completed' && exitCode === 0 ? 'observed' : 'unknown';
    // An incomplete retry cannot clear a known failure.
    if (outcome === 'unknown' && latest.get(command)?.outcome === 'failed') continue;
    latest.set(command,{command,exitCode,status:activity.status,outcome});
  }
  const checks = [...latest.values()];
  const report = testReport(entry);
  const failed = report?.outcome === 'failed' || checks.some(check => check.outcome === 'failed');
  const observed = checks.some(check => check.outcome === 'observed');
  /** @type {VerificationOutcome} */
  const outcome = failed ? 'failed' : observed ? 'observed' : report?.outcome === 'reported' ? 'reported' : 'unknown';
  const counts = activityCounts(entry);
  const unconfirmed = counts.commands - counts.succeeded - counts.failures;
  return {outcome,checks,report,otherFailure,counts,unconfirmed};
}

module.exports = {activityCounts,verificationEvidence};
