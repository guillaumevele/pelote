#!/bin/bash
# The path of someone new, from a fresh copy: connect, see a first wait in the real clients, disconnect.
# Needs claude, codex, vibe, opencode, node and python3 on PATH. Everything happens in a new home folder. No account, no key.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export MCP="$here/../../mcp"
made=$(mktemp -d)
HOME=$(cd "$made" && pwd -P)
export HOME TERM=xterm-256color
unset CLAUDE_CONFIG_DIR CODEX_HOME VIBE_HOME OPENCODE_CONFIG_DIR PELOTE_HOME ANTHROPIC_API_KEY OPENAI_API_KEY MISTRAL_API_KEY XDG_CONFIG_HOME XDG_DATA_HOME XDG_STATE_HOME XDG_CACHE_HOME
mkdir -p "$HOME/website" "$HOME/.claude" "$HOME/.codex" "$HOME/.vibe" "$HOME/.config/opencode" "$HOME/before"
git -C "$HOME/website" init -q
model=
# The made-up home weighs about 700 MB. Only the folder made above is removed. Vibe leaves read-only files in it.
trap '[ -z "$model" ] || kill "$model" 2>/dev/null || true; pkill -f "^$HOME/.codex/packages/" || true; cd /; chmod -R u+w "${made:?}" || true; rm -rf -- "${made:?}" || true' EXIT

