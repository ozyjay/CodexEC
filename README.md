# <img src="media/icon.png" width="56" height="56" align="absmiddle" alt=""> Conatus

Conatus is an independent VS Code extension that lets you talk through a problem with ChatGPT or Ollama and run coding tasks with Codex. You choose which parts of the conversation to share between them.

## How much thinking does a task need?

Fixing a typo in a queue worker might take one edit. Finding out why the worker sometimes runs the same job twice after a restart could mean tracing retries, checking logs and writing a test that reproduces the failure.

The model’s **thinking effort** setting controls how much reasoning it can use for a task. If you’re unsure which level to choose, **Effort Check** can read your draft, explain the work involved and suggest a level your model supports. It uses local rules by default.

You decide whether to apply the suggestion. You can always send with your current setting, even while a check is running.

## Choose how to work

Meet **Cona**, the assistant in the Conatus sidebar. Open **Settings → Appearance** using the gear icon to switch from Compact to Comfortable spacing or choose a font and font size. Under **Colour palette**, choose Forest, Ocean, Plum, Lagoon, Indigo, Rose, Ember, Amber or Slate. Set **Colour intensity** to **Rich** (default) for coloured surfaces or **Subtle** for neutral backgrounds with softer accents. Each palette follows VS Code’s light or dark mode. High-contrast themes keep their VS Code colours. The Settings header shows the extension version and build number (UTC build time in `YYYYMMDDhhmmss` format).

- **Guide** opens by default. Ask Cona questions, research the web, inspect authorised workspace files or plan a change with ChatGPT or Ollama.
- **Work** sends tasks directly to Codex in the displayed workspace and thread. Codex controls command and file permissions.
- **Usage** shows local activity while Guide and Work keep running. Press Escape or select Usage again to return to your draft.

Guide and Work can run at the same time. Each busy tab shows **Active**. Choose **Split view** to follow both conversations side by side, or stacked in a narrow sidebar. Select a tab or **Switch here** to move the shared composer. Your draft stays editable and the label above it shows where it will go. Each conversation follows new replies independently. Scroll up to read earlier messages, then select **Resume auto-scroll** or scroll to the bottom to follow again.

## Get started

**Moving from ThinkDial or CodexEC?** VS Code treats Conatus as a separate extension. Your local conversations and preferences stay with the original extension. Sign in again in Conatus and set `conatus.codexPath` if you use a custom CLI path.

