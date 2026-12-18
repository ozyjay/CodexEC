const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {existsSync,realpathSync,lstatSync,readFileSync} = require('node:fs');
const {mkdtemp,rm,writeFile} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {createHash} = require('node:crypto');
const path = require('node:path');
const {previousText} = require('./patch-content.cjs');

const run = promisify(execFile);
const unexpected = 'Changes outside the verified Work patches and plan. Review the working tree.';

function checkPrevious(actual, expected) {
  if (expected === null) {
    if (actual != null) throw Error(unexpected);
    return;
  }
  const [mode,hash] = (actual ?? '').split(' ');
  if (!['100644','100755'].includes(mode) || hash !== expected.hash || (expected.mode && mode !== expected.mode))
    throw Error(unexpected);
}

// One live authorisation covers a single branch and a chain of verified commits.
class MilestoneGit {
  static open(cwd, plans, dirty) {
    if (!cwd || cwd !== plans.root()) throw Error('Open the trusted Git workspace used by Work.');
    return new MilestoneGit(cwd,dirty,plans).start();
  }

  constructor(root, dirty, plans) {
    if (['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR'].some(key => process.env[key]))
      throw Error('Open the repository without Git directory or index overrides.');
    this.root = root;
    this.dirty = dirty;
    this.plans = plans;
  }

  git(...args) {
    return this.runGit(args);
  }

