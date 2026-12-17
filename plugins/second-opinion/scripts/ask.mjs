#!/usr/bin/env node
// second-opinion runner: sends a prompt to other AI tools (Codex, Gemini, or any CLI set up in the
// config) through their own command-line apps, so they run on the user's subscriptions, not API keys.
//
//   node ask.mjs doctor                                   which tools are installed and signed in
//   node ask.mjs config                                   print the settings in force
//   node ask.mjs new-run <kind> <slug>                    make a run folder, print its path
//   node ask.mjs ask <provider> --prompt-file F --out F [--model M] [--cwd D] [--write]
//   node ask.mjs panel --prompt-file F --out-dir D [--providers a,b] [--cwd D]
//   node ask.mjs stitch <run-dir>                         join a storming run into transcript.md
//   node ask.mjs handoff --repo R --task-file F --slug S [--provider P] [--base REF]
//
// Read-only by default. Only `ask --write` and `handoff` let a tool change files, and handoff does it
// in a separate fresh copy of the repo (a git worktree) on its own branch. Nothing is pushed or merged.

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULTS = path.join(HERE, "..", "config", "defaults.json");
const USER_CONFIG =
  process.env.SECOND_OPINION_CONFIG || path.join(os.homedir(), ".config", "second-opinion", "config.json");

function merge(a, b) {
  if (Array.isArray(b) || typeof b !== "object" || b === null) return b;
  const out = { ...(a || {}) };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? merge(out[k], v) : v;
  return out;
}

function loadConfig() {
  let cfg = JSON.parse(fs.readFileSync(DEFAULTS, "utf8"));
  if (fs.existsSync(USER_CONFIG)) cfg = merge(cfg, JSON.parse(fs.readFileSync(USER_CONFIG, "utf8")));
  return cfg;
}

function parseArgs(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) opt[key] = true;
      else (opt[key] = next), i++;
    } else pos.push(a);
  }
  return { pos, opt };
}

// Israel time, 24-hour, for folder names and stamps (Viter house rule).
function israelStamp(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jerusalem",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(d).map((x) => [x.type, x.value])
  );
  return { file: `${p.year}-${p.month}-${p.day}-${p.hour}${p.minute}`, human: `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute} Israel time` };
}

function slugify(s) {
  return String(s || "run").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "run";
}

function provider(cfg, id) {
  const p = cfg.providers?.[id];
  if (!p) throw new Error(`No provider "${id}" in settings. Known: ${Object.keys(cfg.providers || {}).join(", ")}`);
  return p;
}

// Run one provider. Resolves to {id, ok, text, error, seconds}. Never throws.
function runProvider(cfg, id, prompt, { model, cwd, write = false } = {}) {
  const started = Date.now();
  let p;
  try { p = provider(cfg, id); } catch (e) { return Promise.resolve({ id, ok: false, error: e.message, seconds: 0 }); }
  if (p.enabled === false) return Promise.resolve({ id, label: p.label || id, model: p.model || "(tool default)", ok: false, error: "switched off in settings", seconds: 0 });

  const args = [...(write ? p.write_args || [] : p.read_args || [])];
  const m = model ?? p.model;
  if (m && p.model_flag) args.push(p.model_flag, m);
  if (cwd && p.cwd_flag) args.push(p.cwd_flag, cwd);
  let outFile = null;
  if (p.output_file_flag) {
    outFile = path.join(os.tmpdir(), `so-${id}-${process.pid}-${Date.now()}.txt`);
    args.push(p.output_file_flag, outFile);
  }
  if (p.prompt_via === "stdin_dash") args.push("-");
  else if (p.prompt_via === "stdin_plus_flag") args.push(p.prompt_flag || "-p", p.prompt_flag_text || " ");
  else if (p.prompt_via === "arg") args.push(...(p.prompt_flag ? [p.prompt_flag] : []), prompt);

  return new Promise((resolve) => {
    let stdout = "", stderr = "", done = false;
    let child;
    try {
      child = spawn(p.command, args, { cwd: cwd || process.cwd(), env: process.env, stdio: ["pipe", "pipe", "pipe"] });
    } catch (e) {
      return resolve({ id, ok: false, error: `could not start ${p.command}: ${e.message}`, seconds: 0 });
    }
    const timer = setTimeout(() => {
      if (done) return;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 5000);
      finish(false, `timed out after ${p.timeout_sec}s`);
    }, (p.timeout_sec || 900) * 1000);

    function finish(ok, error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      let text = stdout;
      if (outFile && fs.existsSync(outFile)) { text = fs.readFileSync(outFile, "utf8"); fs.rmSync(outFile, { force: true }); }
      text = text.trim();
      const seconds = Math.round((Date.now() - started) / 1000);
      if (ok && !text) { ok = false; error = "finished but gave no answer"; }
      if (!ok) {
        const tail = stderr.trim().split("\n").slice(-8).join("\n");
        const signin = /log ?in|sign ?in|auth|credential|unauthori[sz]ed|401|403/i.test(stderr + stdout) ? `\nHint: ${p.signin_hint || "sign in to this tool once in Terminal."}` : "";
        error = `${error}${tail ? `\n${tail}` : ""}${signin}`;
      }
      resolve({ id, label: p.label || id, model: m || "(tool default)", ok, text, error, seconds });
    }

    child.on("error", (e) => finish(false, e.code === "ENOENT" ? `${p.command} is not installed (not found on PATH)` : e.message));
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (code) => finish(code === 0, `exited with code ${code}`));
    if (p.prompt_via !== "arg") child.stdin.write(prompt);
    child.stdin.end();
  });
}