1. Install **Conatus** (`crunchycodes.conatus`) in desktop VS Code. For a downloaded VSIX, [choose a build](#preview-and-diagnostic-builds) and run **Extensions: Install from VSIX…**.
2. Select the **Conatus** icon (a three-part wing) in the Activity Bar. For **Work**, open one trusted local folder and choose **Sign in to Codex** if prompted. Conatus reuses an existing Codex sign-in. For **Guide**, choose **Continue with ChatGPT** and review the [privacy notice](PRIVACY.md).
3. Type “Find out why queue jobs sometimes run twice after a worker restarts.” Open the suggestion beside your draft to see Cona’s reasoning. For example, if you see **Suggest High**, choose **Use High** to apply it or press Escape to keep your current setting.
4. To see the effort selector at all times, open **Settings**, expand **Effort Check** and choose **Manual** under **Effort selection**.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/effort-check-light.png">
  <img src="docs/effort-check.png" width="360" alt="In Guide mode, Cona suggests High effort because the queue failure may depend on timing or state across several steps.">
</picture>

## Reviewing Codex tasks in Guide

The Guide timeline keeps each reviewed task with its proposal. Dismiss a proposal without losing your draft, or restore it later. Before launch, clear **Include the result summary in Guide** to keep the result Codex only. **Review Work results** opens the specific completed exchange for review. **Link next correction** marks your next Guide request as a correction to the task. Effort Check can suggest a higher supported level for that correction. Remove the link above the draft to discard the hint.

## Usage

Open **Usage** beside Guide and Work. **Overall tokens** sums all available provider totals across retained records, independent of the selected period. With history off, it covers this session. **Overview** shows reported tokens, trends, thinking effort and Effort Check activity. Choose **This session**, **Today**, **Last 7 days** or **Last 30 days**. Calendar periods use local completion dates and include any retained sessions. Missing provider counts appear as unavailable and partial totals are labelled.

Use **Requests** to inspect individual records. Under **Work tasks**, mark whether a task met its acceptance criteria independently of completion. **Workflows** groups linked requests and checks in the selected period, counting overlapping time once.

In **Usage → Workflows**, expand a plan to see tokens by milestone and the change in weekly Codex usage between Work and Guide review. These percentage points cover the whole account, including other devices. Only visible records contribute. Missing readings, a weekly reset or an unsupported provider can prevent comparison. Enable history before starting to keep measurements across reloads.

Measurements last for the extension host session by default. **Usage settings** lets you opt in to keeping up to 2,000 records locally for 30 days or clear the records.

**Settings → Usage and quality → Live usage** controls the speed display above the composer and in Usage. Choose **Off** (default), **Text** or **Graph**. Each active Guide or Work reply shows an estimated token count for the visible reply, its output speed over the previous second and a rolling 10-second average. Graph plots 30 seconds of activity with a dashed average line. Pauses between bursts of text count towards the average.

Live speed uses roughly four characters per token. Accuracy varies with the model, language and code. Input, hidden reasoning and command output are excluded. These estimates stay in the sidebar and are separate from provider usage reports.

### Compare a plan with a standalone Codex goal

1. Use a clean Git checkout and a fresh Work thread. Keep the plan requirements stable. Enable local usage history if the run spans sessions. After Guide verifies the plan, run **Conatus: Export Plan Benchmark** from the Command Palette and select its completed Markdown file.
2. Save the JSON tab as `plan.json` outside the repository. The separate plain text tab contains the goal, acceptance criteria and decisions. Review this text before sharing it. In a fresh standalone Codex thread on a clean checkout of the same starting commit, set that exact text as the goal. Use the same Work model, tools and environment. Wait for completion.
3. On the standalone machine, use Node.js and [the portable benchmark script](scripts/goal-benchmark.cjs). Copy just the script if needed. Run `node goal-benchmark.cjs goal /path/to/rollout.jsonl > goal.json` from its directory. Choose the dedicated thread under `~/.codex/sessions`. Transfer only `goal.json` back.
4. From the Conatus source repository, run `npm run benchmark:goal -- compare /path/to/plan.json /path/to/goal.json`. If the Git revision or a Work count is missing after reload, append the path of the dedicated Conatus Work rollout. The tool checks the turn times, models and existing counts before filling gaps.

For response-level accounting, supply the Work rollout even when the totals look complete. Run `node scripts/goal-benchmark.cjs work plan.json work-rollout.jsonl > corrected.json` to reconcile a plan separately. If you continued in a fresh Work conversation, supply each dedicated Work rollout in chronological order after the plan filename. The same order applies to the optional Work logs after the two JSON files in `compare`. The script counts each response ID once, checks compaction discrepancies against recorded responses and separates mirrored Codex approval reviews. Old logs without response records use cumulative counters. The live Work display uses App Server counters and can omit compaction. Guide request details show individual provider responses when available.

Use `node scripts/goal-benchmark.cjs audit codex-goal-metrics.json` to check an exported response ledger with primary and guardian totals independently of a matched benchmark. It excludes the post-goal reply. Only approval usage present in the supplied data can be counted.

The comparison checks the objective digest, starting revision and Work model. It rejects missing measurements or a mixed standalone thread. Negative differences mean Conatus used less. Compare uncached input, cached input, output, active time and elapsed time separately. Active time counts overlapping requests once. Elapsed time includes pauses. The plan side includes Work, automatic Guide reviews and linked ChatGPT checks. Local checks are counted separately. Initial planning, unrelated sessions and account balances are excluded. Run the same acceptance tests on both results before drawing conclusions about efficiency.

## Preview and diagnostic builds

Use the **preview** for everyday testing. Choose a **diagnostic build** when investigating a specific issue.

| Build | VSIX filename | When to use it |
| --- | --- | --- |
| Portable preview | `conatus-<version>.vsix` | Install on desktop VS Code for Windows, Linux or macOS. |
| Apple silicon preview | `conatus-darwin-arm64-<version>.vsix` | Use the bundled Apple Foundation Models helper on compatible Macs. |
| Apple silicon diagnostics | `conatus-diagnostics.vsix` | Reproduce an issue with extra logging for Guide access and research tools. |

All packages use the same extension ID and appear as pre-releases in VS Code. Installing one can replace another with the same version. Keep the preview VSIX so you can switch back.

After switching builds, run **Developer: Reload Window** from the Command Palette and reopen Conatus. To verify that Guide diagnostics are active, open **View → Output**, select **Conatus** and change **Guide**. Look for a new **Chat access selected** entry before reproducing the issue. To return to the preview, reinstall its VSIX and reload the window again.

## Preview compatibility

The portable preview targets desktop VS Code 1.90 or later on Windows, Linux and macOS. We tested the sidebar and model discovery on Apple silicon in VS Code 1.90.0 and 1.150.0 with Codex CLI 0.137.0. The Windows, Linux and Intel Mac desktop flows still need live validation. Work mode requires one local folder. Remote windows, multi-root workspaces and Restricted Mode cannot start the agent. Guide is available independently of workspace trust.

Conatus handles command and file approvals, turn-scoped permissions, tool questions and MCP forms or HTTPS requests tied to the active turn. Press Escape to cancel a prompt. Review the entire request before approving. Model availability depends on your CLI, provider and account.

## Models and privacy

### Apple Foundation Models

Install the Apple silicon preview on a Mac with macOS 26 or later, enable Apple Intelligence and let the system model finish downloading. In **Settings**, open **Effort Check** and select **Use Apple Foundation Models**. Type a draft and choose **Check draft**. Checks run on this Mac using the bundled helper. Apple Intelligence availability depends on your device, region and language.

Checks start on demand. **Automatically** checks drafts after a pause and saves that timing separately. Choose **Use local rules** to switch back or choose another provider. Long drafts and attachments can exceed the system model’s context window. You can shorten the input or send with the current effort.

### Ollama

Start Ollama on this computer. In **Settings → Guide and Work provider**, choose **Use Ollama** and select an installed model. Conatus remembers this choice per workspace. Switching providers starts fresh conversations. Switch back to reopen earlier history.

- **Guide** streams replies from Ollama. With a fixed model, web search stays off. Allow reads in a trusted folder to let a tool-capable model search files and read excerpts.
- **Work** uses the same model through the Codex CLI. Use a model with tool support and an Ollama server supporting the Responses API. Open one trusted local folder. The usual Codex approval and sandbox settings apply. Commands and connected tools may use the network.
- Local inference needs no ChatGPT sign-in. Conatus stops on local errors without retrying through OpenAI. Effort Check uses local rules unless you select a local checker. Brief generation has a separate local model picker.

#### Automatic Qwen4 profiles and local web search

Install the four named Ollama models below, then choose **Automatic · Qwen4 profiles** in **Settings → Guide and Work provider → Use Ollama**. The option appears when all four profiles are installed.

| Role | Ollama tag |
| --- | --- |
| General Guide conversation | `qwen4-guide:32k` |
| Public web research in Guide | `qwen4-research:64k` |
| Work, plus explicit coding or debugging questions in Guide | `qwen4-code:64k` |
| Guide task reviews and explicit code review requests | `qwen4-review:64k` |

Guide routes from the current request or the task's review state. Task and explicit code reviews take precedence and can use approved workspace reads. Send any public lookup as a separate request starting with “Search the web”, such as “Search the web for the latest Ollama release”. Coding and debugging questions without an explicit public lookup use Code. Ambiguous requests use the conversation profile. Effort Check is selected independently. On supported Macs, choose **Use Apple Foundation Models**. OpenCode runs separately with its own profile.

To enable search, start SearXNG on this computer from the repository root:

```sh
SEARXNG_SECRET="$(openssl rand -hex 32)" docker compose -f integrations/searxng/compose.yaml up -d
```

With automatic profiles selected, tick **Web search** in Guide. It starts off. An explicit public request can make one lookup while permission is active. Reviews, attachment turns, continuations and requests that opt out of search skip the lookup. Ollama generates the query from the current draft alone. Conatus sends only that query to SearXNG at `127.0.0.1:8888`, which forwards search terms to upstream engines. Keep secrets and private details out of the public request itself. They can still reach an upstream engine if the model includes them in its query.

Guide shows validated, deduplicated links under **Research**. If the lookup returns no usable links, try different public terms. If search is unavailable, restore SearXNG or turn off **Web search** and resend for a reply using local evidence. If the selected tag, tool capability or thinking effort is unavailable, Conatus shows the affected profile so you can adjust the selection or restore the model before retrying.

#### Optional Ollama draft checks

1. Start [Ollama](https://ollama.com/) on this computer and install a local chat model that supports structured output. For a small starting point, run `ollama pull qwen3:4b` in a terminal.
2. In **Settings**, expand **Effort Check**, select **Choose Ollama model…** and pick an installed model. If ChatGPT checks are active, choose **Use local rules** first.
3. Write a draft and select **Check draft**. Ollama starts **On demand**. Choose **Automatically** to check after typing pauses. Conatus remembers this timing separately. Use **Choose Ollama model…** to switch models or **Use local rules** to stop model checks.

The local model assesses drafts in both modes. The checker is independent of the model selected for Guide and Work. A first check may take longer while the model loads. If a check fails, you can retry, switch models or send with your selected effort.

### Rules and ChatGPT

Local Effort Check uses rules on your device. It recognises tasks such as finding code, adding tests, investigating failures, planning migrations, rewriting text and weighing alternatives. For multi-step requests, it suggests the effort needed for the most demanding recognised step. It can ask for a missing goal or leave a draft unrated when the model lacks the suggested effort.

Use the **…** menu on the Conatus view or search the Command Palette for **Conatus** to open the privacy notice, sign out of ChatGPT or clear this workspace’s local conversations. The CLI manages its own sign-in and threads.

Conatus automatically selects stable releases only. It checks standalone installations first, then the CLI from the official Codex extension. It starts its own App Server process with that executable. An explicit `conatus.codexPath` overrides discovery and allows prereleases. Apple silicon Macs can also use the verified local runtime cache.

If no compatible CLI is available on an Apple silicon Mac, choose **Download Codex** to install a verified copy of Codex 0.137.0 from npm (about 83 MiB). The cache is shared across workspaces and extension updates for the same runtime version. Cancel to keep using Guide independently. Choose **Retry connection** to try again.

 **Conatus: Show Codex Diagnostics** lists the selected runtime, startup failures and discovered MCP tools. Set **Conatus: Codex Path** to choose an executable explicitly. Different CLI versions can list different models. Before sending with a fallback, Conatus checks the catalogue again. If the account rejects a model, Conatus removes it for this connection. Review the new selection and retry explicitly. Conatus reads the task model and available effort levels from the App Server and uses the workspace's Codex permissions and approval settings.

In Work mode, open **Settings** and use **Codex task model** to switch models between tasks. **Automatic** follows your Codex CLI configuration. Conatus remembers an explicit choice across workspaces independently of the Guide and Effort Check models. Switching keeps your draft and conversation, updates the available thinking efforts and clears earlier advice.

For cloud **Guide**, connect your ChatGPT account to send messages and receive streamed replies. Conatus reuses the ChatGPT connection already saved for Effort Check. Follow-ups include completed Guide exchanges and the context attached to them.

### Choose Guide access

Open **Settings** to change Guide access, the Guide reply model or response length. Choose **Concise**, **Balanced** (default) or **Detailed**. Conatus remembers your preference. You can still ask for a different length in a message. Thinking effort stays independent.

With ChatGPT, web search starts on. In a trusted local folder, choose **Allow reads** or **Keep off**. Conatus remembers these choices per workspace across conversations. Change either permission in Settings. In Guide, ask “What time is it on this computer?” to use the local clock. The lookup is available even with both permissions off and sends the reading and time zone to ChatGPT for the reply.

With web search enabled, Guide can make one separate web lookup per reply using a model-generated query. Search depends on the account and model. Files require one trusted local folder. Guide can list directories, search text and share excerpts with ChatGPT. Expand **Research** under a reply to see sources. **Continue** resumes prose without calling tools.

To troubleshoot research, open **View → Output** and select **Conatus**. Check **Chat access reset** for restored permissions. **Chat reply started** shows the effective permissions and available tools. Match the `attempt` number to **Chat research tool** and **Chat reply finished**. An empty `tools` list means the request had no tools. A completed reply with `workspace` available and `toolCalls: 0` means the model answered without using tools.

Choose **Review task →** under a Guide reply. Connect to Codex if prompted. The review opens with editable instructions, the linked Work thread if available (otherwise a new one), the workspace, model and effort. Expand **Customise what to share** to include other exchanges or a brief. The default context includes the originating request. The proposal appears once in the instructions. Confirm any link replacement and choose **Run in Codex**.

Keep chatting while Work runs. **Stop task** interrupts Codex independently. **Open in Work** opens the thread. If saving a result is interrupted, Conatus tries to finish saving it from a local checkpoint when you reopen the workspace. For an unknown outcome, use **Refresh result** and inspect the thread. You can refresh a saved result while a later reply is streaming in the same thread. Recovery never reruns Work or starts a Guide review.

**Review Work results** on a Guide card or **Finish and return to Guide** in Work lets you select additional exchanges. **Attach and continue** leaves the draft editable until you send it.

### Project guidance

With **Settings → Guide → Workspace files** enabled, Guide can discover AGENTS.md, README, changelog, Markdown docs and plans, then read relevant excerpts. To include `.agents/skills/*/SKILL.md`, enable **Repository skills** separately. This setting is off by default. Guide treats retrieved material as reference information. Choose only files you can share with your Guide provider.

Work uses Codex’s project guidance and checks whether the change affects user or developer documentation. In a delegated task, review any proposed AGENTS.md or skill edits in **Instructions** and tick the separate approval for that run. Otherwise Work is instructed to recommend those changes separately. This instruction does not change Codex filesystem permissions.

### Automate reviews and milestone plans

In task review, keep summary sharing on, tick **Automate** and set a goal with a clear finish, such as “Extract history selection and verify that reopening a conversation preserves the provider”. Confirm the Guide effort and research permissions before starting Work.

**Guide review depth** depends on the evidence. A single routine documentation or test update with successful observed checks can receive a focused review. Risky changes, corrections, incomplete evidence, recovery and final sign-off receive full review. Inspect the route under **Usage → Requests**.

For optional local verification, enable workspace files and select Apple Foundation Models or a local Ollama checker under Effort Check. In task review, tick **Verify routine docs locally**. The checker must cite an exact passage in the changed document. Uncertain, invalid or unavailable results go to Guide with its usual permissions. Only the approved checklist supplies the next step. This choice expires when automation stops.

For milestone reviews, Guide uses the goal, task instructions, shared evidence, decisions, recent plan activity and current and next steps. It can read targeted excerpts under your existing permissions. Resume includes the full checklist. Put lasting constraints in **Decisions and dependencies** because these reviews omit the earlier conversation.

After each approved task, Guide reviews the result with the tools already enabled, then proposes a next task or correction, asks a question or reports completion. **Review each task** is the default. You can pause, edit the goal, resume or end the workflow from either mode. Pause leaves an approved Work task running. After a restart, Conatus reloads saved project checklists and keeps unfinished workflows paused. Resume only after checking the settings. If the review failed, use **Retry review**.

To continue a long saved plan in a fresh Work thread, open **Review task** on the latest Guide proposal and select **Destination → New conversation · keep plan**. Confirm the link change and check **Preview outgoing context**. Conatus includes the goal, decisions, progress, latest evidence and any outstanding finding alongside the selected Guide context. The original Work thread remains in history. Review settings apply only after you approve the run. If there are later direct Work results, use **Resume** to review them first.

Keeping the current thread is the default. A fresh thread limits how much history Work receives but may require extra workspace reads. Provider cache reuse varies.

Watch the automation status in either mode. Refreshing the status only reads progress. It cannot start a review, change automation permissions or advance the plan. When Guide is reviewing Work’s results, you can read both conversations without sending a prompt. Starting another Work task during that review interrupts it and pauses automation. The Work composer warns you before sending. To continue after an interruption, choose **Resume** and confirm the review settings.

For workflows without a project file, **Latest Work** in Guide shows the most recent automated task’s status and shared summary. For project plans, **Open plan** shows the accumulated evidence.

#### Track a multi-step plan

Ask Guide for a Markdown checklist. Choose **Review task → Automate → Milestones**. A reply with two or more unchecked Markdown items pre-fills the list. You can also type outcomes or paste a checklist. Number each plan from `M1 - ` and keep the number when you tick a milestone. Use one verifiable outcome per line.

- [ ] M1 - Extract history selection and pass the unit tests.
- [ ] M2 - Verify that switching providers preserves each conversation.
- [ ] M3 - Update the documented history behaviour and run the full suite.

Edit the first task’s instructions before running. Add any decisions and dependencies. Leave milestones empty for a goal-only workflow. Plans support up to 30 outcomes of 300 characters each.

To let Cona finish the checklist, choose **Work approvals → Run until complete** in task review. Check the remaining milestones, then choose **Run in Codex**. Each time Guide verifies a milestone, Work starts the next one in the same thread with the same model. Effort stays fixed by default. **Adapt later Work effort** lets local rules select Low, Medium or High from the approved checklist for subsequent runs. The original effort is the fallback when the title is unclear or the model lacks the chosen level. Each run shares its summary and can consume usage. Codex permissions still apply. Approval for agent instruction or skill edits applies only to the first task.

Choosing **Run until complete** automatically ticks **Commit each verified milestone locally, including the plan**. Clear it before starting if you want automatic progress without Git commits. With commits enabled, Conatus waits for a successful commit before starting the next milestone. With **Review each task**, select the checkbox for each task you want committed.

Guide saves its findings before Conatus attempts the commit. If the final commit fails, the checklist can still show **All milestones complete**. Check the automation message, Git status and history to confirm whether the final changes and plan were committed.

Open the repository root on a local branch with an existing commit. Save your files and commit or stash existing changes first. Use Git with `git hook run` support. Conatus uses your Git identity, signing settings and commit hooks and never pushes.

**Each commit covers only the current task’s verified Work patches and the updated plan.** Conatus checks the first patch to each file against the commit at the start of the milestone. Each later patch must follow from the preceding verified contents. An unrelated edit in the same file, even outside the lines Work changed, stops the automatic commit.

New plans must be non-executable. Tracked plans must keep their original Git executable bit, including when archived. A mismatch stops the commit and leaves the changed permissions in place for inspection.

Missing or unsupported patch evidence, an unexpected tracked edit, a new non-ignored file outside the patches, a shell-only change or an edit during Guide review stops the commit. Git filters that change the recorded contents and hooks that change the proposed tree also stop it. Check the saved plan, Git history, working tree and index before continuing. Conatus leaves your edits in place and some files may already be staged. Pause or restart clears commit permission. A Git command already in progress may finish.

Work summaries distinguish checks Conatus observed from results Codex reported. A successful standalone rerun clears an earlier failure of the same check. A different check, an incomplete retry or a reported pass cannot clear an observed failure. Unknown results still need Guide review.

Corrections and unverified milestones need your review. A blocker, recognised unresolved verification failure or changed plan stops automatic progress. Pause and restart clear permission to start further tasks. Select **Run until complete** again in task review to opt back in.

When you ask Guide for a multi-step plan, the selected ChatGPT or local Ollama model suggests a title and goal alongside the checklist. In **Review task**, select **Automate** to review or edit **Goal** and **Milestones → Plan title** before approving the first task. If Guide omits either suggestion, you can fill it in yourself.

A title of “Workflow refactoring” creates `workflow-refactoring.md`. A blank title uses the goal for the filename. Conatus adds `-2`, `-3` and so on when a name is already in use by an active or completed plan.

When you approve the first task, Conatus creates a Markdown file in `docs/plans/`. It records shared Work results, recognised checks and exit codes, reported test results, Guide findings and proposed corrections. The sidebar shows progress and the next milestone. **Open plan** opens the file in VS Code. A finished Work run leaves the milestone open until Guide verifies it.

If you renamed a plan and the paused workflow cannot find it, choose **Open plan** and select the renamed file. Check the goal and next milestone before choosing **Reconnect plan**. This keeps the linked conversations and leaves automation paused. Choose **Resume** when ready.

To continue in a fresh conversation or after clearing history, choose **Plans**, select the file and choose **Continue in Guide**. Review the proposed milestone, keep **Automate** selected and choose **Run in Codex**. **Plans** lists only plans with unchecked milestones. When Guide verifies the last milestone, Conatus moves the file to `docs/plans/completed/`. Opening **Plans** also moves previously completed plans and plans you finished by hand. If the move fails or a file with the same name already exists, the completed plan stays in place and remains hidden from the list. Conatus never runs a task just because you opened a file.

If a review was interrupted or you continued directly in Work, choose **Resume** on the paused plan. Leave the milestone list intact. Guide checks the remaining milestones in order using shared results and permitted workspace reads. You can preview and optionally share summaries of up to five recent direct turns in the linked Work conversation. Guide records evidence and documentation findings for each consecutive milestone it verifies. It stops at the first outstanding step and proposes a task, asks for clarification or reports that the plan is complete. Choose the approval mode again when reviewing the next task.

Conatus adds a hidden task marker to each new Work entry under **Activity**. Keep these markers when editing the plan so **Resume** can recognise results already saved before an interruption. Older entries without markers may still repeat. Use **Open in Work** to check the actual turns before retrying a task.

While awaiting approval, **Use next step** fills an empty draft. For a short request such as “Continue with the next step”, the composer displays the current milestone it will use for Effort Check and Send. To keep the automatic review cycle going, approve the proposed task through **Review task**. Direct Work sends remain independent.

To edit a project plan, save changes to the goal, checklist or decisions in Markdown, then reopen it from **Plans**. Keep the section headings, put checked items first and leave **Next action** to Conatus. Add your own findings under **Activity**. If a file changes during a run, Conatus pauses before overwriting it. A checked item without review evidence appears as manually completed.

**End** and **Clear Workspace Conversation History** leave Markdown plans on disk. Review these files before sharing or committing them. Earlier workspace-only plans move into `docs/plans/` when you resume or approve their next automated task. Goal-only workflows stay local.

**Let Effort Check choose Guide review effort** is a separate opt-in. It uses your current checker for each automatic review, even if ordinary draft checks are on demand. The effort you confirm is the fallback. Clarification pauses the workflow. Neither selection changes your next draft. Guide reviews and remote checks can consume plan usage.

## Effort Check

To get model-based suggestions in either mode, open **Settings**, expand **Effort Check**, choose **Continue with ChatGPT** and authorise plan usage. With ChatGPT, Effort Check defaults to **On demand**. Select **Check draft** to assess your draft against the current mode, available effort levels and excerpts from up to four completed turns in the active conversation. You can choose **Automatically** to run after you pause typing. Choose **Use local rules** to stop remote assessments. Each new VS Code session starts with local rules and retains the ChatGPT connection for when you enable it again.

Applying a suggestion changes the effort for that draft. Choose **Manual** and select an effort directly to remember it across windows in the same VS Code profile. Guide has its own preference and Codex remembers one per task model. If a model cannot use the saved effort, it uses its default. The selector setting and check timing also follow your profile. Each new window starts with local checks.

Expand the activity summary under a Codex task to follow commands and affected files. Guide and Work conversations are saved locally in the workspace. Use **Conversation history** to reopen one in the active mode. **New conversation** starts a fresh conversation and leaves the previous one in history. A reopened Guide includes its completed turns in follow-ups, and a reopened Codex conversation resumes the saved Codex thread. Earlier Guide preview entries are displayed as saved locally.

## Continue a partial Guide reply

If the latest Guide reply stops partway through, choose **Continue** below it. ChatGPT receives the original message, its attached context, completed history and the partial reply. The new request uses the current Guide model and selected effort. Conatus appends the result to the same reply and keeps your next draft intact.

Active replies can run beyond two minutes. Guide stops waiting after two minutes without a stream update. You can also choose **Stop** and continue later, before sending another message.

## Continue a conversation in the other mode

Switch between **Guide** and **Work** immediately. To transfer completed exchanges, choose **Bring context from Guide** or **Bring context from Work** in the destination.

1. Review the destination and the number of exchanges to share. **Original messages** is the default, with up to eight recent new exchanges selected.
2. Open **Customise what to share** to review or change the selected exchanges, see the character and estimated token counts, or choose an **Editable brief** or **Structured brief**. Large selections show a warning in the main popup. Implementation, investigation and review templates can cite numbered exchanges. You can write a brief or generate one using **ChatGPT**, **Ollama (local)** or **Apple Foundation Models (local)** on supported Macs. Local providers generate briefs on your device and work without ChatGPT sign-in. Choose a model and thinking effort where available. The optional fidelity check sends the selection and edited brief to the chosen provider for comparison. Review the brief before continuing. You can edit past the 6,000-character target.
3. Choose **Attach and continue**. The context appears above your draft. You can inspect it, edit a brief or remove the attachment. ChatGPT Effort Check includes attached context and may run automatically if you enabled automatic checks.
4. Enter a request such as “Implement the agreed design” and select **Send**. The first successful reply links the conversations. Expand the context on a saved turn to see what was shared.

Use the **Linked to** menu to review incoming updates, share changes, open the linked conversation, inspect shared context or unlink. Viewing shared context cannot start a review or an Effort Check, change automation permissions or switch plans. Sharing updates always requires your action. Each conversation has one counterpart. Unlinking stops tracking updates and preserves previously sent messages and context.

Unsent context is temporary. A pending attachment stays with its destination when switching modes. Changing the conversation can invalidate it. If a turn fails or stops, choose **Review and retry with context** on that turn.

## Support

[Report an issue](https://github.com/ozyjay/Conatus/issues) with your OS, VS Code version, CLI version and steps to reproduce. Remove private content and credentials. See the [changelog](CHANGELOG.md) for release notes.

## Development

See the [source layout](docs/architecture.md#source-layout) and [workflow safeguards and coverage](docs/architecture.md#workflow-safeguards-and-coverage). Run `node --test test/dependencies.test.cjs` to check import boundaries and cycles separately from the full suite.

Use Node.js 24 and run `npm ci`, then `npm run check` to typecheck and run the tests. Press **F5** to open the Extension Development Host. Run `npm run package` to build and verify the portable preview and, on Apple silicon, the native preview. Use `npm run package -- --portable` to build only the portable preview without Xcode.

`npm run typecheck` checks handwritten JavaScript in `src`, `media`, `native`, `scripts` and `test` with strict null checking. The main project allows implicit `any` while the JavaScript is being annotated. [The strict project](tsconfig.strict.json) also rejects implicit `any` in the Codex client, composer, local assessment and other listed modules. After changing sidebar element IDs or tags, run `node scripts/sidebar-types.cjs` to refresh their types.

The [diagnostic build](#preview-and-diagnostic-builds) is a separately named snapshot of the working tree. Both packages include the logging present in the source when built. To package a diagnostic snapshot without overwriting the preview, run `npm run check`, then `npx vsce package --target darwin-arm64 --pre-release --out out/conatus-diagnostics.vsix`.

Run `node scripts/smoke.cjs /path/to/installed/openai.chatgpt-extension` to exercise a stable official extension CLI with an isolated local provider. Omit the argument to test standalone discovery.

For Apple Foundation Models support, build on Apple silicon with Xcode 27. Run `npm run vscode:prepublish` before F5 to compile the Swift helper. The Apple silicon preview build compiles it automatically.

For a new test release, update the changelog and run `npm run package:next`. It runs the tests, increments the patch version in both npm manifests and builds the preview packages without creating a Git commit or tag. If packaging fails after the bump, retry with `npm run package` to reuse that version.

See the [Effort Check UX](docs/effort-check.md) and [architecture notes](docs/architecture.md).

Conatus is available under the [Apache License 2.0](LICENSE).
