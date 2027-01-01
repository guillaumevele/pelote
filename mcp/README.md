# Pelote MCP server

A read-only server over standard input and output (stdio). It listens on no port. The project tools read local files at each call and contact no service: your live sessions, reports and lists, or one snapshot. `pelote_limits` asks the AI clients already installed on your computer for their plan usage, and a client may contact its own provider to answer. A recent answer is used again for a while. The client that starts the server may pass results to a model, so only add lists, reports and snapshots whose every field is meant for that client.

## Try it

From this folder, with Node.js 20.19 or later, and Python 3 on macOS or Linux for the plan limits:

```sh
npm ci --ignore-scripts
npm test
node check.mjs
```

The tests start a real server process with the official client and temporary made-up snapshots. The connection is tested in a temporary home, never on your settings. `node check.mjs` opens a test client on the sample data.

## Install the command

Every command below starts with `pelote`. This installs it, and updates it later. Node.js 20.19 or later and Git are needed. npm 12 refuses packages from GitHub without the option.

```sh
npm install -g --allow-git=all github:guillaumevele/pelote
```

That line always gives the latest version. To stay on one version, name its tag, in quotes. Nothing then changes until you run the line with another tag:

```sh
npm install -g --allow-git=all "github:guillaumevele/pelote#v1.4.0"
```

After an update, run `pelote connect` again, with `--show-questions` if you use it: without the option, question text is turned off. Until then the hooks stay those of the version before, and `pelote waiting` says so. Before you uninstall it, run `pelote disconnect`.

### From a copy of the code

If your system refuses a global install, keep a copy instead. In its `mcp` folder, `node pelote.mjs` does the same as `pelote`, without any package to install. `connect` prints the full line that works from any folder: keep the copy in place.

```sh
git clone --depth 1 https://github.com/guillaumevele/pelote.git &&
  cd pelote/mcp &&
  node pelote.mjs connect
```

## The app in your browser

```sh
pelote open
```

