/**
 * @param {{startNew(): void}} store
 * @param {{active: object | undefined, newConversation(): void}} session
 * @param {{changed(): void}} handover
 * @returns {void}
 */
function startNewConversation(store, session, handover) {
  if (session.active) return;
  store.startNew();
  session.newConversation();
  handover.changed();
}

module.exports = { startNewConversation };
