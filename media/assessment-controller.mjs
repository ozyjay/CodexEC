import { assessDraft } from './assessment.mjs';

export class AssessmentController {
  constructor(postMessage, nextRequestId) {
    this.postMessage = postMessage;
    this.nextRequestId = nextRequestId;
  }

  assess(context, signal, trigger, remote) {
    this.error = '';
    this.result = undefined;
    const { draft, mode } = context;
    if (signal.aborted) return null;
    if (!remote) {
      const advice = assessDraft(context);
      this.postMessage({
        type: 'assessmentLocal', mode, trigger,
        outcome: advice?.question ? 'clarification' : advice ? 'recommendation' : 'no-suggestion',
      });
      return advice;
    }
    if (draft.length > 32000) {
      this.error = 'too-long';
      return null;
    }
    return new Promise(resolve => {
      const requestId = this.nextRequestId();
      const finish = advice => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
        this.pending = undefined;
        resolve(advice);
      };
      const abort = () => {
        finish(null);
        this.postMessage({ type: 'assessmentCancel', requestId });
      };
      const timeout = setTimeout(() => {
        this.error = 'timeout';
        finish(null);
        this.postMessage({ type: 'assessmentCancel', requestId, reason: 'timeout' });
      }, 50000);
      signal.addEventListener('abort', abort, { once: true });
      this.pending = { requestId, finish };
      this.postMessage({ type: 'assessmentRequest', requestId, draft, mode, trigger });
    });
  }

  receive(data) {
    if (!this.pending || this.pending.requestId !== data.requestId) return false;
    this.error = data.cancelled ? 'cancelled' : data.error ?? '';
    this.result = data.result;
    this.pending.finish(data.result?.advice ?? null);
    return true;
  }
}
