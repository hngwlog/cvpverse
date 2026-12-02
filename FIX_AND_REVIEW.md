# Fix and review prompts

## Fix a failed manual test

I am manually testing milestone [MXX]. Expected: [expected]. Actual: [actual]. Reproduction: [steps, browser/device, console/network errors, screenshot if available]. Read AGENTS.md and the milestone QA file. Reproduce first or explain why unavailable, identify the root cause, fix the smallest relevant scope, add a regression test, run applicable checks, and update the QA file. Preserve all unrelated work and prior features. Do not commit/push or begin another milestone. Report exact changes and remaining risks.

## Review before commit

Review the current uncommitted diff for milestone [MXX] against AGENTS.md, its acceptance criteria and the previous completed features. Do not modify files during this review. Look for correctness, regressions, permission bypass, client-trusted data, privacy issues, asset fidelity/provenance, accessibility, mobile behavior and missing tests. Run safe configured checks if available; distinguish verified from unverified. List findings by severity with file/line and reproduction. Recommend accept only if no blockers remain. Do not commit or push.

## Mark human acceptance

I have manually verified milestone [MXX] and accept it. Update its status in docs/ROADMAP.md and docs/qa/MXX.md only; record which manual tests I confirmed and any residual explicitly accepted limitations. Do not change implementation or commit.
