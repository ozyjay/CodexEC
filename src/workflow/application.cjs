const {asError} = require('../errors.cjs');
const {WorkflowCoordinator} = require('./workflow.cjs');

// Only the application can combine a reviewed Work proposal with live automation consent.
class WorkflowApplication {
  /** @param {import('./tasks.cjs').TaskCoordinator} tasks */
  constructor(tasks, options) {
    this.tasks = tasks;
    this.workflow = new WorkflowCoordinator({...options,handover:tasks.handover,history:tasks.history});
    tasks.onOutcome = ({kind,record}) => this.workflow.finished(record,kind === 'recovered');
    this.workflow.onContinuation = request => this.continuePlan(request);
  }

  review(index) {
    const entry = this.tasks.chat.entries[index];
    this.tasks.review(index,this.workflow.projectFor(entry));
  }

  async run(message) {
    const proposal = this.tasks.proposal(message);
    const {preview,request} = proposal;
    const {automation} = message;
    const source = automation && this.workflow.projectFor(this.tasks.chat.entries[preview.index]);
    const validate = () => this.workflow.validate(automation,request.share,preview.attachment.destinationId,source);
    let previous = validate();
    let git;
    if (automation?.commitMilestones) {
      git = await this.workflow.startGit(preview.cwd);
      if (!git || !this.tasks.valid(preview)) throw Error('Proposal changed. Review the task again.');
      previous = validate();
    }
    this.tasks.consume(preview);
    return this.dispatch(proposal,automation,previous,git);
  }

  continuePlan({id,reviewId,taskId}) {
    const {workflow} = this;
    const w = workflow.state;
    const previous = this.tasks.history.find(taskId);
    if (!workflow.authorised || !workflow.runUntilComplete || w?.stage !== 'continuing' ||
        w.id !== id || w.task !== taskId || w.review !== reviewId || previous?.state !== 'completed')
      throw Error('Milestone approval changed.');
    const proposal = this.tasks.continuation({chat:w.chat,codex:w.codex,draft:w.plan.pending[0],reviewId},previous);
    const automation = {goal:w.goal,plan:w.plan,adaptive:w.adaptive,effort:w.effort,
      planTask:w.task,version:workflow.version,runUntilComplete:true,commitMilestones:workflow.git ? true : undefined};
    workflow.validate(automation,true,w.codex);
    this.dispatch(proposal,automation,w,workflow.git);
  }

  dispatch(proposal,automation,previous,git) {
    const {tasks,workflow} = this;
    // Reject a stale destination before writing the plan.
    tasks.destination(proposal.preview);
    const prepared = workflow.prepare(automation,previous);
    const planFile = prepared?.project?.name;
    const {sourceId,destinationId} = proposal.preview.attachment;
    const id = automation && workflow.nextId(sourceId,destinationId,prepared);
    const outcome = tasks.dispatch(proposal,{workflow:id,planFile,milestone:automation?.plan?.pending[0],
      recordPatch:git?.beginTask(proposal.request.id,planFile)});
    workflow.accepted(outcome.record,automation,prepared,git,id);
    tasks.chat.onChange();
    return outcome;
  }

  async handle(message) {
    try {
      if (message.action === 'review') return this.review(message.index);
      if (message.action !== 'run') return this.tasks.handle(message);
      await this.run(message);
      this.tasks.handover.post?.({type:'taskAccepted'});
    } catch (error) {
      this.tasks.handover.post?.({type:'taskError',error:asError(error).message});
    }
  }
}

module.exports = {WorkflowApplication};
