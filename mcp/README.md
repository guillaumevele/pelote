# Pelote MCP server

A read-only server over standard input and output (stdio). It listens on no port. The project tools open one local snapshot per call and contact no service. `pelote_limits` asks the AI clients already installed on your computer for their plan usage, and each client contacts its own provider to answer. The client that starts it may pass results to a model, so only use snapshots whose every field is meant for that client.

## Try it

From this folder, with Node.js 20.19 or later, and Python 3 on macOS or Linux for the plan limits:

```sh
npm ci --ignore-scripts
npm test
node check.mjs
```

The tests start a real server process with the official client and temporary made-up snapshots. `node check.mjs` opens a test client on the sample data.

## Add it to a client

The [main README](../README.md#connect-your-own-agents) has one command each for Claude Code, Codex, Grok Build and Mistral Vibe. For a client that reads an `mcpServers` JSON block, use the one below and replace the example path with your own. Without options, the server reads `demo.json`. To use another file, add `"--snapshot", "/path/to/snapshot.json"` after the script in `args`.

```json
{
  "mcpServers": {
    "pelote": {
      "command": "node",
      "args": ["/path/to/mcp/server.mjs"]
    }
  }
}
```

Then ask your agent: "Which project is waiting for my decision, and what should I look at?" With the sample data, the answer is the lighthouse shot at 00:01.

## Tools

| Tool | Example | Returns |
| --- | --- | --- |
| `pelote_list_projects` | `{"status":"decision"}` | Identifier, name, status, phase and next step |
| `pelote_get_project` | `{"id":"video"}` | One complete project |
| `pelote_list_tasks` | `{"id":"podcast","status":"blocked"}` | Tasks grouped by project |
| `pelote_usage` | `{"id":"video","provider":"Mistral"}` | Input, output and total tokens over 24 hours |
| `pelote_limits` | `{"provider":"Mistral"}` | Share of each plan used, with its reset time |

Every snapshot result repeats the schema, the source and the snapshot date. An unknown identifier returns an error. An empty usage list means "absent or unknown" and gives `total: null`. Only an explicit measurement can be zero.

The `pelote://contract` resource describes the statuses and how to read them. The `pelote_handoff` prompt prepares a handoff limited to one project.

## Plan limits

`pelote_limits` runs [limits.py](limits.py) with Python 3, on macOS or Linux. You can also run it alone: `python3 limits.py`.

| Client | Where the number comes from |
| --- | --- |
| `claude` | `claude -p "/usage"`, without your hooks or a saved session. It follows `CLAUDE_CONFIG_DIR` when you have several accounts. |
| `codex` | The rate limits of `codex app-server` |
| `agy` | `agy usage --json` |
| `grok` | The `/usage` screen |
| `vibe` | The `/usage` screen, once Vibe is connected to a Mistral account |

Each row has a `state`: `measured`, `sign_in`, `missing` or `unknown`. A failed sign-in may appear as `sign_in` or `unknown`. Only `measured` has limits. `used` is the percentage already used and `resets` is a UTC date.

The script itself reads no token and sends no prompt to a model: each client answers with the sign-in it already has. Results stay in `~/.cache/pelote`, readable by you only, for ten minutes. They are kept apart for each `CLAUDE_CONFIG_DIR` and `CODEX_HOME`. After switching accounts in the same folder, run `python3 limits.py --fresh`. The cache exists because opening five clients takes about twenty seconds. Grok and Vibe are opened for a few seconds, so each new reading may add an empty session to their own history. These screens belong to their makers: after an update, a row may become `unknown` until the reader is fixed.

Grok may ask once whether you trust the empty folder Pelote opens it in. Pelote never answers for you. If Grok stays `unknown`, open it there once and accept:

```sh
mkdir -p ~/.cache/pelote/empty && cd ~/.cache/pelote/empty && grok
```

[diagnostic.mjs](diagnostic.mjs) is optional. Run by hand, it looks in the settings of Codex, Claude Code, Vibe and Gemini CLI to tell whether Pelote is declared there, and prints only that. It follows `CLAUDE_CONFIG_DIR`. Outside macOS it answers `unknown` for Claude Code and Gemini CLI.

## Import GitHub issues

[from-issues.mjs](from-issues.mjs) turns an issue export into a snapshot. It imports one repository as a task list and keeps only the number, title, state and closing reason. Put the `needs-decision` label on an open issue that waits for you: the project moves to `decision` and that issue becomes its next step. `--limit 100` takes the 100 most recent issues: raise it if an older one waits for you. Without the label, the project keeps the status you type (`active` below). With the GitHub CLI signed in:

```sh
gh issue list --repo OWNER/REPO --state all --limit 100 \
  --json number,title,state,stateReason,labels |
  node from-issues.mjs owner-repo OWNER/REPO active --save &&
node check.mjs pelote-import.json
```

`owner-repo` is the repository name in lower case, with a hyphen in place of any other sign: `Studio/Demo.App` becomes `studio-demo-app`.

Then point your client at the file. In Claude Code:

```sh
claude mcp remove --scope user pelote
claude mcp add --scope user pelote -- node "$(pwd)/server.mjs" --snapshot "$(pwd)/pelote-import.json" --repo OWNER/REPO
```

Skip the first line if you never added Pelote. Another client takes the same options after `server.mjs`. With `--repo`, the server refuses a file from another repository.

The import never overwrites a file. To refresh, rename the old one and import again. The next question reads the new file.

## Write your own snapshot

Copy the structure of [demo.json](demo.json) into a file outside this repository. Write the whole file, then rename it into place. The next call reads it again.

- A regular UTF-8 file of at most 2,000,000 bytes.
- Every `pelote.v1` key is required. Extra or duplicate keys are refused. `source` is `demo` or `local`. The date is UTC with milliseconds, such as `2026-03-10T12:15:00.000Z`.
- Project status: `decision`, `active`, `idle`. Agent status: `active`, `waiting`, `idle`.
- Task status: `todo`, `active`, `blocked`, `done`, `review`, `waiting`, `interrupted`, `stopped`, `answered`, `researching`.
- Use `null` for an unknown phase, next step, agent task or CPU/GPU value. CPU and GPU go from 0 to 100.

If a file is refused, `node check.mjs /path/to/snapshot.json` names the first field to fix.

Validation checks structure. It cannot detect a secret written in a title, so read a snapshot before sharing it.

## Plug in another source

```js
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createPeloteServer } from './server.mjs';
import { fileSource } from './sources.mjs';

const load = fileSource(new URL('./demo.json', import.meta.url));
const server = createPeloteServer({ load });
await server.connect(new StdioServerTransport());
```

`load` can be any function, sync or async, that returns a JSON object or its raw text. Each call reads and validates the source again. An error never returns older data.
