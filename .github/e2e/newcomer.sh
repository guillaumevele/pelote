#!/bin/bash
# The path of someone new, from a fresh copy: connect, see a first wait in the real clients, disconnect.
# Needs claude, codex, vibe, opencode, node and python3 on PATH. Everything happens in a new home folder. No account, no key.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export MCP="$here/../../mcp"
HOME=$(cd "$(mktemp -d)" && pwd -P)
export HOME TERM=xterm-256color
unset CLAUDE_CONFIG_DIR CODEX_HOME VIBE_HOME OPENCODE_CONFIG_DIR PELOTE_HOME ANTHROPIC_API_KEY OPENAI_API_KEY MISTRAL_API_KEY XDG_CONFIG_HOME XDG_DATA_HOME XDG_STATE_HOME XDG_CACHE_HOME
mkdir -p "$HOME/website" "$HOME/.claude" "$HOME/.codex" "$HOME/.vibe" "$HOME/.config/opencode" "$HOME/before"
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
  cat > "$HOME/.vibe/config.toml" <<T
active_model = "local"
enable_telemetry = false
enable_update_checks = false
[[providers]]
name = "local"
api_base = "http://127.0.0.1:$port/v1"
api_key_env_var = ""
[[models]]
name = "local"
provider = "local"
alias = "local"
[[mcp_servers]]
name = "pelote"
transport = "stdio"
command = "node"
args = ["$MCP/server.mjs"]
T
  cat > "$HOME/.config/opencode/opencode.json" <<T
{"autoupdate": false, "share": "disabled", "model": "local/local", "small_model": "local/local", "permission": {"bash": "ask", "pelote_*": "ask"},
 "mcp": {"pelote": {"type": "local", "command": ["node", "$MCP/server.mjs"]}},
 "provider": {"local": {"npm": "@ai-sdk/openai-compatible", "options": {"baseURL": "http://127.0.0.1:$port/v1", "apiKey": "none"}, "models": {"local": {}}}}}
T
}

say "$(uname -sm), node $(node --version), $(claude --version), $(codex --version), $(vibe --version), opencode $(opencode --version)"
# Settings with a shape of their own, to see them come back byte for byte.
printf '{\n    "theme": "dark",\n  "permissions": {"deny": ["Read(./secret)"]}\n}' > "$HOME/.claude/settings.json"
printf '{ "hooks": {"Stop": [{"hooks": [{"type": "command", "command": "true"}]}]} }' > "$HOME/.codex/hooks.json"
printf '# mine\n[[hooks]]\nname = "mine"\ntype = "post_agent"\ncommand = "true"' > "$HOME/.vibe/hooks.toml"
printf 'trusted = ["%s"]\nuntrusted = []\n' "$HOME/website" > "$HOME/.vibe/trusted_folders.toml"
cp "$HOME/.claude/settings.json" "$HOME/.codex/hooks.json" "$HOME/.vibe/hooks.toml" "$HOME/before/"

say connect
(cd "$MCP" && python3 "$here/drive.py" '[["Goahead", ["y\r"], 0, ""], ["Youragentscan", [], 1, ""]]' node pelote.mjs connect)
if cmp -s "$HOME/before/settings.json" "$HOME/.claude/settings.json"; then echo 'connect changed nothing'; exit 1; fi

say 'Claude Code asks a question'
serve question
printf '{"hasCompletedOnboarding":true,"theme":"dark","projects":{"%s":{"hasTrustDialogAccepted":true}}}' "$HOME/website" > "$HOME/.claude.json"
export ANTHROPIC_BASE_URL="http://127.0.0.1:$port" ANTHROPIC_AUTH_TOKEN=local CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_AUTOUPDATER=1
drive '[["Blueorgreen", ["\r"], 2, "shows \"website  Answer a question in Claude Code.\""], ["Done", [], 1, ""]]' claude --permission-mode default GOPELOTE
quiet

export VIBE_TOKEN_STORE=memory PYTHON_KEYRING_BACKEND=keyring.backends.null.Keyring OPENCODE_DISABLE_MODELS_FETCH=1
for tool in vibe opencode; do
  [ $tool = vibe ] && name='Mistral Vibe' start=(vibe) || name=OpenCode start=(opencode --prompt)
  say "$name asks a question"
  LIMIT=180 drive '[["Blueorgreen", ["\r"], 2, "shows \"website  Answer a question in '"$name"'.\""], ["Done", [], 1, ""]]' "${start[@]}" GOPELOTE
  quiet
done

serve command
for tool in vibe opencode; do
  [ $tool = vibe ] && name='Mistral Vibe' start=(vibe) || name=OpenCode start=(opencode --prompt)
  say "$name asks to run a command"
  drive '[["Allowonce", ["\r"], 2, "shows \"website  Approve or refuse an action in '"$name"'.\""], ["Done", [], 1, ""]]' "${start[@]}" GOPELOTE
  [ -f "$HOME/website/made-by-test.txt" ] && quiet
  rm "$HOME/website/made-by-test.txt"
  say "$name is refused"
  drive '[["Allowonce", ["\u001b"], 2, "shows \"in '"$name"'.\""], ["Done|reject|denied|interrupt", [], 1, ""]]' "${start[@]}" GOPELOTE
  quiet
  [ ! -f "$HOME/website/made-by-test.txt" ]
done

say 'Claude Code asks to run a command'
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

serve pelote
for tool in vibe opencode; do
  [ $tool = vibe ] && name='Mistral Vibe' start=(vibe) || name=OpenCode start=(opencode --prompt)
  say "$name asks to call Pelote itself: the answer leaves that request out"
  drive '[["Allowonce", ["\r"], 2, "shows \"in '"$name"'.\""], ["Done", [], 1, ""]]' "${start[@]}" GOPELOTE
  grep -q 'pelote.v1' "$HOME/port.answer"
  if grep 'Approve or refuse' "$HOME/port.answer"; then exit 1; fi
  rm "$HOME/port.answer"; quiet
done

serve command
for tool in vibe opencode; do
  [ $tool = vibe ] && name='Mistral Vibe' start=(vibe) || name=OpenCode start=(opencode --prompt)
  say "$name is killed while it asks"
  CRASH=1 drive '[["Allowonce", [], 2, "shows \"in '"$name"'.\""]]' "${start[@]}" GOPELOTE
  sleep 1; shows "Check $name: it stopped"
done

say disconnect
pelote disconnect
cmp "$HOME/before/settings.json" "$HOME/.claude/settings.json"
cmp "$HOME/before/hooks.json" "$HOME/.codex/hooks.json"
cmp "$HOME/before/hooks.toml" "$HOME/.vibe/hooks.toml"
[ ! -e "$HOME/.config/opencode/plugins/pelote.js" ]
[ ! -e "$HOME/.pelote" ]
say 'All good: every wait opened and closed, and the settings are back byte for byte.'
