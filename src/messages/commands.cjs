const vscode = require('vscode');

function registerCommands(context, {benchmarkPlan,connection, getChecker, assessment, session, resolver, log, signInCodex, signOut, clearHistory}) {
  context.subscriptions.push(
    vscode.commands.registerCommand('conatus.planBenchmark', async () => {
      const files = await vscode.window.showOpenDialog({title:'Choose a completed Conatus plan',
        canSelectMany:false,filters:{Markdown:['md']}});
      if (!files?.length || files[0].scheme !== 'file') return;
      try {
        const {brief,report} = benchmarkPlan(files[0].fsPath);
        for (const [language,content] of [['plaintext',brief],['json',JSON.stringify(report,null,2)]]) {
          const document = await vscode.workspace.openTextDocument({language,content});
          await vscode.window.showTextDocument(document,{preview:false});
        }
      } catch (error) {
        void vscode.window.showWarningMessage(error instanceof Error ? error.message : 'Plan benchmark unavailable.');
      }
    }),
    vscode.commands.registerCommand('conatus.benchmark', async () => {
      const checker = getChecker() ?? (assessment.assessmentEnabled ? assessment : undefined);
      const name = getChecker()?.provider ?? 'ChatGPT';
      const selected = checker?.model;
      const targets = [connection.chatModel, session.model].filter(m => m?.efforts.length);
      if (!targets.length) return vscode.window.showInformationMessage('Connect a target model with supported effort levels first.');
      const target = await vscode.window.showQuickPick(targets.map(model => ({label:model.name, model})),
        {title:'Choose a target model for the effort comparison'});
      if (!target) return;
      const detail = checker ? 'Runs 90 synthetic assessments with ' + name +
        ' and compares them with local rules and fixed effort levels. ChatGPT checks use your plan.' :
        'Compares local rules with model default and fixed effort levels. Enable a checker to include it.';
      if (await vscode.window.showInformationMessage('Benchmark Effort Check?', {modal:true,
        detail:detail + ' No workspace text is used and no tasks execute.'},'Run benchmark') !== 'Run benchmark') return;
      const {compare} = require('../assessment/benchmark.cjs');
      const {assessDraft} = await import('../../media/assessment/assessment.mjs');
      const providers = {rules:input => assessDraft({...input,model:target.model})};
      const controller = new AbortController();
      if (checker) providers[name] = async (input,signal) => {
        if (checker.model !== selected || (checker !== assessment && getChecker() !== checker)) controller.abort();
        signal.throwIfAborted();
        return (await checker.assess(input,AbortSignal.any([signal,AbortSignal.timeout(45000)])))?.advice;
      };
      await vscode.window.withProgress({location:vscode.ProgressLocation.Notification,
        title:'Benchmarking Effort Check', cancellable:true}, async (_,token) => {
        const listener = token.onCancellationRequested(() => controller.abort());
        try {
          const rows = await compare(target.model,providers,controller.signal);
          const report = await vscode.workspace.openTextDocument({language:'json',
            content:JSON.stringify({checker:typeof selected === 'string' ? selected : selected?.id ?? 'rules',rows},null,2)});
          await vscode.window.showTextDocument(report);
        } catch {
          if (!controller.signal.aborted) void vscode.window.showWarningMessage('Benchmark unavailable.');
        } finally { listener.dispose(); }
      });
    }),
    vscode.commands.registerCommand('conatus.codexSignIn', signInCodex),
    vscode.commands.registerCommand('conatus.codexDiagnostics', async () => {
      await session.connect();
      log.info(JSON.stringify({runtime:resolver.selected, failures:resolver.failures, error:session.error, tools:session.tools}, null, 2));
      log.show();
    }),
    vscode.commands.registerCommand('conatus.signOut', signOut),
    vscode.commands.registerCommand('conatus.clearHistory', clearHistory),
    vscode.commands.registerCommand('conatus.privacy', () =>
      vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.joinPath(context.extensionUri, 'PRIVACY.md'))),
  );
}

module.exports = {registerCommands};