say() { printf '\n== %s (%s s)\n' "$*" "$SECONDS"; }
drive() { (cd "$HOME/website" && python3 "$here/drive.py" "$@"); }
# The installed command, as the guide says.
export PATH="$HOME/cli/bin:$PATH"
pelote() { (cd "$HOME" && command pelote "$@"); }
shows() { pelote waiting | grep -F "$1"; }
quiet() {  # The end of a wait takes a moment to arrive.
  local view
  for _ in $(seq 40); do
    view=$(pelote waiting) || return 1
    if grep -q '^Nothing reported\.' <<< "$view" && ! grep -Eq '^(Needs |No news)|cannot read|cannot be read|was lost' <<< "$view"; then
      return 0
    fi
    sleep 0.25
  done
  pelote waiting; return 1
}
export -f shows pelote quiet
failed=
fail() {  # Goes on, to tell about every tool. Everything here is made up, so it can all be shown.
  echo "FAILED: $*"; failed=1
  pelote waiting || true
  echo '-- notes of Pelote'; ls -la "$HOME/.pelote" "$HOME/.pelote/waits" || true
  for file in "$HOME"/.pelote/waits/* "$HOME/.vibe/hooks.toml" "$HOME/.config/opencode/plugins/pelote.js"; do
    [ -f "$file" ] && { echo "-- $file"; cat "$file"; echo; }
  done
  echo '-- what the model was asked'; cat "$HOME/port.log" || true
  for file in $(ls -t "$HOME"/.vibe/logs/*.log "$HOME"/.local/share/opencode/log/*.log 2>/dev/null | head -2); do echo "-- $file"; tail -25 "$file" | cut -c1-300; done
  echo '-- processes'; ps -axo pid,ppid,comm | grep -iE 'vibe|opencode|python|hook|node' || true
}
pick() { case $1 in vibe) name='Mistral Vibe' start=(vibe) ;; opencode) name=OpenCode start=(opencode --prompt) ;; esac; }
ask() {  # tool, what happens, text on its screen, key to answer, text after that, line of Pelote meanwhile.
  # The wait must end while the tool is still open.
  pick "$1"; say "$name $2"
  { drive "[[\"$3\", [\"$4\"], 2, \"shows \\\"$6 $name.\\\"\"], [\"$5\", [], 1, \"quiet\"]]" "${start[@]}" GOPELOTE && quiet; } || fail "$name $2"
}
serve() {
  [ -z "$model" ] || kill "$model"
  rm -f "$HOME/port" "$HOME/port.log"; node "$here/fake-model.mjs" "$HOME/port" "$1" & model=$!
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

say 'from the checkout, nothing connected'
(cd "$MCP" && node pelote.mjs demo) | grep -A3 '^Made-up projects'
[ ! -e "$HOME/.pelote" ]

say 'installed as the guide says, from the package of this very version'
(cd "$here/../.." && npm pack --ignore-scripts --pack-destination "$HOME" --quiet)
(cd "$HOME" && npm install --ignore-scripts -g --prefix "$HOME/cli" ./pelote-*.tgz && pelote demo) | grep -A3 '^Made-up projects'
[ ! -e "$HOME/.pelote" ]

say 'the package that OpenCode installs at its first start'
# Installed here by npm, once. Left to OpenCode, this took two minutes on macOS, and the Ubuntu machine of GitHub stopped before the end.
export VIBE_TOKEN_STORE=memory PYTHON_KEYRING_BACKEND=keyring.backends.null.Keyring OPENCODE_DISABLE_MODELS_FETCH=1
(cd "$HOME/.config/opencode" && npm install --ignore-scripts --no-audit --no-fund "@opencode-ai/plugin@$(opencode --version)")

say connect
(cd "$HOME" && python3 "$here/drive.py" '[["Goahead", ["y\r"], 0, ""], ["Youragentscan|peloteopen", [], 1, ""]]' pelote connect)
if cmp -s "$HOME/before/settings.json" "$HOME/.claude/settings.json"; then echo 'connect changed nothing'; exit 1; fi

say 'Claude Code asks a question'
serve question
printf '{"hasCompletedOnboarding":true,"theme":"dark","projects":{"%s":{"hasTrustDialogAccepted":true}}}' "$HOME/website" > "$HOME/.claude.json"
export ANTHROPIC_BASE_URL="http://127.0.0.1:$port" ANTHROPIC_AUTH_TOKEN=local CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_AUTOUPDATER=1
# An issue that waits for a decision, as gh exports it, joins the same list.
issue() { printf '[{"number":12,"title":"Which cover?","state":"%s","stateReason":"%s","labels":[{"name":"needs-decision"}]}]' "$1" "$2" | (cd "$MCP" && node from-issues.mjs studio-site studio/site active --add); }
issue OPEN ''
drive '[["Blueorgreen", ["\r"], 2, "shows \"website  Answer a question in Claude Code.\" && shows \"studio/site  Decide: #12 Which cover?\""], ["Done", [], 1, ""]]' claude --permission-mode default GOPELOTE
for _ in $(seq 40); do pelote waiting | grep -q 'in Claude Code' || break; sleep 0.25; done
if pelote waiting | grep 'in Claude Code'; then exit 1; fi
shows '#12 Which cover?'
issue CLOSED COMPLETED
quiet
pelote remove studio/site

for tool in vibe opencode; do ask $tool 'asks a question' Blueorgreen '\r' Done 'website  Answer a question in'; done

serve command
for tool in vibe opencode; do
  ask $tool 'asks to run a command' Allowonce '\r' Done 'website  Approve or refuse an action in'
  [ -f "$HOME/website/made-by-test.txt" ] || fail 'the command did not run'
  rm -f "$HOME/website/made-by-test.txt"
  ask $tool 'is refused' Allowonce '\u001b' 'Done|reject|denied|interrupt' 'website  Approve or refuse an action in'
  [ ! -f "$HOME/website/made-by-test.txt" ] || fail 'the command ran'
  say "$name is interrupted while the command runs"
  # Vibe says nothing at that moment, as the guide tells: the line goes away with the next message or the end of the session.
  # The command takes 8 seconds: long enough to be interrupted for sure, and the last look comes after its end.
  if [ $tool = vibe ]; then then='shows Mistral' stop='[".", ["\u001b", "\u001b"], 0, ""]'
  else then=quiet stop='[".", ["\u001b"], 1, ""], ["againtointerrupt", ["\u001b"], 0, ""]'; fi
  { drive '[["Allowonce", ["\r"], 2, ""], '"$stop"', [".", [], 9, "'"$then"'"]]' "${start[@]}" GOPELOTE-SLOW && quiet; } || fail 'an interruption is not seen as the guide tells'
  [ ! -f "$HOME/website/made-by-test.txt" ] || { rm -f "$HOME/website/made-by-test.txt"; fail 'it was not interrupted'; }
done

say 'Claude Code asks to run a command, and says after a few seconds that its prompt is still on the screen'
export ANTHROPIC_BASE_URL="http://127.0.0.1:$port"
# Without that second word, no notification would ever come for an approval.
confirmed() { shows 'website  Approve or refuse an action in Claude Code.' && grep -q '"confirmed":true' "$HOME"/.pelote/waits/claude-*.json; }
export -f confirmed
drive '[["Doyouwanttoproceed", ["\r"], 12, "confirmed"], ["Done", [], 1, ""]]' claude --permission-mode default GOPELOTE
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

say 'Codex asks a question in Plan mode'
# Not "/plan": its list already says "Plan mode" before the mode is on, and on a slow machine Enter joins the text instead of sending it.
# The key is written "shift+tab" on Linux and "⇧tab" on macOS.
drive '[["Codex|website", ["\u001b[Z"], 1, ""], ["Planmode\\([^)]{1,9}tab", ["GOPELOTE-QUESTION", "\r"], 1, ""], ["Blueorgreen", ["\r"], 1, "shows \"website  Answer a question in Codex.\""], ["Done", [], 1, "quiet"]]' codex
quiet
pelote waiting | grep -E '^Nothing reported\. Last heard: .*Codex '

serve pelote
for tool in vibe opencode; do
  ask $tool 'asks to call Pelote itself: the answer leaves that request out' Allowonce '\r' Done 'website  Approve or refuse an action in'
  if ! grep -q pelote.v1 "$HOME/port.answer"; then fail 'Pelote did not answer'
  elif grep 'Approve or refuse' "$HOME/port.answer"; then fail 'its own request is listed'; fi
  rm -f "$HOME/port.answer"
done

serve command
for tool in vibe opencode; do
  pick $tool; say "$name is killed while it asks"
  CRASH=1 drive '[["Allowonce", [], 2, "shows \"in '"$name"'.\""]]' "${start[@]}" GOPELOTE || fail 'no wait'
  # A part of Vibe outlives it and reports the end. OpenCode says nothing more.
  if [ $tool = vibe ]; then quiet || fail 'the end was not seen'; else sleep 1; shows "Check $name: it stopped" || fail 'the crash was not seen'; fi
done

say disconnect
pelote disconnect
cmp "$HOME/before/settings.json" "$HOME/.claude/settings.json"
cmp "$HOME/before/hooks.json" "$HOME/.codex/hooks.json"
cmp "$HOME/before/hooks.toml" "$HOME/.vibe/hooks.toml"
[ ! -e "$HOME/.config/opencode/plugins/pelote.js" ]
[ ! -e "$HOME/.pelote" ]
[ -z "$failed" ]
say 'All good: every wait opened and closed, and the settings are back byte for byte.'