function readPrompt(opt) {
  if (!opt["prompt-file"]) throw new Error("--prompt-file is required");
  return fs.readFileSync(opt["prompt-file"], "utf8");
}

function writeAnswer(file, r) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const head = `<!-- ${r.label} · model ${r.model} · ${r.seconds}s · ${r.ok ? "ok" : "FAILED"} -->\n`;
  fs.writeFileSync(file, head + (r.ok ? r.text : `FAILED: ${r.error}`) + "\n");
}

async function cmdPanel(cfg, opt) {
  const prompt = readPrompt(opt);
  const ids = opt.providers ? String(opt.providers).split(",").map((s) => s.trim()).filter(Boolean) : cfg.panel;
  const outDir = opt["out-dir"];
  if (!outDir) throw new Error("--out-dir is required");
  fs.mkdirSync(outDir, { recursive: true });
  const results = await Promise.all(ids.map((id) => runProvider(cfg, id, prompt, { cwd: opt.cwd })));
  for (const r of results) writeAnswer(path.join(outDir, `${r.id}.md`), r);
  const status = results.map(({ id, label, model, ok, error, seconds }) => ({ id, label, model, ok, seconds, error: ok ? undefined : error }));
  fs.writeFileSync(path.join(outDir, "status.json"), JSON.stringify(status, null, 2));
  console.log(JSON.stringify({ out_dir: outDir, results: status }, null, 2));
}

async function cmdAsk(cfg, pos, opt) {
  const id = pos[1];
  if (!id) throw new Error("usage: ask <provider> --prompt-file F --out F");
  const r = await runProvider(cfg, id, readPrompt(opt), { model: opt.model, cwd: opt.cwd, write: !!opt.write });
  if (opt.out) writeAnswer(opt.out, r);
  else console.log(r.ok ? r.text : `FAILED: ${r.error}`);
  if (opt.out) console.log(JSON.stringify({ id, ok: r.ok, seconds: r.seconds, out: opt.out, error: r.ok ? undefined : r.error }, null, 2));
  process.exitCode = r.ok ? 0 : 1;
}

async function cmdDoctor(cfg) {
  const ids = Object.keys(cfg.providers);
  console.log(`Settings: ${DEFAULTS}${fs.existsSync(USER_CONFIG) ? ` + ${USER_CONFIG}` : " (no personal overrides)"}`);
  const results = await Promise.all(
    ids.map((id) => runProvider(cfg, id, "Reply with exactly the word OK and nothing else.", { cwd: os.tmpdir() }))
  );
  for (const r of results) {
    const inPanel = cfg.panel.includes(r.id) ? "in panel" : "not in panel";
    console.log(`${r.ok ? "READY " : "NOT READY"}  ${r.label || r.id}  [${r.model}, ${inPanel}]  ${r.ok ? `answered in ${r.seconds}s` : r.error}`);
  }
}