  async runGit(args, index = '') {
    try {
      const {stdout} = await run('git',args,{cwd:this.root,timeout:60000,
        env:{...process.env,GIT_TERMINAL_PROMPT:'0',...(index && {GIT_INDEX_FILE:index})}});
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

  // File names come from structured patch items, never from display lines,
  // command text, Guide output or a list of everything Git happens to see.
  beginTask(id, name) {
    const seen = new Set();
    const scope = this.scope = {id,name,files:new Map(),baseline:new Map(),invalid:false};
    return item => {
      if (this.scope !== scope || item.status !== 'completed' || seen.has(item.id)) return;
      // The terminal turn can repeat a streamed item. Never recapture its
      // contents after subsequent workspace edits.
      seen.add(item.id);
      try {
        for (const change of item.changes) this.recordChange(scope,change);
      } catch {
        // An unsupported patch must not interrupt Work or widen permission.
        scope.invalid = true;
      }
    };
  }

  recordChange({files,baseline}, {path:file,kind,diff}) {
    if (typeof diff !== 'string' || diff.includes('\0') || Buffer.from(diff).toString() !== diff)
      throw Error(unexpected);
    const source = this.relative(file);
    const target = kind.move_path == null ? source : this.relative(kind.move_path);
    // Check successive changes immediately. Batch the first pre-images into
    // one read of the authorised HEAD before staging, retaining only hashes.
    const expect = (name,prior) => {
      if (files.has(name)) checkPrevious(files.get(name),prior);
      else baseline.set(name,prior);
    };
    if (kind.type === 'delete') {
      if (target !== source) throw Error(unexpected);
      expect(source,{hash:this.hash(Buffer.from(diff))});
      files.set(source,null);
      return;
    }
    const {mode,bytes} = this.readFile(target);
    if (kind.type === 'add') {
      if (source !== target || mode !== '100644' || !bytes.equals(Buffer.from(diff))) throw Error(unexpected);
      expect(source,null);
    } else if (kind.type === 'update') {
      if (kind.move_path != null) {
        const suffix = '\n\nMoved to: ' + kind.move_path;
        if (target === source || !diff.endsWith(suffix)) throw Error(unexpected);
        diff = diff.slice(0,-suffix.length);
        expect(target,null);
      }
      const result = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
      const prior = target !== source && !diff ? result : previousText(result,diff);
      expect(source,{mode,hash:this.hash(Buffer.from(prior))});
      if (target !== source) files.set(source,null);
    } else throw Error(unexpected);
    files.set(target,mode + ' ' + this.hash(bytes));
  }

  async verifyBaseline(baseline,active,file) {
    const paths = new Set([...baseline.keys(),active,file]);
    const tree = await this.git('--literal-pathspecs','ls-tree','-z',this.head,'--',...paths);
    const entries = new Map();
    for (const row of tree.split('\0').filter(Boolean)) {
      const tab = row.indexOf('\t');
      const [mode,type,hash] = row.slice(0,tab).split(' ');
      if (type !== 'blob') throw Error(unexpected);
      entries.set(row.slice(tab+1),mode + ' ' + hash);
    }
    for (const [file,expected] of baseline) checkPrevious(entries.get(file),expected);
    // Archiving moves the active plan. Its destination must be new, but its
    // executable bit still comes from the original path at the authorised HEAD.
    if (file !== active && entries.has(file)) throw Error(unexpected);
    return entries.get(active)?.split(' ')[0] ?? '100644';
  }

  relative(file) {
    if (!file || file.includes('\uFFFD') || file.split(path.sep).some(p => p === '..' || p.toLowerCase() === '.git'))
      throw Error(unexpected);
    const root = realpathSync(this.root);
    const resolved = path.isAbsolute(file) ? file : path.resolve(root,file);
    const local = path.relative(this.root,resolved);
    const outside = p => !p || p === '..' || p.startsWith('..' + path.sep) || path.isAbsolute(p);
    const relative = outside(local) ? path.relative(root,resolved) : local;
    if (outside(relative)) throw Error(unexpected);
    return relative.split(path.sep).join('/');
  }

  readFile(file) {
    const target = path.join(realpathSync(this.root),file);
    const stat = lstatSync(target);
    if (!stat.isFile() || realpathSync(target) !== target) throw Error(unexpected);
    return {mode:stat.mode & 0o100 ? '100755' : '100644',bytes:readFileSync(target)};
  }

  hash(bytes) {
    return createHash(this.head.length === 64 ? 'sha256' : 'sha1')
      .update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
  }

  blob(file, planHash = '') {
    const {mode,bytes} = this.readFile(file);
    if (planHash && createHash('sha256').update(bytes).digest('hex') !== planHash) throw Error(unexpected);
    return mode + ' ' + this.hash(bytes);
  }

  async commitReviewed({title,task,project}, current) {
    const guard = () => {
      if (!current() || this.plans.root() !== this.root) throw Error('The session changed during commit.');
      this.plans.check(project);
    };
    guard();
    const scope = this.scope;
    this.scope = undefined;
    if (!scope || scope.invalid || scope.id !== task || scope.name !== project.name) throw Error(unexpected);
    const active = 'docs/plans/' + scope.name;
    const file = project.archived ? 'docs/plans/completed/' + scope.name : active;
    const planMode = await this.verifyBaseline(scope.baseline,active,file);
    const {status} = await this.inspect();
    const changes = status.split('\0').filter(Boolean);
    if (changes.some(row => ![' M',' D','??'].includes(row.slice(0,2))))
      throw Error('Check staged files or conflicts before committing.');
    if (!changes.some(row => row.slice(3) === file)) throw Error('Git cannot see the updated plan.');
    guard();
    const files = scope.files;
    if (files.has(file) || files.has(active)) throw Error(unexpected);
    const plan = this.blob(file,project.hash);
    if (!plan.startsWith(planMode + ' ')) throw Error('Project plan mode changed. Review its executable bit.');
    files.set(file,plan);
    if (project.archived && changes.includes(' D ' + active)) files.set(active,null);
    if (changes.length !== files.size) throw Error(unexpected);
    for (const row of changes) {
      const name = row.slice(3);
      if (!files.has(name) || files.get(name) !== (row.startsWith(' D') ? null : this.blob(name)))
        throw Error(unexpected);
    }
    await this.git('--literal-pathspecs','add','--',...files.keys());
    const staged = await this.inspect();
    const rows = staged.status.split('\0').filter(Boolean);
    const expected = new Set(changes.map(row => (row.startsWith('??') ? 'A' : row[1]) + '  ' + row.slice(3)));
    if (rows.length !== expected.size || rows.some(row => !expected.has(row)))
      throw Error('Files changed while staging. Review the index.');
    const tree = await this.git('write-tree');
    await this.verifyTree(tree,files);
    const subject = title.replace(/\*\*/g,'').split(' — ')[0].trim().slice(0,100);
    const head = await this.commitTree(tree,'Milestone: ' + subject,staged.status,guard);
    this.head = head;
    await this.start();
    guard();
    return head.slice(0,8);
  }

  async verifyTree(tree,files) {
    const diff = await this.git('diff-tree','-r','--no-renames','--ignore-submodules=none','--raw','--no-abbrev','-z',this.head,tree);
    const fields = diff.split('\0');
    if (fields.length !== files.size * 2 + 1) throw Error(unexpected);
    for (let i = 0; i < fields.length - 1; i += 2) {
      const [,mode,,hash,change] = fields[i].split(' ');
      if (files.get(fields[i+1]) !== (change === 'D' ? null : mode + ' ' + hash)) throw Error(unexpected);
    }
  }

  // A normal git commit rereads the index after hooks. Run the hooks on a
  // private index and commit only the immutable tree we already verified.
  async commitTree(tree,subject,status,guard) {
    const dir = await mkdtemp(path.join(tmpdir(),'conatus-commit-'));
    try {
      const index = path.join(dir,'index');
      const message = path.join(dir,'COMMIT_EDITMSG');
      await writeFile(message,subject + '\n');
      await this.runGit(['read-tree',tree],index);
      for (const [name,...args] of [['pre-commit'],['prepare-commit-msg',message,'message'],['commit-msg',message]]) {
        guard();
        try { await this.runGit(['hook','run','--ignore-missing',name,'--',...args],index); }
        catch { throw Error('Git commit failed. Check the ' + name + ' hook and Git hook run support.'); }
        if (await this.runGit(['write-tree'],index) !== tree) throw Error(unexpected);
      }
      const sign = await this.git('config','--type=bool','--default=false','--get','commit.gpgSign');
      guard();
      const head = await this.git('commit-tree',tree,'-p',this.head,...(sign === 'true' ? ['-S'] : []),'-F',message);
      if ((await this.inspect()).status !== status || await this.git('write-tree') !== tree) throw Error(unexpected);
      guard();
      await this.git('update-ref','-m','commit: ' + subject,this.branch,head,this.head);
      await this.git('hook','run','--ignore-missing','post-commit');
      return head;
    } finally {
      await rm(dir,{recursive:true,force:true});
    }
  }
}

module.exports = {MilestoneGit};
