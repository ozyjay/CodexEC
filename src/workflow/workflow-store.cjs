const {restore} = require('./workflow-transitions.cjs');

const key = 'guide.workflow';

// Keep the original flat workspace record, including inline plans from older versions.
function progress(workflow) {
  if (!workflow) return;
  const {authorised,runUntilComplete,commitMilestones,git,controller,recovery,...saved} = workflow;
  if (saved.project) {
    delete saved.goal;
    delete saved.plan;
  }
  return saved;
}

class WorkflowStore {
  /** @type {Promise<void>} */ tail = Promise.resolve();

  constructor(storage, plans, warn) {
    this.storage = storage;
    this.plans = plans;
    this.warn = warn;
  }

  load() {
    const {otherPlans = [],...current} = this.storage.get(key) ?? {};
    return {
      state:current.id ? this.read(current,true) : undefined,
      otherPlans:otherPlans.map(plan => this.read(plan,false)),
    };
  }

  read(record, selected) {
    const w = structuredClone(progress(record));
    if (w.project) {
      try {
        const {project,goal,plan} = this.plans.read(w.project.name);
        Object.assign(w,structuredClone({project,goal,plan}),{unavailable:false});
      } catch {
        w.goal = 'Project plan unavailable';
        w.unavailable = true;
        this.warn('Could not load ' + w.project.name + '. Use Open plan to locate a renamed file or check its format in docs/plans.');
      }
    }
    return Object.assign(w,restore(w,selected));
  }

  save(state, otherPlans = []) {
    const current = progress(state);
    const snapshot = structuredClone(otherPlans.length
      ? {...current,otherPlans:otherPlans.map(progress)} : current);
    // Capture before enqueueing. Callers awaiting a write see its failure, while
    // the queue remains available for later saves and explicit clears.
    const write = this.tail.then(() => this.storage.update(key,snapshot));
    this.tail = write.catch(() => this.warn('Unable to save workflow progress.'));
    return write;
  }
}

module.exports = {WorkflowStore};
