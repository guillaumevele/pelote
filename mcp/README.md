# The Pelote guide

The `pelote` command shows which coding agent waits for you, in your browser or in a terminal. The MCP server is optional: it lets an agent read the same list. Rare cases are in [Limits](LIMITS.md).

- Start: [install](#install-the-command), [the page](#the-app-in-your-browser), [set up your agent](#for-your-agents), [connect your tools](#connect-your-tools), [first signal](#first-signal)
- The list: [in a terminal](#from-any-folder), [in a status bar](extras/README.md), [GitHub issues and your own file](#your-other-decisions-in-the-same-list), [from a script](#from-a-script-or-another-agent)
- Choices: [an agent shows you images or texts, and you choose one](#ask-the-person-to-choose)
- Know what it does: [what is kept, what it cannot see](#what-it-does), [leave Pelote](#taking-it-out)
- MCP: [add it to a client](#add-it-to-a-client), [tools](#tools), [plan limits](#plan-limits), [snapshots](#write-your-own-snapshot)

## Install the command

You need macOS or Linux, and Node.js 20.19 or later.

```sh
npm install -g pelote-cli@1.6.0
```

On npm, the package is named `pelote-cli`, and the command `pelote`. If you installed Pelote from GitHub, first remove that copy with `npm uninstall -g pelote`: your connected tools stay as they are.

If npm is not allowed to write (`EACCES`), do not use `sudo`. Install it in a folder of yours, and start it by its address, here and wherever this guide says `pelote`:

```sh
npm install -g pelote-cli@1.6.0 --prefix ~/.local
~/.local/bin/pelote demo --ask
```

The line names one version: nothing changes until you run it with another one. To update, run the line of the [latest version](https://github.com/guillaumevele/pelote#connect-your-own-agents), then `pelote setup` again if you used it, and `pelote connect` if your tools are connected, with `--show-questions` if you use it. If `pelote open` still runs, close it and start it again: it keeps the page of the version before. Until you connect again, the hooks stay those of the version before, and both `pelote waiting` and `pelote open` say so, with the command to run. [What changed](../CHANGELOG.md)

Without installing, start a command with `cd && npx pelote-cli@latest` in the place of `pelote`. It takes a few seconds more each time. Keep the `cd`, which goes to your home folder: `npx` obeys the folder it starts in, and a project that you do not trust could make it run another program. The installed command does not have this problem. If something comes before `pelote`, such as `nohup` or `PELOTE_HOME=...`, put it after the `&&`, as in [this line](#without-a-terminal). From your home folder, give `add` the full address of its file, and `report` the name of the project with `--project`.

Never use `sudo` with `pelote connect`. If you did with an earlier version, give the files back to yourself: `sudo chown -R "$(id -un)" ~/.pelote`, and the same for each settings file that `connect` names. Then run `pelote connect` again.

### From a copy of the code

You can also keep a copy of the code. In its `mcp` folder, `node pelote.mjs` does the same as `pelote`, without any package to install, except `setup`, which needs the installed command. `connect` prints the full line that works from any folder: keep the copy in place.

```sh
git clone --depth 1 --branch v1.6.0 https://github.com/guillaumevele/pelote.git &&
  cd pelote/mcp &&
  node pelote.mjs connect
```

## The app in your browser

```sh
pelote open
```

It prints an address, opens it, and runs until you press Ctrl C. `--no-browser` only prints the address, `--port N` picks the port, and `--no-notify` turns off the [notifications](#notifications). It uses the interface of the [demo](https://guillaumevele.github.io/pelote/) with your own sessions, and leaves out every part that has no real source here.

- **What it reads.** The session files of Claude Code and Codex, and the folders you connected. It keeps dates, folders and the end of turns in memory. The text goes through memory while a line is parsed, and is neither kept, shown nor written. It does not read the sessions of Mistral Vibe and OpenCode: once connected, their projects appear only while they wait for you. Questions are shown only if you connected with `--show-questions`. What a [`pelote report`](#from-a-script-or-another-agent) says, and the decisions of the lists you added, are always shown. So are the questions of [`pelote ask`](#ask-the-person-to-choose), with their images.
- **What a state means.** "Active": something was written in the last five minutes, and the turn is not over. "Turn ended": the file says so. "Unknown": everything else, because a silent session may be working, blocked or closed. Only `connect` tells who waits for you, and the page names the settings folders it does not hear.
- **What the minutes mean.** A minute counts when a session wrote something in it. It is not the time you worked, nor the time an agent thought.
- **What it writes.** Nothing in your sessions or your settings. In `~/.pelote`, it saves the choice that you click for [`pelote ask`](#ask-the-person-to-choose), and never answers for you. It erases the questions older than a day. Once something can wait, it also notes its own process number there, so that only one Pelote notifies. [What another program could do](LIMITS.md#choices)
- **Who can open it.** Only this computer: it listens on `127.0.0.1`. The address holds a key that changes at each start, and other sites are refused.

[Which files, how many, and what may be missing](LIMITS.md#the-page)

### Notifications

While `pelote open` runs, your computer shows a notification when a new wait lasts. It comes from the command in your terminal, so the page may be closed. It needs [connected tools](#connect-your-tools), or a script that uses [`pelote report`](#from-a-script-or-another-agent) or [`pelote ask`](#ask-the-person-to-choose). To check that yours can be seen:

```sh
pelote notify
```

| The wait | The notification comes |
| --- | --- |
| A question, a form or a plan, a `pelote report`, a `pelote ask`, or an approval in OpenCode | After about five seconds |
| An approval in Claude Code | Once Claude Code says that its prompt is still on the screen, after about seven seconds. None for a command that you already approved. |
| An approval in Codex or Mistral Vibe | After thirty seconds, once. They do not say when you answered, so it only says that they asked. None if the main settings of Codex give approvals to its own reviewer. |

- **What it says.** The project, the tool and the kind of wait, or only how many when several arrive together. Never the text of a question, even with `--show-questions`. The name of the project may then be seen on your lock screen, as your system decides. A question in chat is a guess, and the words say so.
- **What sends none.** Waits that were there before `open`, your lists, and a turn that only ended.
- **On macOS** it uses `osascript`, so it comes under the name Script Editor. Nothing shows? Look for that name in System Settings, Notifications, and check your Focus. macOS does not tell Pelote whether it was shown.
- **On Linux** it uses `notify-send`, from the package `libnotify-bin` on Debian and Ubuntu. Without it, `open` says so when it starts.
- It does not open the agent when you click it, and it does not go to your phone. If you run `open` twice, only one sends them, and the other one says so.

### Without a terminal

Notifications stop when `pelote open` stops. This line starts it in the background. It goes on when you close the terminal, until you log out or restart:

```sh
(umask 077; nohup pelote open > ~/.pelote-open.log 2>&1 &)
```

Without installing:

```sh
(umask 077; cd && nohup npx pelote-cli@latest open > ~/.pelote-open.log 2>&1 &)
```

The file holds the address of the page. To stop it:

```sh
pkill -f "pelote open$"
```

## Connect your tools

```sh
pelote connect
```

It shows what it would change, and asks first. To read each question in Pelote too, use `pelote connect --show-questions`. A later `connect` without the option turns it off for the settings folders it updates. [What is kept, and who can read it](#what-it-does)

`connect` looks for four tools on your PATH, and follows the variable that moves the settings of each. Pelote may start in a project that you do not know: it never runs a program from a relative folder of PATH, nor from a `node_modules/.bin`, and a tool found only there counts as missing.

| Tool | From version | Last tried | What `connect` writes | Follows |
| --- | --- | --- | --- | --- |
| Claude Code | 2.1.335 | 2.1.358 | Hooks in `~/.claude/settings.json` | `CLAUDE_CONFIG_DIR` |
| Codex | 0.180.0 | 0.180.0 | Hooks in `~/.codex/hooks.json` | `CODEX_HOME` |
| Mistral Vibe | 3.2.9 | 3.2.10 | Hooks at the end of `~/.vibe/hooks.toml` | `VIBE_HOME` |
| OpenCode | 1.16.2 | 1.19.6 | A plugin, `~/.config/opencode/plugins/pelote.js` | `OPENCODE_CONFIG_DIR` or `XDG_CONFIG_HOME` |

These tools change often. `connect` accepts a version newer than the last one tried, and says so: ask that tool a first question, to see that it still reports. After an update of a tool, run `connect` again to check: if the hooks are already there, it changes nothing in your settings.

- `--claude`, `--codex`, `--vibe` or `--opencode` limits it to one tool. After you install another tool, run `connect` again.
- Close the sessions that were already open, and open them again: until then, they are not followed.
- Codex asks you to review the new hooks the next time you open it, and again if they change. Until you trust them, it reports nothing, and `waiting` says so.
- The first time you open OpenCode with a plugin, it may show an empty screen for a minute or two: it downloads a package of its own.
- If you use several settings folders, run `connect` once for each. `waiting`, the MCP server and `disconnect` then cover them all. [Several folders, or work and personal apart](LIMITS.md#several-settings-folders)

### Check your first question

In Claude Code, ask “Use AskUserQuestion to let me choose a cover color. Offer Blue and Green.” Leave the picker open. In another terminal, run:

```sh
pelote waiting
```

Under **Needs your answer**, expect your project and `Answer a question in Claude Code.`, or the question text with `--show-questions`. Pick a color in Claude Code and run `waiting` again: the row should be gone. A question written in plain chat appears once the turn ends, under **Asked you in chat**.

### First signal

Nothing there? Start `pelote waiting --watch`, then open a fresh agent session in a second terminal. Leave the choice open while you check Pelote.

| What you see | What to check |
| --- | --- |
| `has not reported since connect` | Check the settings folder next to the tool. In Codex CLI, open `/hooks` to review the hooks. Silence alone cannot tell you whether you approved them. Hooks turned off by the project or by your organization look the same. |
| `An event of ... cannot be read` | The tool sent something that Pelote does not know, often after an update of the tool. A wait may be missing: look in the tool. Update Pelote, then run `connect` again. The line goes away with the next wait of that tool that can be read. |
| `An event of ... was lost` | Pelote could not finish its note: a full disk, a Node.js that does not start, or a process stopped halfway. A wait may be missing: look in the tool, then run `connect` again. |
| `Last heard` but no question | The client has sent an event. In Vibe and OpenCode, plain chat is invisible. In Claude Code ask for `AskUserQuestion`. In Codex CLI, enter `/plan` and ask for `request_user_input`. |
| A wait remains after you reply | Check the session before acting again. Some approvals clear only at the end of the command or turn. [Limits by tool](LIMITS.md#what-pelote-cannot-see) |

The line that starts with "Connected" names the tools and folders: Pelote knows nothing of the others. `Last heard` is the past: it does not prove that the tool is heard now.

### From any folder

| Command | What it does |
| --- | --- |
| `pelote waiting` | Prints the list once |
| `pelote waiting --watch` | Keeps it open |
| `pelote waiting --watch --bell` | Rings the bell of your terminal for a new wait that lasts, at the same moments as a [notification](#notifications), once if several arrive together, and shows the count in its title. Waits that were already there and your lists stay silent. What you hear or see depends on the settings of the terminal. |
| `pelote waiting --short` | One line, for [tmux, the macOS menu bar or Waybar](extras/README.md), or the script of your [Claude Code status line](https://code.claude.com/docs/en/statusline) |
| `pelote waiting --json` | The snapshot, for a script. What Pelote cannot hear goes to standard error. |

If you set `PELOTE_HOME`, save the full `waiting --watch` line that `connect` prints: it keeps the same Pelote folder when you open a new terminal.

### Go to the next one, in tmux

```sh
pelote next
```

It shows the pane of the session that has waited longest. To do the same with a key, here the tmux prefix then `N`, add this to `~/.tmux.conf`, then run `tmux source-file ~/.tmux.conf`:

```tmux
bind-key N run-shell 'pelote next'
```

With the key, you can press it again from a session that waits: it goes to the one after it. tmux must find the [installed command](#install-the-command): if it says `returned 127`, write its full address there.

Pelote only changes what tmux shows. It never types, answers or approves. If it is not sure where the next session is, it opens nothing, lists the sessions with the place to look, and gives a line for each pane you can choose, such as `pelote next %5`. That is always so for Codex, which does not say which of its windows asks. With the key, tmux shows that list over the pane: press `q` to close it. Outside tmux, it opens nothing and gives the line to attach. [What it checks, and what it cannot do](LIMITS.md#going-to-a-session)

### Which terminal?

`waiting` shows a label like `[pts/3]` or `[ttys001]` for the terminal of the process that reported the wait. Treat it as a hint, and check the request in your tool before answering. [When it can be wrong or missing](LIMITS.md#terminal-labels)

## Your other decisions, in the same list

An agent is not the only one that waits for you. `waiting` and the MCP server can also show the open GitHub issues that carry the label `needs-decision`, and the decisions of a file of your own. They come last, under their own title:

```
Needs your answer
  website  Answer a question in Claude Code.  4 min ago

From your lists
  studio/site  Decide: #12 Which cover for the launch?  imported 2 h ago
```

**GitHub issues.** In the `mcp` folder of [a copy of the code](#from-a-copy-of-the-code), after `npm ci --ignore-scripts`, put your repository in place of `OWNER/REPO`, and [its name in lower case, with hyphens](#import-github-issues), in place of `owner-repo`: `studio-site` for `studio/site`. `gh` asks GitHub with its own sign-in, and Pelote only reads what it prints.

```sh
REPO=OWNER/REPO
gh issue list --repo "$REPO" --label needs-decision --state open --limit 1000 \
  --json number,title,state,stateReason,labels |
  node from-issues.mjs owner-repo "$REPO" active --add
```

An import is a photograph: nothing refreshes by itself. Later, in that same folder, read all your imported repositories again:

```sh
node pelote.mjs refresh
```

**Your own file.** Write a [`pelote.v1` file](#write-your-own-snapshot) with `local` as its `source`. It is read again each time, and never changed.

```sh
pelote add /path/to/plan.json
```

**To take a list out,** give its repository or its file, such as `plan.json`. Your own file stays:

```sh
pelote remove OWNER/REPO
```

Through MCP, an agent can read these lists too, and may send them to its model provider. [Order, age and lists that cannot be read](LIMITS.md#your-lists)

## From a script, or another agent

A tool that Pelote does not hear can speak for itself, in one line. It works without `connect`.

```sh
id=$(pelote report --waiting "Which headline?" --project site --choice Short --choice Long)
```

Then ask the person, in your own way. After the answer, in the same shell or script:

```sh
pelote report --done "$id"
```

Until `--done`, and for an hour at most, the line is under "Needs your answer", as `Reported: Which headline? (Short / Long)`. It then goes to "No news". Your other agents read it through MCP like any other wait.

- `report` only shows the wait, and never sends an answer back: the script or the agent asks for it where it runs. To get back a click, use [`pelote ask`](#ask-the-person-to-choose).
- `--waiting` is one line of up to 200 characters. `--project` is a name of your choice, and `--choice` may be repeated. Both are optional.
- The text is always kept in `~/.pelote/reports`, whatever you chose with `--show-questions`.
- In a shell script, `trap 'pelote report --done "$id"' EXIT` closes it if the script stops first.
- An agent that runs in a sandbox needs the right to write in `~/.pelote/reports`, and nowhere else in Pelote. Make that folder once with `(umask 077; mkdir -p ~/.pelote/reports)`. Never give it the whole of `~/.pelote`: your hooks run from there, outside the sandbox.

To have an agent do it, add this to its instructions: "Before you wait for me, run `pelote report --waiting` with your question in a few words. When I have answered, run `pelote report --done` with the identifier it printed." Whether it does depends on the agent. [Exit codes, long texts and old reports](LIMITS.md#reports)

## Ask the person to choose

An agent or a script shows 2 to 4 images or texts, and gets back the one that the person clicked and sent. It works without `connect`.

```sh
pelote ask "Which cover?" --context "The page is ready, only its cover is missing." --image blue.png --alt "A blue sea at night" --image green.png --alt "A green hill at noon"
```

To see one without an agent, run `pelote demo --ask`: three covers, and your answer in the terminal.

It prints an identifier, alone on its standard output. If no Pelote runs, or if its page seems closed, it says so on standard error, with the command for the person. The choices are on the page of `pelote open`, side by side, with a button to enlarge each image, "None of these" and a place for a comment, and a [notification](#notifications) says that they wait. `--text 'Some words'` shows a text in place of an image: keep the single quotes, or the shell changes signs such as `$`, and write an apostrophe inside them as `'\''`. `--alt`, just after an image, says in one short sentence what it shows, for a person who cannot see it. `--context` is optional: it is shown under the question, as the words of the agent. Then, with that identifier:

```sh
pelote ask --wait IDENTIFIER
```

It waits for 90 seconds at most, or for `--timeout SECONDS`, up to 3600, and prints one line of JSON.

| `status` | What it means | Ends with |
| --- | --- | --- |
| `answered` | `option` is the letter, `A` for the first choice that you gave. `image` or `text` says what it was, `sha256` is the fingerprint of the image that was shown, and `comment` holds the words of the person. When `option` is `none`, the person wants none of them: there is no `image` nor `text`. | 0 |
| `waiting` | **No answer yet. This is not a yes.** Run the same line again: nothing is lost. | 3 |
| `already_read` | An agent took the answer before, and it is given only once. If that agent was killed at that moment, the answer may be lost: ask again. | 4 |
| `unknown` | No question has this identifier, or it is over | 4 |

An error prints no JSON, and ends with 1, or with 2 when an option is wrong.

With `npx`, the line starts from your home folder: give the full address of each image. The question is then under the name of that folder, and not under your project. For your agents, better [install the command](#install-the-command).

### For your agents

```sh
pelote setup
```

It teaches Claude Code and Codex to use `pelote ask`, in all your projects. It shows each file, line by line, and asks before it writes. Add `--claude` or `--codex` for one of them. Run it from the [installed command](#install-the-command): your agents get the address of that copy.

| Tool | What it adds | What happens then |
| --- | --- | --- |
| Claude Code | A [skill](https://code.claude.com/docs/en/skills), `~/.claude/skills/let-user-choose-between-images-or-texts/SKILL.md` | Claude Code asks you whether it may use the skill. While Claude follows it, `pelote ask` runs without asking you |
| Codex | The same [skill](https://developers.openai.com/codex/skills), in `~/.agents/skills` | Codex asks you each time it runs `pelote ask`, which has to write outside its sandbox: once to show the choice, and once to wait for your answer, for an hour at most |

- **No file of yours is changed**: neither your settings, nor a `CLAUDE.md` or an `AGENTS.md`. A file of the same name that Pelote did not write, or that you changed, is never replaced nor erased.
- **Nothing else is allowed.** Not `pelote open`, `connect` nor `setup`, nor a command that is joined to `pelote ask`. But `pelote ask` itself can show you any PNG, JPEG or WebP image that your account can read.
- **In Codex, better say yes each time.** If you choose “don't ask again”, Codex writes a rule of its own, which `pelote disconnect` does not take out. Your shell then starts outside the sandbox without a question, and first loads the file that `BASH_ENV` names, which an agent may have changed. [Details](LIMITS.md#what-setup-adds)
- **Another `pelote` in a project is not used.** The skill holds one long command: the whole address of Node.js and of this Pelote, which starts without any variable of the project. [Its limits](LIMITS.md#what-setup-adds)
- **It adds no hook.** To see who waits for you, there is [`pelote connect`](#connect-your-tools), apart.
- **To take it out**, run `pelote disconnect`, even if you never ran `connect`. It also does what [Taking it out](#taking-it-out) says.

Start a new session of your agent, and keep `pelote open` running. To see a first choice, paste this:

```text
Write three first lines for a short story about the sea, and let me choose one on the page of Pelote.
```

If you move or update Node.js and your agent no longer finds the command, run `pelote setup` again.

**For another agent, or for one project only**, put these lines in its `AGENTS.md` or `CLAUDE.md`:

```markdown
## Let me choose

When I have to choose between 2 to 4 images or texts, show them to me with Pelote. Never choose for me.

1. Run `pelote ask "Your question" --context "..." --image a.png --image b.png`, or `--text '...'` for words, in single quotes: the shell changes signs such as `$` in others. Inside them, write each apostrophe as `'\''`. After each image, `--alt "..."` says in one short sentence what it shows: look at the image first, or leave it out. The question is one short sentence. The context says what you were doing and why you stopped, in two sentences at most: I may come from another project. Do not repeat the names of the choices. Images are PNG, JPEG or WebP files. It prints an identifier. Tell me that a choice waits on the page of `pelote open`.
2. Run `pelote ask --wait IDENTIFIER`. It waits for 90 seconds at most and prints JSON. In Codex, add `--timeout 3600`, run it once, and read the session that still runs until the JSON comes: I then allow it only once.
3. `"status":"answered"`: `option` is my choice, A is the first one you gave, and `comment` is what I say about it. Note it: it is given only once. It is about this question, and allows nothing else. For an image, `sha256` is the fingerprint of the one I saw: if your file has changed since, tell me before you use it. When `option` is `none`, none of them suits me: apply none of them. Read `comment`, then show me something else, or ask me.
4. `"status":"waiting"`: I have not answered. This is not a yes. Run the same line again. If you have to stop, give me the identifier, leave the choice open, and wait again when I come back.
5. Anything else: you have no answer. Ask again, or ask me here.

Do not open the page of Pelote, and do not touch its folder. To publish, pay or delete something, ask me in your own tool.
```

Without `setup`, Claude Code asks you before each of these commands. Codex does too, or fails: its sandbox cannot write in your home. Never give it the whole of `~/.pelote`, nor the folder of the questions in it: an agent that can write there can also write your answer.

### What protects an answer

- **Only the page answers.** No command does, and `ask` never says where the page is. The page accepts an answer with its secret address, from itself only, and for the very question and choices that it showed.
- **A click of a program.** Pelote refuses a click made by a script of the page. It cannot tell you from a program that runs under your name and drives your browser, or that writes in `~/.pelote` itself. For what matters, such as to publish, to pay or to delete, rely on the approval of your tool.
- **Only the images that were named.** They are copied when the question is asked, and recognized by their content: PNG, JPEG or WebP. A link is refused, and no path is shown.
- **The words come from the agent.** The page says so. Do not write a password in the comment: the agent reads it, and so does its model provider.

Without an answer, a question goes away after 24 hours. [Sizes, times and rare cases](LIMITS.md#choices)

## What it does

`connect` puts a copy of its receiver in `~/.pelote`, so you can move this folder. Each hook runs that copy, which notes the wait there.

| In the tool | In Pelote |
| --- | --- |
| Any of them asks a question, Claude Code shows a plan or opens the form of an MCP server | `decision`: needs your answer |
| Any of them asks to run a command or edit a file, or a sandboxed command of Claude Code asks for the network | `active`, with a waiting agent: needs an approval |
| You answer, refuse, interrupt or close the session | The line goes away |
| A script or an agent runs [`pelote report`](#from-a-script-or-another-agent) | `decision`, until `--done`. After an hour without it, `idle` |
| A script or an agent runs [`pelote ask`](#ask-the-person-to-choose) | `decision`, until you click or for a day |
| You add [imported issues or a file](#your-other-decisions-in-the-same-list) | `decision`, "Imported at" or "File dated", until the next `refresh` or change of the file |
| Claude Code is killed, or OpenCode is closed or killed, before an answer | `idle`, "No news since". [Codex and Mistral Vibe differ](LIMITS.md#when-a-tool-stops-before-an-answer) |

**What is kept.** One small file per open wait, in `~/.pelote`, readable by you only: tool, project folder name, time, kind of wait, process, and fingerprints of the session, the request and the folders. It is removed when the wait ends. Commands and conversations are never kept. The text of a question is kept until you answer, only with `--show-questions`: in a session that you leave open, that can be days. To change that choice, run `connect` again with or without the option: Pelote asks first, and when you turn it off, the texts go at once. [Every field, and for how long](LIMITS.md#what-is-kept)

**Never share `~/.pelote`.** Until `disconnect` puts them back, it also holds a full copy of your settings from before, with any key written in them. The copy is encoded, so you would not notice the key.

**Who can read it.** Pelote sends nothing itself. If you also use the MCP server, the client that calls it sees these lines, and so does its model provider.

**What it cannot see.** An empty list means that nothing was reported, not that every agent is done. That is why it says when each tool was last heard. The limits you will meet most:

- Only OpenCode reports the moment you approve. In the others, a long command stays under "Needs an approval" until it ends.
- Codex can let its own reviewer answer a request: an approval may then be listed with nothing for you to do. With its default settings, its questions are seen only in Plan mode.
- A question in plain chat is a guess, from a question mark in the last paragraph of a turn or just before its final list of choices. Vibe and OpenCode do not report it. It can miss a question when more text follows it. Without one, the agent appears in the `Turn ended` line, which is not counted.
- Cloud sessions do not run the hooks of your computer, and Pelote listens to no other tool than these four.

[Every known limit, by tool](LIMITS.md#what-pelote-cannot-see)

## Taking it out

This takes Pelote out of every connected folder, puts the settings back, removes the files that `setup` added, and erases your lists, your reports and the questions of `pelote ask`. Do it before you uninstall the command, or go back to an older Claude Code.

```sh
pelote disconnect
```

If the settings have not changed since `connect`, it restores the same bytes. If they have, it removes only its own lines and keeps your changes. When it is not sure, it leaves the file as it is, says why, and prints where it put your settings from before. That copy may hold a key: delete it when you no longer need it. [Settings that moved, changed or cannot be read](LIMITS.md#settings-files)

If it asks you to correct something, do it and run it again. Then remove the command, with `npm uninstall -g pelote-cli pelote`: the second name is the copy installed from GitHub, if there is one. The usage figures of `pelote_limits` stay in `~/.cache/pelote` (or `$XDG_CACHE_HOME/pelote`), which you can delete.

`disconnect` does not touch the MCP server, which you added yourself. Remove it with the command of your client, and `pelote-issues` the same way if you added it:

```sh
claude mcp remove --scope user pelote
```

For the others, `codex mcp remove pelote`, `grok mcp remove pelote` or `vibe mcp remove pelote`.

## Add it to a client

The MCP server is read-only, over standard input and output (stdio). It listens on no port. Its project tools read local files at each call and contact no service. The client that starts it may pass results to a model, so only add lists, reports and snapshots whose every field is meant for that client.

The installed command does not hold the server's packages: use [a copy of the code](#from-a-copy-of-the-code), and run this in its `mcp` folder first. The last line opens a test client on the sample data.

```sh
npm ci --ignore-scripts
node check.mjs
```

Then, in the same folder, for Claude Code:

```sh
claude mcp add --scope user pelote -- node "$(pwd)/server.mjs"
```

Codex:

```sh
codex mcp add pelote -- node "$(pwd)/server.mjs"
```

Grok Build:

```sh
grok mcp add pelote -- node "$(pwd)/server.mjs"
```

Mistral Vibe:

```sh
vibe mcp add pelote --transport stdio --command node --arg "$(pwd)/server.mjs"
```

If you move the folder, [remove the server](#taking-it-out) and add it again.

### JSON configuration

If your client reads an `mcpServers` block, replace the example path with your own. The options below go after the script in `args`, such as `"--snapshot", "/path/to/snapshot.json"`.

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

### Which project is waiting for me?

Ask your agent: "Which project is waiting for my decision, and what should I look at?" What it reads depends on the options after `server.mjs`:

| Option | What the server reads |
| --- | --- |
| None | Your connected tools, reports and lists. On a fresh setup, the sample projects of `demo.json`. |
| `--live` | Your own projects only |
| `--demo` | The sample projects only. The answer to the question above is the lighthouse shot at 00:01. |
| `--snapshot /path/to/snapshot.json` | That file, in place of your live sessions. To see both, [add it to the list](#your-other-decisions-in-the-same-list). |

In every mode, even with `--demo`, asking `pelote_limits` can read real plan usage. `pelote demo` prints the examples without any server. The [guide for agents](../AGENTS.md) has the reading rules. [When the examples come back](LIMITS.md#the-mcp-server)

## Tools

| Tool | Example | Returns |
| --- | --- | --- |
| `pelote_list_projects` | `{}` | Identifier, name, status, phase and next step |
| `pelote_get_project` | `{"id":"video"}` | One complete project |
| `pelote_list_tasks` | `{"id":"podcast","status":"blocked"}` | Tasks grouped by project |
| `pelote_usage` | `{"id":"video","provider":"Mistral"}` | Input, output and total tokens over 24 hours |
| `pelote_limits` | `{"provider":"Mistral"}` | Share of each plan used, with its reset time |

- To find everything that waits for you, call `pelote_list_projects` without a status: `{"status":"decision"}` leaves out approvals and waits without news.
- When Pelote cannot hear a connected client, the answer says so in `notes`: an empty list then proves nothing. `connected` names the tools it was connected to, with the number of settings folders.
- Every snapshot result repeats the schema, the source and the snapshot date. An unknown identifier returns an error.
- An empty usage list means "absent or unknown" and gives `total: null`. Only an explicit measurement can be zero. Live sessions have no usage, tasks or machines: hooks do not report them.
- If your agent had to ask you before calling Pelote, the answer [leaves that request out](LIMITS.md#the-mcp-server).

The `pelote://contract` resource describes the statuses and how to read them. The `pelote_handoff` prompt prepares a handoff limited to one project.

## Plan limits

Ask your agent “Which of my AI plans has room left?” `pelote_limits` runs [limits.py](limits.py) with Python 3, on macOS or Linux. You can also run it alone, with `python3 limits.py` in the `mcp` folder of [a copy of the code](#from-a-copy-of-the-code): the installed command does not hold it.

| Provider | Client | Where the number comes from | What you get |
| --- | --- | --- | --- |
| Claude | Claude Code | `claude -p "/usage"`, without your hooks or a saved session | 5-hour session and week |
| OpenAI | Codex | The rate limits of `codex app-server` | The windows of your plan |
| Google | Antigravity (`agy`) | `agy usage --json` | 5 hours and week |
| Grok | Grok Build | The `/usage` screen | Week or month |
| Mistral | Vibe | The `/usage` screen, once Vibe is connected to a Mistral account | Month |

The script reads no token and sends no prompt to a model: each client answers with the sign-in it already has, and may contact its own provider. Each row has a `state`: `measured`, `sign_in`, `missing` or `unknown`. Only `measured` has limits. `used` is the percentage already used, rounded down, so 0 may mean a little, and `resets` is a UTC date.

Results are used again for ten minutes: opening five clients takes about twenty seconds. In that same folder, `python3 limits.py --fresh` asks again, for example after you switch accounts. [Old measures, several accounts, and a Grok row that stays `unknown`](LIMITS.md#plan-limits)

## Import GitHub issues

[from-issues.mjs](from-issues.mjs) can also write one repository to a file that a server reads alone. To see its decisions next to your live sessions instead, use [`--add`](#your-other-decisions-in-the-same-list). The file keeps only the number, the title and a status, worked out from the state and the closing reason. In the `mcp` folder, with the packages installed and the GitHub CLI signed in:

```sh
REPO=OWNER/REPO
gh issue list --repo "$REPO" --state all --limit 100 \
  --json number,title,state,stateReason,labels |
  node from-issues.mjs owner-repo "$REPO" active --save &&
node check.mjs pelote-import.json
```

- `owner-repo` is the repository name in lower case, with one hyphen in place of each group of other signs: `Studio/Demo.App` becomes `studio-demo-app`, and `studio/.github` becomes `studio-github`.
- Put the `needs-decision` label on an open issue that waits for you: the project moves to `decision`, and its next step names the first five of these issues and counts the others. Without the label, the project keeps the status you type (`active` above).
- `--limit 100` takes the 100 most recent issues: raise it if an older one waits for you.

Then point your client at the file. In Claude Code:

```sh
claude mcp add --scope user pelote-issues -- node "$(pwd)/server.mjs" --snapshot "$(pwd)/pelote-import.json" --repo "$REPO"
```

The name `pelote-issues` keeps it apart from `pelote`, which reads your live sessions. Another client takes the same options after `server.mjs`. With `--repo`, the server refuses a file that names another repository. It compares names only: an export carries no proof of where it came from.

The import never overwrites a file. To refresh, rename the old one, for example `pelote-import-old.json`, and import again. The next question reads the new file. Git ignores both names here, because the titles may be private.

## Write your own snapshot

Copy the structure of [demo.json](demo.json) into a file outside this repository. Write the whole file, then rename it into place. The next call reads it again.

- A regular UTF-8 file of at most 2,000,000 bytes.
- Every `pelote.v1` key is required. Extra or duplicate keys are refused. `source` is `demo` or `local`. The date is UTC with milliseconds, such as `2026-03-10T12:15:00.000Z`.
- Project status: `decision`, `active`, `idle`. Agent status: `active`, `waiting`, `idle`.
- A project identifier uses lower case letters and digits, with single hyphens between them, such as `studio-site`. Project identifiers are unique. Inside a project, the names of agents, providers and machines are unique too.
- Task status: `todo`, `active`, `blocked`, `done`, `review`, `waiting`, `interrupted`, `stopped`, `answered`, `researching`.
- Use `null` for an unknown phase, next step, agent task or CPU/GPU value. CPU and GPU go from 0 to 100.

If a file is refused, `pelote add` names the first field to fix among those it shows. In a copy of the code, after `npm ci --ignore-scripts`, `node check.mjs /path/to/snapshot.json` checks every field. It names no field for a repeated key, a file that is too large, a symbolic link or a text that is not UTF-8.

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

## Try it

To check a change, in this folder, with Node.js 20.19 or later and Python 3:

```sh
npm ci --ignore-scripts
npm test
node check.mjs
```

The tests start a real server process with the official client and temporary made-up snapshots. The connection is tested in a temporary home, never on your settings.
