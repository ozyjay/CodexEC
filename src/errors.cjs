/** @param {unknown} cause */
function asError(cause) {
  if (cause instanceof Error) return cause;
  return new Error('Unexpected failure.', { cause });
}

/** @param {unknown} cause */
function errorCode(cause) {
  if (cause && typeof cause === 'object' && 'code' in cause && typeof cause.code === 'string') return cause.code;
}

module.exports = { asError, errorCode };
