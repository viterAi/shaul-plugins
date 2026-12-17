# second-opinion

Lets any Claude Code session pass work to ChatGPT's Codex and Google's Gemini and bring the answers back side by side. Asked for by Shaul on WhatsApp, 17 Dec 2026.

Runs through each tool's own app on the Mac (Codex CLI, and Google's Antigravity CLI `agy` for Gemini), so it uses the existing ChatGPT and Google subscriptions. No API keys.

## What it does

| Command | Skill | What happens |
|---|---|---|
| `/second-opinion:opinion <question>` | second-opinion | One question, answered separately by Claude, Codex and Gemini. Side-by-side table, where they agree and differ, Claude's pick. One round. |
| `/second-opinion:storm <question>` | storming | Multi-round idea session. Round 1 alone, then each round every model questions, builds on and adds to the others' ideas. Claude chairs and stops when nothing new comes. Best ideas with who started each, open questions, full transcript saved. |
| `/second-opinion:audit <work>` | cross-audit | Codex and Gemini review a plan, page or code blind. Findings merged, those found by more than one model starred, every finding checked before it is reported. |
| `/second-opinion:handoff <job>` | hand-off | Codex does a coding job in a fresh copy of the repo on its own branch. Claude reviews the diff and runs the checks. Nothing merged or pushed without a yes. |
| `/second-opinion:second-opinion-setup` | | Checks which tools are installed and signed in. |

The skills also trigger on plain words ("get a second opinion", "storm this", "have Codex and Gemini review this", "hand this off to Codex").

Every result ends with a plain-English summary: what each model said, where they disagreed, what to do next.

## Safety

- Read-only by default: Codex runs in its read-only sandbox, Gemini in plan (read-only) mode.
- Hand-off is the only mode that changes files, and only in a separate copy of the repo (a git worktree) on its own local branch. Nothing is pushed, merged, sent or deployed.
- Runs are saved in `.second-opinion/` in the folder the session works in (setting `runs_dir`).

## Settings (nothing hard-coded)

Defaults: `config/defaults.json`. Personal overrides: `~/.config/second-opinion/config.json` with only the keys you change. Examples:

```json
{ "providers": { "codex": { "model": "gpt-5.6-sol" }, "gemini": { "model": "gemini-4-carbon-high" } } }
```

```json
{ "panel": ["codex"], "storming": { "max_rounds": 6 } }
```

Any other command-line AI tool can be added as a provider (command, arguments for read-only and write runs, how the prompt is passed) and put on the panel.

Note: Codex on a ChatGPT account refuses the default model in `~/.codex/config.toml` from the command line, so the plugin always passes a model (`gpt-5.6-sol`, checked 17 Dec 2026).

## Install

```
/plugin install second-opinion --marketplace viterAi/shaul-plugins
```

On Shaul's Mac it is already installed from the local shelf (`second-opinion@shaul-plugins`).

## First-time setup

- Codex: `codex login` (already done on Shaul's Mac).
- Gemini: `agy login` (Antigravity; already signed in on Shaul's Mac). Google stopped the old Gemini CLI for personal accounts in Dec 2026, so it is kept only as a switched-off `gemini-cli` provider for work accounts with a Google Cloud project.
- Then `/second-opinion:second-opinion-setup` to confirm both say READY.

## Runner

`scripts/ask.mjs` (Node 18+): `doctor`, `config`, `new-run`, `ask`, `panel`, `stitch`, `handoff`. The skills call it; it can also be run by hand.

The tools keep their sign-in in the home folder and reach their own servers, so Claude runs the runner outside its command sandbox; that shows as a permission prompt.