It prints an address, opens it, and runs until you press Ctrl C. `--no-browser` only prints the address, `--port N` picks the port, and `--no-notify` turns off the [notifications](#notifications). It uses the interface of the [demo](https://guillaumevele.github.io/pelote/) with your own sessions, and leaves out every part that has no real source here.

- **What it reads.** The `.jsonl` files under `~/.claude/projects`, `~/.config/claude/projects` and `~/.codex/sessions`, or under `CLAUDE_CONFIG_DIR` and `CODEX_HOME`, and the folders you connected. It keeps dates, folders and the end of turns in memory. The text goes through memory while a line is parsed, and is neither kept, shown nor written. Questions are shown only if you connected with `--show-questions`, and decisions only from the lists you added.
- **What a state means.** "Active": something was written in the last five minutes, and the turn is not over. "Turn ended": the file says so. A command that Claude Code runs itself, like `/model`, starts no turn. "Unknown": everything else, because a silent session may be working, blocked or closed. Only `connect` tells who waits for you, and each settings folder is heard on its own: the page names those that are not. A decision from a list is shown apart with its date, and is not counted as a wait.
- **What the minutes mean.** A minute counts when a session wrote something in it. It is not the time you worked, nor the time an agent thought. The 24 hours are cut in slices of ten minutes, so up to the first ten minutes may be left out.
- **Its limits.** The latest 400 session files are opened and the others are counted: older projects or sessions may be missing, and the page then says so. A helper that Codex starts has its own file, and its minutes go to the session that started it. A very large day is read in part, and the page then says "at least". Sessions in the cloud, on another computer or in other tools are not seen.
- **Who can open it.** It listens on `127.0.0.1` only. The address holds a key that changes at each start, and other sites are refused. Your browser is started with another address, which works once and for one minute: other people on this computer can see how programs are started.

### Notifications

While `pelote open` runs, your computer shows a notification when a new wait is still there after about five seconds. It comes from the command in your terminal, so the page may be closed. It needs [connected tools](#connect-your-tools), or a script that uses [`pelote report`](#from-a-script-or-another-agent). To check that yours can be seen:

```sh
pelote notify
```

- **What it says.** The project, the tool and the kind of wait, or only how many when several arrive together. Never the text of a question, even with `--show-questions`. The name of the project may then be seen on your lock screen, as your system decides.
- **What sends none.** Waits that were there before `open`, your lists, a turn that only ended, and the approvals of Codex, because its own reviewer may handle them. Those of Codex are still on the page.
- **A notification may be late news.** Only OpenCode says at once that you approved. In Claude Code and Mistral Vibe, a command that you approved and that runs for more than five seconds sends one too. A question in chat is a guess.
- **On macOS** it uses `osascript`, so it comes under the name Script Editor. Nothing shows? Look for that name in System Settings, Notifications, and check your Focus. macOS does not tell Pelote whether it was shown.
- **On Linux** it uses `notify-send`, from the package `libnotify-bin` on Debian and Ubuntu. Without it, `open` says so when it starts.
- It does not open the agent when you click it, and it does not go to your phone. If you run `open` twice, each one sends its own.

## Connect your tools

```sh
pelote connect
```

Before you confirm, decide whether to save question text. To opt in, use `pelote connect --show-questions` instead. A later `connect` without the option turns it off for the settings folders it updates. Vibe never provides that text. [Review what clients can read](#what-it-does).

Run the following command to see the list once or add `--watch` to keep it open.

```sh
pelote waiting
```

**Only to leave Pelote:** this takes it out of every connected folder, puts the settings back, and erases your lists and reports:

```sh
pelote disconnect
```

`connect` looks for four tools on your PATH, and follows the variable that moves the settings of each. Pelote may start in a project that you do not know: it never runs a program from a relative folder of PATH, nor from a `node_modules/.bin`, and a tool found only there counts as missing.

| Tool | From version | Last tried | What `connect` writes | Follows |
| --- | --- | --- | --- | --- |
| Claude Code | 2.1.335 | 2.1.358 | Hooks in `~/.claude/settings.json` | `CLAUDE_CONFIG_DIR` |
| Codex | 0.180.0 | 0.180.0 | Hooks in `~/.codex/hooks.json` | `CODEX_HOME` |
| Mistral Vibe | 3.2.9 | 3.2.9 | Hooks at the end of `~/.vibe/hooks.toml` | `VIBE_HOME` |
| OpenCode | 1.16.2 | 1.16.2 | A plugin, `~/.config/opencode/plugins/pelote.js` | `OPENCODE_CONFIG_DIR` or `XDG_CONFIG_HOME` |

These tools change often. `connect` accepts a version newer than the last one tried, and says so: ask that tool a first question, to see that it still reports. After an update of a tool, run `connect` again to check: if the hooks are already there, it changes nothing in your settings.

If you use several folders, run it once for each. `--claude`, `--codex`, `--vibe` or `--opencode` limits it to one tool. `waiting`, the MCP server and `disconnect` then cover them all. In `waiting`, the line that starts with "Connected" names the tools and folders: Pelote knows nothing of the others. After you install another tool, run `connect` again. To keep work and personal apart, give each its own Pelote folder: set `PELOTE_HOME` before every Pelote command, and in the settings of its MCP server. Two Pelote folders cannot share one settings folder: `connect` refuses the second, and `waiting` and `disconnect` give the command to use when the settings of this terminal report to another one. Set the variables above too, or Pelote will keep saying that your usual settings report elsewhere. The next time you open Codex, it asks you to review the new hooks, and again if they change. Until you trust them, Codex reports nothing, and `waiting` says so. The first time you open OpenCode with a plugin, it may show an empty screen for a minute or two: it downloads a package of its own. Restart the sessions that were already open.

### Check your first question

In Claude Code, ask “Use AskUserQuestion to let me choose a cover color. Offer Blue and Green.” Leave the picker open. A question written in plain chat appears once the turn ends, under **Asked you in chat**.

Run `pelote waiting` in another terminal. Under **Needs your answer**, expect your project and `Answer a question in Claude Code.` With `--show-questions`, expect the question text instead. Pick a color in Claude Code and run `waiting` again. That row should be gone.

### First signal

Start `pelote waiting --watch`, then open a fresh agent session in a second terminal. Leave the choice open while you check Pelote.

| What you see | What to check |
| --- | --- |
| `has not reported since connect` | Check the settings folder next to the tool. In Codex CLI, open `/hooks` to review the hooks. Silence alone cannot tell you whether you approved them. Hooks turned off by the project or by your organization look the same. |
| `An event of ... cannot be read` | The tool sent something that Pelote does not know, often after an update of the tool. A wait may be missing: look in the tool. Update Pelote, then run `connect` again. The line goes away with the next wait of that tool that can be read. |
| `An event of ... was lost` | Pelote could not finish its note: a full disk, a Node.js that does not start, or a process stopped halfway. A wait may be missing: look in the tool, then run `connect` again. |
| `Last heard` but no question | The client has sent an event. In Vibe and OpenCode, plain chat is invisible. In Claude Code ask for `AskUserQuestion`. In Codex CLI, enter `/plan` and ask for `request_user_input`. |
| A wait remains after you reply | Check the session before acting again. Some approvals clear only at the end of the command or turn. [Limits by tool](#what-it-does) |

The last signal is historical. If you have several settings folders for one tool, each has its own time. Folders without a signal are marked separately. A short status line or JSON output never includes terminal labels.

### Which terminal?

`waiting` shows a label like `[pts/3]` or `[ttys001]` for the terminal of the process that reported the wait. Treat it as a hint. A shared server can serve several sessions, so check the request in your tool before answering. If two sessions in the same project share a terminal or a label is missing, check both sessions. Pelote never opens a tab. It reads these labels on demand, saves none and leaves them out of `--json` and MCP.

### From any folder

The installed command works everywhere. If you set `PELOTE_HOME`, save the full `waiting --watch` line that `connect` prints: it keeps the same Pelote folder when you open a new terminal.

Without installing, `npx --allow-git=all github:guillaumevele/pelote` stands for `pelote` in every command. It takes a few seconds more each time.

`pelote waiting --watch --bell` rings the bell of your terminal for a new wait that is still there after five seconds (once if several arrive together), and shows the count in its title. Waits that were already there and your lists stay silent. What you hear or see depends on the settings of the terminal. Approvals of Codex do not ring, because its own reviewer may handle them.

`pelote waiting --short` prints one line, such as `2 answers, 1 approval`. It has no project name. `1 to check` counts the lines under "No news", `Codex not heard` means that Pelote cannot be sure, and `Codex reports elsewhere` that its settings belong to another Pelote folder. It is empty only when nothing waits and every connected tool was heard. If you only use reports or lists, it says `Pelote: not connected` when nothing waits. For a script, `pelote waiting --json` prints the snapshot, and what it cannot hear on standard error. In `~/.tmux.conf`:

```
set -g status-right '#(pelote waiting --short || echo "Pelote: error")'
```

In Claude Code, call it from the script of your own [status line](https://code.claude.com/docs/en/statusline).

### Your other decisions, in the same list

An agent is not the only one that waits for you. `waiting` and the MCP server can also show the open GitHub issues that carry the label `needs-decision`, and the decisions of a file of your own:

For one repository, put its name in place of `OWNER/REPO`, and the same name in lower case, with hyphens, in place of `owner-repo`: `studio-site` for `studio/site`. `gh` asks GitHub with its own sign-in, and Pelote only reads what it prints. This one runs in the `mcp` folder of [a copy of the code](#from-a-copy-of-the-code), after `npm ci --ignore-scripts`.

```sh
REPO=OWNER/REPO
gh issue list --repo "$REPO" --label needs-decision --state open --limit 1000 \
  --json number,title,state,stateReason,labels |
  node from-issues.mjs owner-repo "$REPO" active --add
```

Later, in that same folder, to read all your imported repositories again:

```sh
node pelote.mjs refresh
```

To add a `pelote.v1` file, described in [Write your own snapshot](#write-your-own-snapshot), with `local` as its `source`:

```sh
pelote add /path/to/plan.json
```

`waiting` shows your agents first, then your lists:

```
Needs your answer
  website  Answer a question in Claude Code.  4 min ago

From your lists
  studio/site  Decide: #12 Which cover for the launch?  imported 2 h ago
```

**Only to take a list out:** give its repository or its file, such as `plan.json`. If two lists match, it asks for the address. Your own file stays:

```sh
pelote remove OWNER/REPO
```

- Everything live comes first: what waits, what went silent, every warning, and the tools that are connected. Your lists come last, under their own title, so a small window with `--watch` cuts them first. Its last line then counts what it hides, as `… more below: 12 from your lists`. In each group, the oldest is first.
- At most 1,000 open issues are read for one repository, here and by `refresh`: beyond that, the oldest are left out.
- An import is a photograph. Its line gives the time of the import, and stays until you run `refresh`. That command alone lets `gh` ask GitHub, when you run it: nothing refreshes by itself, and Pelote reads and stores no token. A repository that cannot be read is named, keeps its earlier import with its age, and does not stop the others.
- A file is read again each time, and never changed. If you add a link, it is followed again each time. A file added at two addresses is counted once, as long as both lead to it. Its line gives the date written in the file. Projects with the status `decision` are shown: each task that is `waiting`, or the next step when there is none.
- A list that cannot be read is named, and hides nothing else. The last line of `waiting` names every list, even one without a decision. `--short` counts them apart, as `2 answers, 1 imported`, and they never ring the bell.
- `disconnect` forgets every list. Your own files stay. The titles of imported issues are kept in `~/.pelote`, readable by you only.
- Through MCP, an agent can read them too, and may send them to its model provider.

### From a script, or another agent

A tool that Pelote does not hear can speak for itself, in one line. It works without `connect`. Below, `pelote` is the command [installed once](#install-the-command); `node /path/to/pelote/mcp/pelote.mjs` does the same:

```sh
id=$(pelote report --waiting "Which headline?" --project site --choice Short --choice Long)
```

Then ask the person, in your own way. After the answer, in the same shell or script:

```sh
pelote report --done "$id"
```

Until `--done`, and for an hour at most, the line is under "Needs your answer", as `Reported: Which headline? (Short / Long)`, and your other agents read it through MCP like any other wait.

- Pelote only shows the wait. It never sends the answer back: the script or the agent asks for it where it runs.
- `--waiting` is one line of up to 200 characters. A longer one is cut, and control characters become spaces.
- `--project` is a name of your choice. Without it, or with the name of the folder you are in, the report joins the project of that folder, under the name of that project, next to the waits of your tools.
- `--choice` is optional and may be repeated.
- The command prints 12 characters, the identifier for `--done`. It fails with status 1 when the note cannot be written or nothing is open under that identifier, and with status 2 when an option is wrong.
- A report that nobody closes goes to "No news" after an hour. The next `report --waiting` removes report files last modified more than 24 hours ago. In a shell script, `trap 'pelote report --done "$id"' EXIT` closes it if the script stops first.
- The text is kept because you wrote it in the command, whatever you chose with `--show-questions`. It is a small file in `~/.pelote/reports`, readable by you only: project, fingerprint of the folder or of the project name, date, text. `disconnect` erases them all.
- An agent that runs in a sandbox needs the right to write in `~/.pelote`.

To have an agent do it, add this to its instructions: "Before you wait for me, run `pelote report --waiting` with your question in a few words. When I have answered, run `pelote report --done` with the identifier it printed." Whether it does depends on the agent.

### What it does

`connect` puts a copy of its receiver in `~/.pelote`, so you can move this folder. After an update of Pelote, run `connect` again. If you use the MCP server, [remove it](#taking-it-out) and add it again after a move.

| In the tool | In Pelote |
| --- | --- |
| Any of them asks a question, Claude Code shows a plan or opens the form of an MCP server | `decision`: needs your answer |
| Any of them asks to run a command or edit a file, or a sandboxed command of Claude Code asks for the network | `active`, with a waiting agent: needs an approval |
| You answer, refuse, interrupt or close the session | The line goes away |
| A script or an agent runs [`pelote report`](#from-a-script-or-another-agent) | `decision`, until `--done`. After an hour without it, `idle` |
| You add [imported issues or a file](#your-other-decisions-in-the-same-list) | `decision`, "Imported at" or "File dated", until the next `refresh` or change of the file |
| Claude Code or OpenCode is killed before an answer, OpenCode is closed before an answer, or you interrupt Claude Code while a helper is asking | `idle`, "No news since" |
| Mistral Vibe is killed before an answer | The line goes away: a part of Vibe that is still running reports the end. If that part is killed too, `idle`, "No news since" |
| Codex is killed before an answer | The same, or the line stays: a Codex server shared by several terminals may still be running |

**What is kept.** One small file per open wait, in `~/.pelote`, readable by you only: tool, project folder name, time, kind of wait, process number and start time of the tool, and fingerprints of the session, the request, the project folder and the settings folder. It is removed when the wait ends. If the tool was killed, it stays under "No news" for at least a day. After that, the next event of any tool removes it. `disconnect` removes it at once. The note of an ended turn also holds the identifier of its session as the tool gives it, until the next event of that session or for about a day. Commands and conversations are never kept. The text of a question from your tools is kept until you answer only if you connect with `--show-questions`. The text of a report is always kept. Each run of `connect` sets that choice for every tool it finds, in the settings folders it follows at that moment, and leaves your other folders alone. When you turn it off or disconnect, the texts of that folder go at once. To change it, run `connect` again with or without the option: Pelote asks first. Pelote sends nothing itself. If you also use the MCP server, the client that calls it sees these lines, and so does its model provider.

Two projects of the same name get the start of their identifier, as in `site (0478)`. When several requests of one project wait together, `next` names them all, up to five, and the agents of the project list each one.

Until `disconnect` puts them back, `~/.pelote` also holds a full copy of your settings from before, with any key written in them. The copy is encoded, so you would not notice the key: never share that folder.

**What it cannot see.**

- A tool can change what it reports. When an event loses something that Pelote needs, such as its session or its folder, `waiting` says so. If a tool renames an event, or stops sending it, Pelote hears nothing and cannot know.
- Hooks turned off in the settings of one project, or by your organization, are not noticed.
- Two computers that share one settings file, through synchronized dotfiles for example, cannot both be connected: the last `connect` wins, and `waiting` on the other one says that the settings moved. Keep that file apart on one of them.
- Only OpenCode reports the moment you approve. In the others, a long command stays under "Needs an approval" until it ends. `waiting` says so once, under the list, and the MCP server on each line.
- When Claude Code or Codex ends a turn, Pelote looks for a question mark in the last paragraph, or just before a final list of choices, outside code and links. With one, the project appears under **Asked you in chat**. Without one, it appears in the `Finished` line, which never rings and is not counted. The message itself is not kept, unless you chose `--show-questions`: then the sentence that ends with that question mark is, up to 200 characters. Pelote guesses where a sentence starts, so a few words before it may be kept too. A request without a question mark is missed, and a rhetorical question is listed. Vibe and OpenCode do not report this. An empty list means that nothing was reported, not that every agent is done. That is why it says when each tool was last heard. A tool you did not open is silent too.
- Codex can let its own reviewer answer a request. Its hooks do not say so, and an approval may then be listed for a moment, or stay until the command ends, with nothing for you to do.
- When you approve a command in Mistral Vibe, then interrupt it while it runs, the line stays until your next message or the end of the session: Vibe reports nothing at that moment.
- When you refuse a tool of an MCP server in Codex, the line stays until Codex ends its turn: no hook says it earlier.
- With its default settings, Codex asks questions that Pelote can see only in Plan mode.
- In [T3 Code](https://github.com/pingdotgg/t3code) on Linux, I saw waits from Claude Code and approvals from Codex. Codex questions did not appear. Review the Codex hooks in a terminal first because T3 Code does not show the trust prompt. I have only tested this combination on Linux.
- Codex does not report the choice of a plan, or a question it asks without waiting for the answer.
- The network request of a sandboxed command shows up after about six seconds, and only while you are not typing. Claude Code does not say which command or helper it is for. So it stays until the whole group of commands ends, and it is not added while another wait of the same session is open.
- A project is the folder that holds `.git`. Without a repository, it is the folder where the tool is working at that moment, so one project may appear under two names.
- Two identical requests open at the same time in one terminal count as one. For two questions of Claude Code, that means the same words, the same title and the same choices.
- Mistral Vibe says that it asks, not that you answered. The line goes away at the next step of the agent, after every command of the same group has ended. If you interrupt a command that you had approved, the line stays until your next message, or until you close Vibe. Vibe never gives the text of a question to a hook, so `--show-questions` changes nothing for it.
- When `OPENCODE_CONFIG_DIR` leads to another folder, OpenCode also loads the plugin of its usual folder. The wait is then noted by both, but the usual one leaves out the text of a question, which may be for another Pelote.
- Gemini CLI says when it asks for an approval, but its [documented hooks](https://geminicli.com/docs/hooks/reference/) have no event for a refusal, nor for a question. A line could stay for no reason, so Pelote does not listen to it.
- Grok Build has hooks for an approval, but no real session has been tried with Pelote yet. Grok and Cursor also run the hooks of Claude Code: Pelote ignores those, so that they are not taken for it.
- Gemini CLI, Grok Build and Cursor can read Pelote through MCP, and can use [`pelote report`](#from-a-script-or-another-agent).
- Usage, tasks and machines are empty: hooks do not report them.
- Cloud sessions do not run the hooks of your computer.
- Real sessions have been tried on macOS and on Ubuntu 24.04 under WSL 2 with Claude Code 2.1.358, Codex 0.180.0, Mistral Vibe 3.2.9 and OpenCode 1.16.2. The newcomer test uses a local script as the model to exercise a question and an approval in each client, plus refusals and interruptions in Vibe and OpenCode. Other Linux systems are only covered by the tests with made-up clients.

### Taking it out

Run `disconnect` before you go back to an older Claude Code. If the settings have not changed since `connect`, `disconnect` restores the same bytes. If they have, it removes only its own lines and keeps your changes. It also finds its lines when `~/.pelote` was deleted, or when the settings it follows at that moment have moved. Without `~/.pelote`, it only looks in the settings folders it follows at that moment: run it once for each.

When connected settings move (a renamed folder, a link that is new or replaced), Pelote does not guess which settings are which. `waiting` and `connect` say so: run `disconnect`, which leaves every connected folder and erases your lists and reports, then `connect` again in each. If the old settings cannot be found, `disconnect` leaves your copy from before in `~/.pelote`, prints its address and never deletes it. It may hold a key: delete it yourself when you no longer need it. If another file has taken the place of the connected one, `disconnect` leaves it alone and says so, and hooks that moved away are never heard for a profile you connect there later. If you copy a connected settings folder to make another profile, run `disconnect`, then `connect` in each. Codex keeps its own note of the hooks you trusted in `config.toml`, which has no effect once they are gone.

In the settings of Claude Code and Codex, Pelote refuses comments, repeated keys, incomplete JSON, an invisible mark at the start of the file (BOM), numbers with more than 15 digits and exponents that would overflow or risk losing precision. It also leaves a file that you made read-only. Otherwise it rewrites the file, which can change its spacing. If nobody changed the settings after `connect`, `disconnect` restores the original file byte for byte. After other edits, removing Pelote may also remove empty hook lists. In `hooks.toml` of Vibe, comments and your own hooks are fine, and stay as they are. A list written as `hooks = [...]` is refused, and so is an entry of Pelote whose `command` line was changed by hand, or to which a line was added: Pelote then changes nothing and says which entries to take out. Do not edit the entries of Pelote: a new value on one of its own lines may be put back without a word. `pelote.js` of OpenCode is written by Pelote alone: `connect` and `disconnect` replace or delete it whole, and leave a file of that name that is yours. When `disconnect` leaves a file as it is, it prints where it put a readable copy of your settings from before `connect`. Correct the file, then run `disconnect` again. If another program saves the file while Pelote prepares its change, that program wins and Pelote asks you to run the command again. It looks one last time just before it writes, but a save in that same instant could still be lost: do not edit these settings while the command runs.

`disconnect` does not touch the MCP server, which you added yourself. Remove it with the command of your client:

```sh
claude mcp remove --scope user pelote
```

For the others, `codex mcp remove pelote`, `grok mcp remove pelote` or `vibe mcp remove pelote`.

If you added `pelote-issues`, remove it the same way. Remove the command with `npm uninstall -g pelote`. The usage figures of `pelote_limits` are in `~/.cache/pelote` (or `$XDG_CACHE_HOME/pelote`), which you can delete.

## Add it to a client

The terminal list works without MCP. To let a client read your list, run the [setup and sample check](#try-it) first. The client can share results with its model provider. These commands run in the `mcp` folder of [a copy of the code](#from-a-copy-of-the-code), after `npm ci --ignore-scripts`: the installed command does not hold the server's packages.

Claude Code

```sh
claude mcp add --scope user pelote -- node "$(pwd)/server.mjs"
```

Codex

```sh
codex mcp add pelote -- node "$(pwd)/server.mjs"
```

Grok Build

```sh
grok mcp add pelote -- node "$(pwd)/server.mjs"
```

Mistral Vibe

```sh
vibe mcp add pelote --transport stdio --command node --arg "$(pwd)/server.mjs"
```

### Which project is waiting for me?

With no options the server reads your connected tools, reports and lists. On a fresh setup, before you first connect a tool, send a report or add a list, it reads `demo.json`. Closing a report with `--done` removes only that report. Other waits and imported decisions stay visible. If there is nothing else to show, the local list stays empty. Removing the last imported list can bring back the examples if no tool is connected and there is no reports folder.

Use `--live` for your own projects or `--demo` for sample projects. In every mode, even with `--demo`, asking `pelote_limits` can read real plan usage and your clients may contact their providers. To try the examples without starting the server, run `pelote demo`.

A snapshot passed to the server replaces your live sessions. To see both, [add it to the list](#your-other-decisions-in-the-same-list).

You can [import GitHub issues](#import-github-issues) labeled `needs-decision` or [write a snapshot](#write-your-own-snapshot). The issue titles are saved locally. Each line shows the import time. For issues added to the list, run `node pelote.mjs refresh` in the same folder to update them. For a standalone snapshot, import again. See the [guide for agents](../AGENTS.md) for reading rules.

### JSON configuration

If your client reads an `mcpServers` block, replace the example path with your own. To use a single snapshot, add `"--snapshot", "/path/to/snapshot.json"` after the script in `args`.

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

Then ask your agent: "Which project is waiting for my decision, and what should I look at?" With `--demo`, the answer is the lighthouse shot at 00:01.

## Tools

| Tool | Example | Returns |
| --- | --- | --- |
| `pelote_list_projects` | `{}` | Identifier, name, status, phase and next step |
| `pelote_get_project` | `{"id":"video"}` | One complete project |
| `pelote_list_tasks` | `{"id":"podcast","status":"blocked"}` | Tasks grouped by project |
| `pelote_usage` | `{"id":"video","provider":"Mistral"}` | Input, output and total tokens over 24 hours |
| `pelote_limits` | `{"provider":"Mistral"}` | Share of each plan used, with its reset time |

To find everything that waits for you, call `pelote_list_projects` without a status: `{"status":"decision"}` leaves out approvals and waits without news. When Pelote cannot hear a connected client, the answer says so in `notes`: an empty list then proves nothing. `connected` names the tools it was connected to, with the number of settings folders. If your agent had to ask you before calling Pelote, the answer leaves that request out: you have just approved it. If another session of the same process is asking for the same call at that moment, its request may be left out instead. `waiting` still lists it until the call ends. Pelote recognizes it by its tool, its arguments and the client that started the server. If two of them look alike, or if `ps` does not work, both stay.

Every snapshot result repeats the schema, the source and the snapshot date. An unknown identifier returns an error. An empty usage list means "absent or unknown" and gives `total: null`. Only an explicit measurement can be zero.

The `pelote://contract` resource describes the statuses and how to read them. The `pelote_handoff` prompt prepares a handoff limited to one project.

## Plan limits

Ask your agent “Which of my AI plans has room left?” The automated tests run on Linux and macOS. So far, readings with real accounts have only been checked on macOS.

| Provider | Read from | What you get |
| --- | --- | --- |
| Claude | Claude Code | 5-hour session and week |
| OpenAI | Codex | The windows of your plan |
| Google | Antigravity (`agy`) | 5 hours and week |
| Grok | Grok Build | Week or month |
| Mistral | Vibe | Month |

`pelote_limits` runs [limits.py](limits.py) with Python 3, on macOS or Linux. You can also run it alone: `python3 limits.py`.

| Client | Where the number comes from |
| --- | --- |
| `claude` | `claude -p "/usage"`, without your hooks or a saved session. It follows `CLAUDE_CONFIG_DIR` when you have several accounts. |
| `codex` | The rate limits of `codex app-server` |
| `agy` | `agy usage --json` |
| `grok` | The `/usage` screen |
| `vibe` | The `/usage` screen, once Vibe is connected to a Mistral account |

Each row has a `state`: `measured`, `sign_in`, `missing` or `unknown`. A failed sign-in may appear as `sign_in` or `unknown`. Only `measured` has limits. `used` is the percentage already used, rounded down, so 0 may mean a little, and `resets` is a UTC date.

The script itself reads no token and sends no prompt to a model: each client answers with the sign-in it already has. Results stay in `~/.cache/pelote` (or `$XDG_CACHE_HOME/pelote`), readable by you only, for ten minutes. When a client does not answer in time, its last measure stands in for up to six hours, with its own date in `at`. `--fresh` never does that. They are kept apart for each `CLAUDE_CONFIG_DIR` and `CODEX_HOME`. After switching accounts in the same folder, run `python3 limits.py --fresh`. The cache exists because opening five clients takes about twenty seconds. Grok and Vibe are opened for a few seconds, so each new reading may add an empty session to their own history. These screens belong to their makers: after an update, a row may become `unknown` until the reader is fixed.

Grok may ask once whether you trust the empty folder Pelote opens it in. Pelote never answers for you. If Grok stays `unknown`, open it there once and accept:

```sh
(d="${XDG_CACHE_HOME:-$HOME/.cache}/pelote/empty"; mkdir -p "$d" && cd "$d" && grok)
```

[diagnostic.mjs](diagnostic.mjs) is optional. Run by hand, it looks in the settings of Codex, Claude Code, Vibe and Gemini CLI to tell whether Pelote is declared there, and runs each tool with `--version` to put it next to the last version tried. It prints only that. It follows `CLAUDE_CONFIG_DIR`. Outside macOS it answers `unknown` for Claude Code and Gemini CLI, because it reads their settings with a tool of macOS. Ask them directly: `claude mcp list` or `gemini mcp list`. It only looks for the name `pelote`, not `pelote-issues`.

## Import GitHub issues

[from-issues.mjs](from-issues.mjs) turns an issue export into a snapshot. It imports one repository as a task list and keeps only the number, the title and a status, worked out from the state and the closing reason. Put the `needs-decision` label on an open issue that waits for you: the project moves to `decision`, and its next step names the first five of these issues and counts the others. `--limit 100` takes the 100 most recent issues: raise it if an older one waits for you. Without the label, the project keeps the status you type (`active` below). It needs the packages (`npm ci --ignore-scripts`). With the GitHub CLI signed in, replace `OWNER/REPO` and `owner-repo`:

Put the repository to import in place of `OWNER/REPO`, and its name in lower case with hyphens in place of `owner-repo`:

```sh
REPO=OWNER/REPO
gh issue list --repo "$REPO" --state all --limit 100 \
  --json number,title,state,stateReason,labels |
  node from-issues.mjs owner-repo "$REPO" active --save &&
node check.mjs pelote-import.json
```

`owner-repo` stands for the repository name in lower case, with one hyphen in place of each group of other signs: `Studio/Demo.App` becomes `studio-demo-app`, and `studio/.github` becomes `studio-github`.

Then point your client at the file. In Claude Code:

```sh
claude mcp add --scope user pelote-issues -- node "$(pwd)/server.mjs" --snapshot "$(pwd)/pelote-import.json" --repo "$REPO"
```

The name `pelote-issues` keeps it apart from `pelote`, which reads your live sessions. Another client takes the same options after `server.mjs`. With `--repo`, the server refuses a file that names another repository. It compares names only: an export carries no proof of where it came from.

The import never overwrites a file. To refresh, rename the old one, for example `pelote-import-old.json`, and import again. The next question reads the new file. Git ignores both names here, because the titles may be private. To have these decisions next to your live sessions instead, use [`--add`](#your-other-decisions-in-the-same-list).

## Write your own snapshot

Copy the structure of [demo.json](demo.json) into a file outside this repository. Write the whole file, then rename it into place. The next call reads it again.

- A regular UTF-8 file of at most 2,000,000 bytes.
- Every `pelote.v1` key is required. Extra or duplicate keys are refused. `source` is `demo` or `local`. The date is UTC with milliseconds, such as `2026-03-10T12:15:00.000Z`.
- Project status: `decision`, `active`, `idle`. Agent status: `active`, `waiting`, `idle`.
- A project identifier uses lower case letters and digits, with single hyphens between them, such as `studio-site`. Project identifiers are unique. Inside a project, the names of agents, providers and machines are unique too.
- Task status: `todo`, `active`, `blocked`, `done`, `review`, `waiting`, `interrupted`, `stopped`, `answered`, `researching`.
- Use `null` for an unknown phase, next step, agent task or CPU/GPU value. CPU and GPU go from 0 to 100.

If a file is refused, `node check.mjs /path/to/snapshot.json` names the first field to fix. It names no field for a repeated key, a file that is too large, a symbolic link or a text that is not UTF-8.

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
