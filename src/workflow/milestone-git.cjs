const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {existsSync,realpathSync} = require('node:fs');
const path = require('node:path');

const run = promisify(execFile);

// One live authorisation covers a single branch and a chain of verified commits.
class MilestoneGit {
  constructor(root, dirty) {
    if (['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR'].some(key => process.env[key]))
      throw Error('Open the repository without Git directory or index overrides.');
    this.root = root;
    this.dirty = dirty;
  }

  async git(...args) {
    try {
      const {stdout} = await run('git',args,{cwd:this.root,timeout:60000,
        env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
      return stdout.trimEnd();
    } catch {
      throw Error('Git ' + args[0] + ' failed. Check the repository, Git identity and hooks.');
    }
  }

  async inspect() {
    if (this.dirty()) throw Error('Save workspace edits before committing milestones.');
    const [root,dir,branch,head,status] = await Promise.all([
      this.git('rev-parse','--show-toplevel'),this.git('rev-parse','--absolute-git-dir'),
      this.git('symbolic-ref','HEAD'),this.git('rev-parse','--verify','HEAD'),
      this.git('status','--porcelain=v1','--no-renames','-z','--untracked-files=all','--ignore-submodules=none'),
    ]);
    if (realpathSync(root) !== realpathSync(this.root) || !branch.startsWith('refs/heads/'))
      throw Error('Open the Git repository root on a local branch.');
    if (['MERGE_HEAD','CHERRY_PICK_HEAD','REVERT_HEAD','rebase-apply','rebase-merge','sequencer','BISECT_LOG'].some(
      name => existsSync(path.join(dir,name)))) throw Error('Finish the current Git operation first.');
    if (this.branch && (this.branch !== branch || this.head !== head))
      throw Error('The Git branch or HEAD changed.');
    return {branch,head,status};
  }

  async start() {
    const {branch,head,status} = await this.inspect();
    if (status) throw Error('Commit or stash existing changes before enabling milestone commits.');
    this.branch = branch;
    this.head = head;
    return this;
  }

  async commit(title, name, guard) {
    const file = 'docs/plans/' + name;
    const {status} = await this.inspect();
    const changes = status.split('\0').filter(Boolean);
    if (changes.some(row => ![' M',' D','??'].includes(row.slice(0,2))))
      throw Error('Check staged files or conflicts before committing.');
    if (!changes.some(row => row.slice(3) === file)) throw Error('Git cannot see the updated plan.');
    guard();
    await this.git('add','-A','--','.');
    const staged = await this.inspect();
    const rows = staged.status.split('\0').filter(Boolean);
    const expected = new Set(changes.map(row => (row.startsWith('??') ? 'A' : row[1]) + '  ' + row.slice(3)));
    if (rows.length !== expected.size || rows.some(row => !expected.has(row)))
      throw Error('Files changed while staging. Review the index.');
    guard();
    const subject = title.replace(/\*\*/g,'').split(' — ')[0].trim().slice(0,100);
    await this.git('commit','-m','Milestone: ' + subject);
    const head = await this.git('rev-parse','HEAD');
    if (await this.git('rev-parse','HEAD^') !== this.head) throw Error('Check the new Git commit.');
    this.head = head;
    await this.start();
    return head.slice(0,8);
  }
}

module.exports = {MilestoneGit};