function cmdNewRun(cfg, pos) {
  const kind = slugify(pos[1] || "run");
  const st = israelStamp();
  const dir = path.resolve(cfg.runs_dir || ".second-opinion", `${st.file}-${kind}-${slugify(pos[2])}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "started.txt"), `${st.human}\n`);
  console.log(dir);
}

function cmdStitch(pos) {
  const dir = pos[1];
  if (!dir) throw new Error("usage: stitch <run-dir>");
  const parts = [];
  const q = path.join(dir, "question.md");
  parts.push(`# Storming transcript\n`);
  if (fs.existsSync(path.join(dir, "started.txt"))) parts.push(`Started ${fs.readFileSync(path.join(dir, "started.txt"), "utf8").trim()}\n`);
  if (fs.existsSync(q)) parts.push(`## The question\n\n${fs.readFileSync(q, "utf8").trim()}\n`);
  const rounds = fs.readdirSync(dir).filter((d) => /^round-\d+$/.test(d)).sort((a, b) => +a.split("-")[1] - +b.split("-")[1]);
  for (const r of rounds) {
    parts.push(`## ${r.replace("-", " ").replace(/^r/, "R")}\n`);
    const rd = path.join(dir, r);
    const chair = path.join(rd, "chair.md");
    for (const f of fs.readdirSync(rd).filter((f) => f.endsWith(".md") && f !== "chair.md" && f !== "prompt.md").sort()) {
      parts.push(`### ${f.replace(/\.md$/, "")}\n\n${fs.readFileSync(path.join(rd, f), "utf8").replace(/^<!--.*-->\n/, "").trim()}\n`);
    }
    if (fs.existsSync(chair)) parts.push(`### Chair's note (Claude)\n\n${fs.readFileSync(chair, "utf8").trim()}\n`);
  }
  const fin = path.join(dir, "final.md");
  if (fs.existsSync(fin)) parts.push(`## Outcome\n\n${fs.readFileSync(fin, "utf8").trim()}\n`);
  const out = path.join(dir, "transcript.md");
  fs.writeFileSync(out, parts.join("\n"));
  console.log(out);
}

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

async function cmdHandoff(cfg, opt) {
  const repo = git(path.resolve(opt.repo || "."), "rev-parse", "--show-toplevel");
  const task = readPromptFile(opt["task-file"]);
  const id = opt.provider || cfg.handoff_provider;
  const slug = slugify(opt.slug || "task");
  const st = israelStamp();
  const branch = `handoff/${id}-${slug}-${st.file}`;
  const wt = path.join(path.dirname(repo), `${path.basename(repo)}-handoff-${slug}-${st.file}`);

  // Base: the shared latest from GitHub when there is a remote, otherwise the current commit.
  let base = opt.base || cfg.handoff?.base || "HEAD";
  try { git(repo, "fetch", "--quiet"); } catch { /* offline or no remote: fall back below */ }
  let baseSha;
  try { baseSha = git(repo, "rev-parse", "--verify", "--quiet", `${base}^{commit}`); } catch { base = "HEAD"; baseSha = git(repo, "rev-parse", "HEAD"); }
  git(repo, "worktree", "add", "-b", branch, wt, baseSha);

  const brief = `${task}\n\n---\nRules for this job:\n- You are working in a fresh copy of the repository at ${wt}. Change files only inside it.\n- Do not push, merge, deploy, publish or send anything. Do not touch other folders.\n- When done, end with a short plain-English report: what you changed, which files, how you checked it (tests or build you ran and their result), and anything you could not finish.\n`;
  const r = await runProvider(cfg, id, brief, { cwd: wt, write: true });
  fs.writeFileSync(path.join(wt, ".handoff-report.md"), (r.ok ? r.text : `FAILED: ${r.error}`) + "\n");

  let committed = false;
  if (cfg.handoff?.commit_result !== false) {
    git(wt, "add", "-A", "--", ".", ":(exclude).handoff-report.md");
    try {
      git(wt, "commit", "-m", `Hand-off to ${id}: ${slug}\n\nAgent: ${id.charAt(0).toUpperCase() + id.slice(1)}`);
      committed = true;
    } catch { /* nothing changed */ }
  }
  const diffstat = committed ? git(wt, "diff", "--stat", `${baseSha}...HEAD`) : git(wt, "status", "--short");
  console.log(JSON.stringify({ provider: id, ok: r.ok, seconds: r.seconds, worktree: wt, branch, base, base_commit: baseSha, committed, report: path.join(wt, ".handoff-report.md"), diffstat, error: r.ok ? undefined : r.error }, null, 2));
  process.exitCode = r.ok ? 0 : 1;
}

function readPromptFile(f) {
  if (!f) throw new Error("--task-file is required");
  return fs.readFileSync(f, "utf8");
}

const { pos, opt } = parseArgs(process.argv.slice(2));
const cfg = loadConfig();
try {
  switch (pos[0]) {
    case "doctor": await cmdDoctor(cfg); break;
    case "config": console.log(JSON.stringify({ user_config: USER_CONFIG, ...cfg }, null, 2)); break;
    case "new-run": cmdNewRun(cfg, pos); break;
    case "ask": await cmdAsk(cfg, pos, opt); break;
    case "panel": await cmdPanel(cfg, opt); break;
    case "stitch": cmdStitch(pos); break;
    case "handoff": await cmdHandoff(cfg, opt); break;
    default:
      console.log("usage: ask.mjs doctor | config | new-run <kind> <slug> | ask <provider> ... | panel ... | stitch <dir> | handoff ...");
      process.exitCode = 2;
  }
} catch (e) {
  console.error(`second-opinion: ${e.message}`);
  process.exitCode = 1;
}
