#!/bin/bash
# The path of someone new, from a fresh copy: connect, see a first wait in the real clients, disconnect.
# Needs claude, codex, node and python3 on PATH. Everything happens in a new home folder. No account, no key.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export MCP="$here/../../mcp"
HOME=$(cd "$(mktemp -d)" && pwd -P)
export HOME TERM=xterm-256color
unset CLAUDE_CONFIG_DIR CODEX_HOME PELOTE_HOME ANTHROPIC_API_KEY OPENAI_API_KEY
mkdir -p "$HOME/website" "$HOME/.claude" "$HOME/.codex" "$HOME/before"
git -C "$HOME/website" init -q
model=
trap '[ -z "$model" ] || kill "$model" 2>/dev/null || true; pkill -f "^$HOME/.codex/packages/" || true' EXIT

say() { printf '\n== %s\n' "$*"; }
drive() { (cd "$HOME/website" && python3 "$here/drive.py" "$@"); }
pelote() { (cd "$MCP" && node pelote.mjs "$@"); }
shows() { pelote waiting | grep -F "$1"; }
quiet() {  # The end of a wait takes a moment to arrive.
  for _ in $(seq 40); do pelote waiting | grep -Eq 'Needs|No news' || return 0; sleep 0.25; done
  pelote waiting; return 1
}
export -f shows pelote
serve() {
  [ -z "$model" ] || kill "$model"
  rm -f "$HOME/port"; node "$here/fake-model.mjs" "$HOME/port" "$1" & model=$!
  until [ -s "$HOME/port" ]; do sleep 0.1; done
  port=$(cat "$HOME/port")
}

say "$(uname -sm), node $(node --version), $(claude --version), $(codex --version)"
# Settings with a shape of their own, to see them come back byte for byte.
printf '{\n    "theme": "dark",\n  "permissions": {"deny": ["Read(./secret)"]}\n}' > "$HOME/.claude/settings.json"
printf '{ "hooks": {"Stop": [{"hooks": [{"type": "command", "command": "true"}]}]} }' > "$HOME/.codex/hooks.json"
cp "$HOME/.claude/settings.json" "$HOME/.codex/hooks.json" "$HOME/before/"

say connect
(cd "$MCP" && python3 "$here/drive.py" '[["Goahead", ["y\r"], 0, ""], ["Youragentscan", [], 1, ""]]' node pelote.mjs connect)
if cmp -s "$HOME/before/settings.json" "$HOME/.claude/settings.json"; then echo 'connect changed nothing'; exit 1; fi

say 'Claude Code asks a question'
serve question
printf '{"hasCompletedOnboarding":true,"theme":"dark","projects":{"%s":{"hasTrustDialogAccepted":true}}}' "$HOME/website" > "$HOME/.claude.json"
export ANTHROPIC_BASE_URL="http://127.0.0.1:$port" ANTHROPIC_AUTH_TOKEN=local CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_AUTOUPDATER=1
drive '[["Blueorgreen", ["\r"], 2, "shows \"website  Answer a question in Claude Code.\""], ["Done", [], 1, ""]]' claude --permission-mode default GOPELOTE
quiet

say 'Claude Code asks to run a command'
serve command
export ANTHROPIC_BASE_URL="http://127.0.0.1:$port"
drive '[["Doyouwanttoproceed", ["\r"], 2, "shows \"website  Approve or refuse an action in Claude Code.\""], ["Done", [], 1, ""]]' claude --permission-mode default GOPELOTE
[ -f "$HOME/website/made-by-test.txt" ] && quiet

say 'Codex asks to run a command, once its new hooks are trusted'
cat > "$HOME/.codex/config.toml" <<T
model = "local"
model_provider = "local"
approval_policy = "on-request"
sandbox_mode = "read-only"
check_for_update_on_startup = false
[model_providers.local]
name = "local"
base_url = "http://127.0.0.1:$port/v1"
wire_api = "responses"
[projects."$HOME/website"]
trust_level = "trusted"
T
drive '[["neworchanged", ["2", "\r"], 1, ""], ["Createthefile|Wouldyoulike", ["y"], 2, "shows \"website  Approve or refuse an action in Codex.\""], ["Done", [], 1, ""]]' codex GOPELOTE
quiet
pelote waiting

say disconnect
pelote disconnect
cmp "$HOME/before/settings.json" "$HOME/.claude/settings.json"
cmp "$HOME/before/hooks.json" "$HOME/.codex/hooks.json"
[ ! -e "$HOME/.pelote" ]
say 'All good: every wait opened and closed, and the settings are back byte for byte.'
