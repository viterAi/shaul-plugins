---
name: hand-off
description: Hand a coding job to Codex (ChatGPT) to do in a fresh copy of the repo on its own branch, wait for it, then have Claude review the result (diff, tests, the brief) before anything is merged. Nothing is merged, pushed or deployed without Shaul's yes. Use when Shaul says "hand this off to Codex", "give this to Codex", "let ChatGPT build it", "pass this work on", "have Codex do it and you check it".
---

# Hand off work

Codex does the job in a separate copy; Claude is the reviewer. Shaul decides whether it goes in.

## The runner

`RUNNER = <this skill's base directory>/../../scripts/ask.mjs` (run with `node`). It calls the tool's own app on Shaul's subscription, never an API key. Which tool gets the job (`handoff_provider`, default Codex), its model, and the starting point (`handoff.base`, default the latest from GitHub) are settings (`node RUNNER config`, overrides in `~/.config/second-opinion/config.json`). Run RUNNER outside the Bash sandbox (`dangerouslyDisableSandbox: true`) with the longest timeout (600000 ms); for a big job run it in the background and wait for it to finish.

## Steps

1. **Write the brief.** In the repo's own words: the goal, what done looks like (behaviour, tests that must pass), the files or area involved, what not to touch, and the project's own check command if it has one (for example `npm run typecheck && npm run lint && npm run build`). Save it to a run folder: `node RUNNER new-run handoff <slug>` prints `RUN`; write `RUN/brief.md`.

2. **Hand it off:** `node RUNNER handoff --repo <repo folder> --task-file RUN/brief.md --slug <slug>`. It:
   - makes a fresh copy of the repo (a git worktree) next to it, on a new branch `handoff/<tool>-<slug>-<time>`, starting from the latest on GitHub (or the current commit if there is no remote);
   - runs the tool there, allowed to change files only in that copy;
   - commits the result to that local branch (no push) and saves the tool's own report as `.handoff-report.md` in the copy;
   - prints the copy's folder, the branch and a summary of changed files.
   Tell Shaul in one line that it is running and roughly how long these usually take (minutes).

3. **Review, as if a stranger wrote it.** In the copy folder:
   - read the full diff (`git diff <base_commit>...HEAD`, base_commit from the hand-off output), not only the report;
   - check it against every line of the brief: done, partly done, not done;
   - run the project's checks and tests there; note pass or fail with the output;
   - look for the usual misses: changes outside the brief, deleted or weakened tests, secrets, hard-coded values that should be settings, broken edge cases.
   Optionally run the cross-audit skill on the diff for a second, blind check.

4. **Report** in the format below and stop. Do not merge, push, open a pull request or deploy. Those happen only on Shaul's yes, and then by the repo's normal rules (for Viter repos: the commit ends with `Agent: Codex`, and STATUS/evidence rules apply).

5. **If Shaul says no or "redo"**, either send a follow-up brief to the same copy (`node RUNNER ask <tool> --write --cwd <copy> --prompt-file …`, then review again) or remove the copy: `git worktree remove <copy>` and `git branch -D <branch>`, after telling him what will be thrown away.

## What to show

```
**Hand-off · <job in a few words>** · done by <tool + model> in <time>

**Verdict:** Ready to merge / Needs changes / Not usable — one line why.

| Brief item | Status | Note |
|---|---|---|
| … | Done / Partly / Missing | … |

**Checks:** <command> → pass/fail (key lines).
**Problems found:** numbered, most serious first, each with file and line.
**Where it is:** branch `<branch>` in `<copy folder>`. Nothing is merged or pushed.

**For Shaul (plain English)**
- What Codex did: one or two lines.
- What Claude found: one line.
- What to do next: one decision, e.g. "Merge it? (yes / fix first / drop)".
```

## Rules

- The main copy of the repo is never changed by the hand-off; all work happens in the separate copy.
- Nothing is merged, pushed, published or deployed without Shaul's explicit yes in this conversation.
- Never include secrets or keys in the brief.
