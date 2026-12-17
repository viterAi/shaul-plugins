---
name: cross-audit
description: Have Codex (ChatGPT) and Gemini review a plan, a document, a web page or code blind (they see the work, never Claude's opinion), then merge their findings, mark which ones more than one model found, check every finding against the real thing before reporting it, and drop the ones that don't hold up. Use when Shaul says "audit this with Codex and Gemini", "get the other models to review", "cross-model review", "blind review", "have ChatGPT check this plan/code/page".
---

# Audit

Blind review by other models, merged and checked by Claude. Read-only: nothing is fixed, changed, sent or deployed. Fixes are a separate step, only on Shaul's yes.

## The runner

`RUNNER = <this skill's base directory>/../../scripts/ask.mjs` (run with `node`). It calls each tool's own app (Codex CLI, Antigravity CLI for Gemini) on Shaul's subscriptions, never API keys. The panel and models are settings (`node RUNNER config`, overrides in `~/.config/second-opinion/config.json`). The reviewers run read-only: Codex in its read-only sandbox, Gemini (Antigravity) in plan (read-only) mode. Run RUNNER outside the Bash sandbox (`dangerouslyDisableSandbox: true`) with a long timeout (up to 600000 ms).

## Steps

1. **Pin the work and the bar.** What is being audited (files, folder, document, URL, plan text), what it is for, and what counts as a problem (correctness, security, money, clarity for the reader, fit with the brief…). Make the run folder: `node RUNNER new-run audit <slug>` prints `RUN`.

2. **Write the blind brief** to `RUN/brief.md`. It contains the work and the bar, and nothing of Claude's opinion: no suspected issues, no hints. For code or files, give absolute paths and pass `--cwd <project folder>` so the reviewers can open them; for a short plan or page text, paste it in; for a URL, give the URL and say to fetch it. End with:
   > List every real problem you find. For each: `ID` (your prefix then a number: Codex = CX, Gemini = GM), `Severity` (high / medium / low), `Where` (file and line, section, or quote), `Problem` (one or two lines), `Evidence` (what in the work shows it), `Fix` (one line). Only problems you can point to in the work; no style nitpicks unless they change meaning. If you find nothing serious, say so. Do not change any file.

3. **Claude's own pass first.** Before reading the panel's findings, write Claude's own findings to `RUN/claude.md` in the same format (prefix CL). This keeps Claude's view independent too.

4. **Run the panel:** `node RUNNER panel --prompt-file RUN/brief.md --out-dir RUN [--cwd <folder>]`. If a model fails, continue with the rest and say so once with the fix from its error.

5. **Merge.** Group findings that describe the same problem (same place, same cause), even when worded differently. For each merged finding record who found it (CL, CX, GM) and the highest severity given.

6. **Check every finding before it is reported.** Open the real file, line, page or section and confirm the problem is there and is what they say. Run a quick test or command when that settles it. Mark each: **Confirmed** (seen it, with what you saw), **Not confirmed** (could not prove or disprove: say what would), or **Rejected** (wrong, with why). Rejected findings never appear as problems; list them briefly at the end so Shaul can see the models' misses.

7. Write `RUN/report.md` in the format below and show it.

## What to show

```
**Audit · <what was audited>** · reviewers: <models from status.json>

| # | Problem | Where | Severity | Found by | Checked |
|---|---|---|---|---|---|
| 1 | … | … | High | Codex + Gemini + Claude | Confirmed: … |

(Confirmed first, highest severity first. "Found by" with two or more models is marked ★ — those are the strongest signals.)

**Rejected** — one line each: what was claimed, why it is wrong.

**For Shaul (plain English)**
- What each model found: one line each (how many, the biggest one).
- Where they disagreed: one line.
- What to do next: one concrete step (usually "fix #1 and #2 — say yes and I'll do it").
```

## Rules

- The reviewers never see Claude's opinion, and Claude writes its own findings before reading theirs.
- No finding reaches Shaul unchecked. Say "Not confirmed" rather than guess.
- Fixing is a separate job that waits for Shaul's yes.
- Do not paste secrets, keys or client personal data into the brief; point to files and let the reviewers read them read-only, or leave sensitive parts out and say so.
