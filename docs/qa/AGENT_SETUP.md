# Agent infrastructure QA

Status: implemented, pending maintainer manual QA. This setup precedes M01 and does not alter M00 acceptance.

## Manual QA

1. In a fresh supported, trusted Codex project session, inspect available custom agents and verify their source is this project's TOML files. Expected: all six project agents are discovered. The current tool catalog lists all six, but does not expose their configuration source.
2. Ask architect and qa_engineer separately to review project documentation without edits, and verify which agent files the runtime loaded. Expected: distinct, evidence-based findings returned to the Tech Lead. Reviewer instructions are not an enforced read-only sandbox.
3. Inspect the project configuration and verify that the client recognizes a maximum of three spawned threads. Models inherit from the parent and specified reasoning efforts must be supported by the selected model. Current client compatibility and enforcement remain unverified.
4. Review role responsibilities, M01–M22 assignments, file ownership, acceptance and environment guidance in [workflow](../AGENT_WORKFLOW.md). Confirm M01 is still not started and no application features were added.

## Changes, setup and verification

Changed [repository instructions](../../AGENTS.md), [workflow](../AGENT_WORKFLOW.md), project `.codex/config.toml` and six `.codex/agents/*.toml` files, the status metadata in [PRD](../PRD.md) and [GDD](../GDD.md), and this record. No dependency, migration, environment variable or global configuration change is required.

- Git status before changes was clean; committed roadmap and this milestone's predecessor QA record identify M00 as accepted in commit `363d315`.
- Python 3.11 `tomllib` parsed all seven existing TOML files; a targeted check verified the cap, six unique names, required fields and chosen reasoning values. This validates syntax and expected fields, not runtime discovery or enforcement.
- `git check-ignore -v -n --no-index` returned `::` for each of the seven paths (exit 1: no matches); `git ls-files --others --exclude-standard` listed all seven. None is ignored; no ignore-rule change is needed.
- The [official subagent documentation](https://learn.chatgpt.com/docs/agent-configuration/subagents) documents project agent files, `name`, `description`, `developer_instructions`, `model_reasoning_effort` and `agents.max_concurrent_threads_per_session`. The values medium and high are documented reasoning options. This does not establish compatibility with an unidentified installed version.
- Earlier, two independently spawned role-prompted agents inspected the project documentation. In final verification, the current tool catalog listed the six named roles and `spawn_agent` accepted `agent_type=qa_engineer` and `agent_type=architect`; both agents returned read-only findings and reported receiving instructions matching their respective files. The tool does not expose the source path of those instructions, and an agent's `get_current_session` returned `unknown thread`. Thus named-role invocation passed, but actual discovery and loading of the project files is not directly verified. Runtime enforcement of the limit of three is also unverified.
- The host command `which -a codex` returned `codex not found`; the installed client's version and CLI configuration validation could not be checked. The current session's spawn interface does support named role selection, as exercised above.
- `git diff --check` passed for tracked changes. Untracked files require a separate whitespace check.
- Initial Ruby whitespace check failed because the host Ruby lacks `filter_map`; a subsequent Python check passed for all ten changed files.
- Final Python whitespace and local Markdown link check passed for all 12 changed files; `git diff --check` also passed for tracked changes. Git status listed the seven TOML files and the two new workflow/QA documents as untracked.
- No package manifest or application exists yet; pnpm lint, typecheck, test, build and E2E are not configured and were not run.

The earlier PRD/GDD acceptance-label inconsistency was corrected in status metadata only; proposed architecture details and open safety decisions remain provisional. The documented sandbox can block host Command Line Tools; approved narrowly scoped host execution was needed for Git and TOML parsing. No application or M01 work was performed.
