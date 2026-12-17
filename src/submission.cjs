/** @typedef {{id: string} | null | undefined} SubmissionModel */

/**
 * Ignore malformed messages. Valid requests need an acknowledgement even if
 * the selected model changed or the destination declined the turn.
 * @param {Record<string, unknown> | null | undefined} message
 * @param {SubmissionModel} chatModel
 * @param {SubmissionModel} codexModel
 * @param {{send(mode: 'chat' | 'codex', message: Record<string, unknown>): boolean}} handover
 * @returns {boolean | undefined}
 */
function submit(message, chatModel, codexModel, handover) {
  if (message?.type !== 'chatSend' && message?.type !== 'codexSend') return;
  if (typeof message.draft !== 'string' || !message.draft.trim() ||
      typeof message.effort !== 'string' || !Number.isSafeInteger(message.requestId)) return;

  const mode = message.type === 'chatSend' ? 'chat' : 'codex';
  const model = mode === 'chat' ? chatModel : codexModel;
  return !!model && message.modelId === model.id && handover.send(mode, message);
}

module.exports = { submit };
