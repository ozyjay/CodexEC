/** @typedef {import('./assessment.mjs').Advice} Advice */
/** @typedef {{id?:string, defaultEffort:string, efforts:string[]}} Model */
/** @typedef {{mode:string, model:Model, draft:string}} Draft */

export class Composer {
  draft = '';
  /** @type {Advice | null} */
  advice = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  pendingAssessment;
  assessmentState = 'idle';
  revision = 0;
  effortRevision = 0;

  /**
   * @param {{mode:string, model:Model, delay?:number, trigger?:string, onChange:()=>void,
   *   assess:(context:Draft, signal:AbortSignal)=>Advice | null | undefined | Promise<Advice | null>}} options
   */
  constructor({ mode, model, assess, onChange, delay = 450, trigger = 'automatic' }) {
    this.mode = mode;
    this.model = model;
    this.effort = model.defaultEffort;
    this.preferredEffort = this.effort;
    this.assess = assess;
    this.onChange = onChange;
    this.delay = delay;
    this.assessmentTrigger = trigger;
  }

  /** @param {string} mode @param {Model} model */
  setContext(mode, model, effort = this.preferredEffort) {
    this.mode = mode;
    this.model = model;
    this.effort = model.efforts.includes(effort) ? effort : model.defaultEffort;
    this.preferredEffort = this.effort;
    this.revision++;
    this.scheduleAssessment();
  }

  /** @param {string} draft */
  edit(draft) {
    this.draft = draft;
    this.revision++;
    this.scheduleAssessment();
  }

  /** @param {string} trigger */
  configureAssessment(trigger, delay = this.delay) {
    this.assessmentTrigger = trigger;
    this.delay = delay;
    this.scheduleAssessment();
  }

  /** @param {string} effort */
  select(effort) {
    if (!this.model.efforts.includes(effort)) return;
    this.applied = false;
    this.effort = effort;
    this.preferredEffort = effort;
    this.onChange();
  }

  /** @param {Advice | null} advice */
  apply(advice) {
    if (advice !== this.advice || !advice?.effort) return false;
    this.applied = true;
    this.effortRevision++;
    this.effort = advice.effort;
    this.onChange();
    return true;
  }

  prepareSubmission() {
    if (!this.draft.trim()) return null;
    const turn = { mode: this.mode, draft: this.draft, effort: this.effort };
    return { turn, revision: this.revision, effortRevision: this.effortRevision };
  }

  /** @param {{revision:number, effortRevision:number}} submission */
  acceptSubmission({ revision, effortRevision }) {
    // Typing can start a new draft before the host accepts the previous one.
    if (effortRevision === this.effortRevision) this.effort = this.preferredEffort;
    if (revision === this.revision) this.edit('');
    else this.onChange();
  }

  scheduleAssessment() {
    clearTimeout(this.pendingAssessment);
    this.pendingAssessment = undefined;
    this.assessmentController?.abort();
    this.assessmentController = null;
    this.applied = false;
    this.advice = null;
    this.assessmentState = 'idle';
    if (this.assessmentTrigger === 'automatic' && this.draft.trim()) {
      this.pendingAssessment = setTimeout(() => void this.checkDraft(), this.delay);
    }
    this.onChange();
  }

  async checkDraft() {
    if (!this.draft.trim() || this.assessmentState === 'checking' || this.advice) return;
    clearTimeout(this.pendingAssessment);
    this.pendingAssessment = undefined;
    const controller = new AbortController();
    this.assessmentController = controller;
    this.assessmentState = 'checking';
    this.onChange();
    const context = { draft: this.draft, mode: this.mode, model: this.model };
    let advice;
    try {
      advice = await this.assess(context, controller.signal);
    } catch {
      // Assessment is optional. A failure leaves the composer available.
    }
    if (controller.signal.aborted) return;
    this.assessmentController = null;
    if (advice && (advice.question || (advice.effort !== undefined && this.model.efforts.includes(advice.effort)))) this.advice = advice;
    this.assessmentState = this.advice ? 'ready' : 'noAdvice';
    this.onChange();
  }
}
