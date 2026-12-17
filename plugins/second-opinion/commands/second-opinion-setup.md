---
description: Check which second-opinion tools (Codex, Gemini) are installed and signed in, and show the settings in force
---

Run `node <plugin root>/scripts/ask.mjs doctor` (the plugin root is two folders up from any of this plugin's skill folders; `${CLAUDE_PLUGIN_ROOT}` if it is set) outside the Bash sandbox, with a 300000 ms timeout. Report in plain English, one line per tool: ready or not, and for a tool that is not ready, the exact one-time step Shaul takes at the Mac (from the hint in the output). Then say where personal settings go: `~/.config/second-opinion/config.json`, same shape as `config/defaults.json`, only the keys being changed (for example a different model, or another tool added to the panel).
