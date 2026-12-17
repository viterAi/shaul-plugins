---
name: second-opinion
description: Ask one question of Claude, Codex (ChatGPT) and Gemini separately, so none sees the others, and show the three answers side by side with where they agree, where they differ, and Claude's pick. One round only. Use when Shaul says "second opinion", "ask Codex/ChatGPT/Gemini too", "what would the other models say", "get a few opinions", "sanity-check this with other AIs", or wants a quick cross-check on a decision, plan, fact or wording. For a multi-round idea session use the storming skill; for reviewing a plan, page or code use the cross-audit skill.
---

# Second opinion

One question, three independent answers, one comparison. Read-only: nothing is changed, sent or deployed.

## The runner

All calls go through one script: `RUNNER = <this skill's base directory>/../../scripts/ask.mjs` (run with `node`). It calls each tool's own app on the Mac (Codex CLI, Antigravity CLI for Gemini), so it runs on Shaul's subscriptions, never API keys. Which tools sit on the panel, and which model each uses, are settings (`node RUNNER config`; personal overrides in `~/.config/second-opinion/config.json`). Never write a model name into a prompt or a command yourself: use the settings.

These tools keep their sign-in in the home folder and talk to their own servers, so run RUNNER commands outside the Bash sandbox (`dangerouslyDisableSandbox: true`); the permission prompt is the check. Give each panel call a long timeout (up to 600000 ms); answers usually take 15 to 120 seconds.

## Steps

1. **Pin the question.** Restate it in one or two sentences, with the context another model needs to answer well (the facts, constraints, audience, what a good answer looks like). Do not include your own view. If the question leans on files, name their absolute paths: the other models can read files but cannot change them.
2. **Make a run folder:** `node RUNNER new-run opinion <short-slug>` prints its path, `RUN`. Write the question as sent to `RUN/question.md`.
3. **Write Claude's answer first, before anyone else's exists,** to `RUN/claude.md`. This keeps the three answers independent.
4. **Ask the panel:** `node RUNNER panel --prompt-file RUN/question.md --out-dir RUN` (add `--cwd <project folder>` if the question is about files there). Each answer lands in `RUN/<tool>.md`; `RUN/status.json` says who answered.
5. **If a tool failed,** carry on with those that answered and say so in one line with the fix from its error (for example `agy login` for Gemini). Never invent or guess a missing answer.
6. **Compare.** Read all answers and write `RUN/summary.md` in the format below, then show it.

## What to show

```
**Second opinion · <the question in a few words>**

| | Claude | Codex | Gemini |
|---|---|---|---|
| Short answer | … | … | … |
| Main reason | … | … | … |
| Watch out for | … | … | … |

**Where they agree:** …
**Where they differ:** … (who said what, and why it matters)
**Claude's pick:** … and the one-line reason. If another model made the better case, pick theirs and say so.

**For Shaul (plain English)**
- What each said: one line each.
- Where they disagreed: one line, or "they agreed".
- What to do next: one concrete step.
```

Keep table cells short (a phrase, not a paragraph). Name each answer by the tool and the model from `status.json`. Point to `RUN/` for the full answers.

## Rules

- One round only. If the answers raise a real debate, offer the storming skill rather than starting a second round.
- Never quote another model's answer as fact without checking anything that can be checked (a number, a file, a name).
- Nothing leaves the Mac beyond the question itself going to the models. Do not include client personal data, secrets or keys in the question.
