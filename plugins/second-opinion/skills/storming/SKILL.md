---
name: storming
description: Run a live, multi-round "storming" session where Claude, Codex (ChatGPT) and Gemini bounce ideas off each other. Round 1 each gives ideas alone; in every later round each model reads the others' ideas, questions the weak ones, builds on the strong ones and adds new ones. Claude chairs, keeps it on the question, stops when rounds stop adding anything (or at the round limit), and ends with the best ideas, who started each, and the open questions. Saves the whole exchange. Use when Shaul says "storming", "storm this", "brainstorm with Codex and Gemini", "let them bounce ideas", "get the models to argue it out", "ideas session".
---

# Storming

Shaul's name for it (17 Dec 2026): the models "interact on the session", bounce ideas off each other, question them and come up with new ones. Claude is both a player and the chair. Read-only: nothing is changed, sent or deployed.

## The runner

`RUNNER = <this skill's base directory>/../../scripts/ask.mjs` (run with `node`). It calls each tool's own app (Codex CLI, Antigravity CLI for Gemini) on Shaul's subscriptions, never API keys. The panel, the models and the round limit are settings (`node RUNNER config`, overrides in `~/.config/second-opinion/config.json`; `storming.max_rounds`, default 4). Run RUNNER outside the Bash sandbox (`dangerouslyDisableSandbox: true`) with a long timeout (up to 600000 ms).

## Idea IDs

Every idea gets an ID that says who started it: Claude `CL-1, CL-2…`, Codex `CX-1…`, Gemini `GM-1…` (any other tool: its first two letters). A model numbers its own new ideas on from its highest so far. When an idea builds on another, it says `builds on CX-2`. This is how the final list credits who started each idea.

## Steps

1. **Frame it.** Write the question in one or two sentences, plus the goal, the constraints, and what "a good idea" means here. Agree it with Shaul only if it is genuinely unclear; otherwise go. Make the run folder: `node RUNNER new-run storm <slug>` prints `RUN`. Save the frame to `RUN/question.md`.

2. **Round 1, alone.** Write the round prompt to `RUN/round-1/prompt.md`:
   > [question.md]
   > This is round 1 of a brainstorm with other AI models. Give 3 to 6 distinct ideas on your own. For each: an ID (`<your prefix>-n`, your prefix is given below), a one-line name, two or three lines on how it works and why it would work. Be concrete. No preamble.
   > Your prefix: Codex = CX, Gemini = GM.

   Write Claude's own round-1 ideas to `RUN/round-1/claude.md` **before** running the panel. Then: `node RUNNER panel --prompt-file RUN/round-1/prompt.md --out-dir RUN/round-1`.

3. **Rounds 2 and on, together.** Build `RUN/round-N/prompt.md` from the question plus every idea so far (the previous round's files, each labelled with its model, and a short list of all live idea IDs with one line each):
   > Round N. Above are the ideas so far, labelled by who wrote them. Now:
   > 1. Question the weak ones: name the ID and the specific flaw (cost, risk, wrong assumption, won't scale, already exists). Be blunt; agreement is not useful.
   > 2. Build on the strong ones: name the ID, then the improvement, as a new ID that says `builds on <ID>`.
   > 3. Add new ideas that nobody has raised yet, if you have any.
   > 4. End with one line: `NEW: yes` if you added something genuinely new, `NEW: no` if not.
   > Keep it short. Do not repeat ideas back.

   Write Claude's round-N contribution to `RUN/round-N/claude.md` before running the panel round, then run the panel into `RUN/round-N`.

4. **Chair after every round.** Write `RUN/round-N/chair.md` (3 to 6 lines): which ideas gained ground, which were knocked down and why, anything off the question (pull it back), and whether to go on. Tell Shaul one line per round so he can follow along ("Round 2: Codex knocked down GM-1 on cost; Gemini built CL-3 into GM-5").

5. **When to stop.** Stop when a round brings nothing genuinely new (all `NEW: no`, or only restatements), or at `storming.max_rounds`, whichever comes first. If a model fails, keep going with the rest and say so once; if fewer than two models besides Claude are answering, tell Shaul it has become a two-way session.

6. **Close.** Write `RUN/final.md` in the format below, then run `node RUNNER stitch RUN` to build `RUN/transcript.md`, the whole exchange in order so Shaul can read how the ideas grew. Show the final summary and link the transcript.

## What to show at the end

```
**Storming · <question in a few words>** · <N> rounds · <models that took part>

**Best ideas**
1. <name> (<ID>, started by <model>; built on by <models>) — what it is in one line; why it came out on top.
2. …
(3 to 5 ideas, best first)

**Knocked down** — <ID>: one line on why. (only the notable ones)

**Open questions** — what the session could not settle and who or what would settle it.

**For Shaul (plain English)**
- What each model brought: one line each.
- Where they disagreed: one line.
- What to do next: one concrete step.

Full exchange: RUN/transcript.md
```

## Rules

- Claude chairs fairly: rank ideas by merit, not by who started them, and credit the starter accurately.
- Stay on the question. If the session drifts, the next round prompt says so and narrows it.
- Do not put client personal data, secrets or keys in any prompt.
