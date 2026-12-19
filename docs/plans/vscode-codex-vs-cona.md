# VS Code Codex extension versus Cona

## Goal

Compare the experience, acceptance results and usage of the official Codex extension's persistent Goal and Cona's milestone workflow, both started from their own VS Code sidebars.

## Milestones

- [ ] M1 - Prepare two fresh TestLean branches from one shared baseline and freeze the task, acceptance checks and verification evidence requirements.
- [ ] M2 - Verify both VS Code sidebars can launch locally with the matched model, effort, permissions and usage capture.
- [ ] M3 - Run the fixed goal from the official Codex extension in VS Code and export usage for its dedicated thread.
- [ ] M4 - Run Cona's ordered plan in VS Code and export Work, Guide and any recovery usage.
- [ ] M5 - Run the same independent checks in both branches and compare acceptance, usage, time and interventions.

## Decisions and dependencies

Start from the TestLean benchmark baseline `72843b7`. Use fresh worktrees and conversations for both arms. Before freezing the task, give both runners the same requirement to record the exact check command, exit code and case results after each milestone. Keep the independent acceptance file outside both worktrees. Confirm that Guide can see check evidence in a preflight with a separate fixture.

Run locally in single-folder VS Code windows. Record both extension versions, the effective Codex runtime, model, reasoning effort, service tier, account type, sandbox, approval policy and reviewer. Match these where possible and report differences. Disable automatic IDE context in the official extension if the setting is available, and start without unrelated files or selections. Set a fixed Guide model and effort in Cona. Keep adaptive effort and automatic milestone commits off. Record each approval and intervention and include recovery turns in measured usage.

Set the same fixed goal with **/goal** in the official Codex sidebar, and confirm the Goal is active there. Use its dedicated local thread for the comparison export. Run the other arm from **Plans → Continue in Guide** in the Cona sidebar. Record active and elapsed time separately, and report acceptance before interpreting differences in uncached input, cached input and output.

## Next action

M1 - Prepare two fresh TestLean branches from one shared baseline and freeze the task, acceptance checks and verification evidence requirements.

## Activity

The [CLI pilot](completed/standalone-codex-vs-cona-pilot.md) compared Cona with a Codex CLI App Server goal. Its results remain a separate observation. The new baseline arm uses the official VS Code extension's [Goal mode](https://learn.chatgpt.com/docs/long-running-work).
