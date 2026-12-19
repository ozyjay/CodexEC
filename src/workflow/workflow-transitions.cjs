// Decisions use only the supplied facts. An absent transition leaves the workflow alone.
const paused = reason => ({stage:'paused', reason});
const reviewable = record => record?.state === 'completed' && record.share && record.summary;

function restore(w, selected = true) {
  if (!w) return;
  // The document can be newer than the last completed workspace write.
  if (w.project) {
    if (!w.unavailable && w.plan?.pending.length === 0) return {stage:'complete'};
  } else if (w.stage === 'complete') return;
  if (!selected) return {stage:'paused'};
  return paused(w.unavailable ? 'Use Open plan to locate the saved document.' : 'Review settings to resume this session.');
}

function pause(w, lastReviewTask, reason = 'Paused') {
  return {
    stopReview:w?.stage === 'reviewing' && lastReviewTask === w.task,
    transition:w && w.stage !== 'complete' ? paused(reason) : undefined,
  };
}

function interruption(w, {authorised, settingsChanged, matches, linkId, revisionChanged, workActive}) {
  if (!authorised) return;
  if (settingsChanged) return paused('Provider, effort checker or permissions changed.');
  if (!w || !matches || (w.link && w.link !== linkId)) return paused('The linked conversation changed.');
  if (['checking','reviewing'].includes(w.stage) && (revisionChanged || workActive))
    return paused('Conversation changed during review.');
}

function readyForReview(w, {authorised, workActive, chatActive, pending, preview}) {
  return !!authorised && w?.stage === 'waiting' && !workActive && !chatActive && !pending && !preview;
}

function command(w, message) {
  if (!w || w.id !== message.id) return;
  if (message.action === 'pause' || message.action === 'end') return message.action;
  if (message.action === 'resume' && w.stage === 'paused' && message.config) return 'resume';
}

// Recovered results may contribute evidence and counts, never live review authority.
function afterWork(w, record, {recovered, authorised, verificationRequired, verification, linkId}) {
  if (recovered || !authorised || w?.stage !== 'working' || w.task !== record.id) return;
  if (!reviewable(record)) return paused('Check the Work outcome before continuing.');
  // Unknown evidence still needs Guide review. A missing exchange or known failure stops automation.
  if (verificationRequired && !['observed','reported','unknown'].includes(verification))
    return paused('Check verification in Work before continuing.');
  if (!linkId) return paused('Review the conversation link.');
  return {stage:'waiting', link:linkId};
}

function canResume(w, record, matches, linkedCodex) {
  return w?.stage === 'paused' && !!record && record.id === w.task && !!matches &&
    (record.state !== 'completed' || linkedCodex === w.codex);
}

function resume(w, record, {activeTask, reviewed, hasFollowUps, summariesChanged, hasPlan}) {
  if (w?.stage !== 'paused' || w.task !== record?.id) return;
  if (summariesChanged) return paused('Work changed. Check the summaries and resume again.');
  if (activeTask === w.task) return {stage:'working'};
  if (reviewable(record) && (!reviewed || hasFollowUps || (hasPlan && reviewed.decision === 'blocked')))
    return {stage:'waiting'};
  return {stage:'approval',reason:'Waiting for your next approved task.'};
}

function startReview(w, record, {hasEntry, recovering, reviewed}) {
  if (w?.stage !== 'waiting') return;
  if (!reviewable(record) || record.id !== w.task || !hasEntry || (!recovering && reviewed))
    return paused('Review the saved result in Work.');
  return {stage:'checking'};
}

function afterCheck(w, authorised, question) {
  if (!authorised || w?.stage !== 'checking') return;
  return question ? paused(question) : {stage:'reviewing'};
}

function reviewResult(w, review, canCommit) {
  if (w?.stage !== 'reviewing' || w.review !== review.id) return;
  if (review.status !== 'completed' || !review.decision)
    return paused(review.error ? 'Guide review incomplete. ' + review.error : 'Review incomplete. Check the reply or retry.');
  return {commit:!!canCommit && !!review.milestone?.met};
}

function afterReview(w, review, {runUntilComplete, commitError}) {
  if (!['reviewing','committing'].includes(w?.stage) || w.review !== review.id) return;
  if (commitError && review.decision !== 'complete') return paused(commitError);
  if (review.decision === 'blocked') return paused('Guide needs your input.');
  if (review.decision === 'complete') return {stage:'complete',reason:commitError || 'Goal met'};
  if (runUntilComplete && review.decision === 'propose' &&
      w.plan?.completed.at(-1)?.review === review.id && w.plan.pending.length)
    return {stage:'continuing'};
  return {stage:'approval'};
}

module.exports = {
  restore, pause, interruption, readyForReview, command, afterWork, canResume, resume,
  startReview, afterCheck, reviewResult, afterReview,
};
