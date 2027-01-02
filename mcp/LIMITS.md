# Limits and rare cases

The [guide](README.md) has what you need every day. This page says what Pelote cannot see, and what it does when something unusual happens.

- [What Pelote cannot see](#what-pelote-cannot-see) and [when a tool stops before an answer](#when-a-tool-stops-before-an-answer)
- [The page](#the-page), [several settings folders](#several-settings-folders), [terminal labels](#terminal-labels), [going to a session](#going-to-a-session)
- [Your lists](#your-lists), [reports](#reports), [choices](#choices)
- [What is kept](#what-is-kept), [settings files](#settings-files)
- [The MCP server](#the-mcp-server), [plan limits](#plan-limits)

## What Pelote cannot see

**In any tool**

- A tool can change what it reports. When an event loses something that Pelote needs, such as its session or its folder, `waiting` says so. If a tool renames an event, or stops sending it, Pelote hears nothing and cannot know.
- Hooks turned off in the settings of one project, or by your organization, are not noticed.
- Only OpenCode reports the moment you approve. In the others, a long command stays under "Needs an approval" until it ends. `waiting` says so once, under the list, and the MCP server on each line.
- A tool you did not open is silent too. Cloud sessions do not run the hooks of your computer.
- An agent that runs on another computer through SSH, or in a container, is not followed: it normally uses the settings and the home folder of that place, and this Pelote is not connected there.
- After an update of Pelote, your tools keep the hooks of the version before until you run `connect` again.
- A click on a notification does not open the agent.
- A project is the folder that holds `.git`. Without a repository, it is the folder where the tool is working at that moment, so one project may appear under two names.
- Two identical requests open at the same time in one terminal count as one. For two questions of Claude Code, that means the same words, the same title and the same choices.
- Usage, tasks and machines are empty: hooks do not report them.

**A question in plain chat**

- When Claude Code or Codex ends a turn, Pelote looks for a question mark in the last paragraph, or just before a final list of choices, outside code and links. With one, the project appears under **Asked you in chat**. Without one, it appears in the `Turn ended` line, which never rings and is not counted.
- A question is missed when another paragraph follows it, such as "I will wait for your answer."
- A request without a question mark is missed, and a rhetorical question, or one that the agent answered itself, is listed. The page says so on the line.
- The message itself is not kept, unless you chose `--show-questions`: then the sentence that ends with that question mark is, up to 200 characters. Pelote guesses where a sentence starts, so a few words before it may be kept too.
- Vibe and OpenCode do not report this.

**Claude Code**

- The network request of a sandboxed command shows up after about six seconds, and only while you are not typing. Claude Code does not say which command or helper it is for. So it stays until the whole group of commands ends, and it is not added while another wait of the same session is open.

**Codex**

- It can let its own reviewer answer a request. Its hooks do not say so, and an approval may then be listed for a moment, or stay until the command ends, with nothing for you to do.
- With its default settings, it asks questions that Pelote can see only in Plan mode.
- If its `config.toml` already holds hooks, Codex may warn that it loads them from two files. Pelote only writes `hooks.json`.
- It does not report the choice of a plan, or a question it asks without waiting for the answer.
- When you refuse a tool of an MCP server, the line stays until Codex ends its turn: no hook says it earlier.

**Mistral Vibe**

- It says that it asks, not that you answered. The line goes away at the next step of the agent, after every command of the same group has ended.
- If you interrupt a command that you had approved, the line stays until your next message, or until you close Vibe: it reports nothing at that moment.
- It never gives the text of a question to a hook, so `--show-questions` changes nothing for it.

**OpenCode**

- When `OPENCODE_CONFIG_DIR` leads to another folder, OpenCode also loads the plugin of its usual folder. The wait is then noted by both, but the usual one leaves out the text of a question, which may be for another Pelote.

**Other tools**

- In [T3 Code](https://github.com/pingdotgg/t3code) on Linux, I saw waits from Claude Code and approvals from Codex. Codex questions did not appear. Review the Codex hooks in a terminal first because T3 Code does not show the trust prompt. I have only tested this combination on Linux.
- Gemini CLI says when it asks for an approval, but its [documented hooks](https://geminicli.com/docs/hooks/reference/) have no event for a refusal, nor for a question. A line could stay for no reason, so Pelote does not listen to it.
- Grok Build has hooks for an approval, but no real session has been tried with Pelote yet. Grok and Cursor also run the hooks of Claude Code: Pelote ignores those, so that they are not taken for it.
- Gemini CLI, Grok Build and Cursor can read Pelote through MCP, and can use [`pelote report`](README.md#from-a-script-or-another-agent).

**What was tried**

- Real sessions have been tried on Ubuntu 24.04 under WSL 2 with Claude Code 2.1.358, Codex 0.180.0, Mistral Vibe 3.2.10 and OpenCode 1.19.6, and on macOS with the same versions.
- The newcomer test uses a local script as the model to exercise a question and an approval in each client, plus refusals and interruptions in Vibe and OpenCode.
- Other Linux systems are only covered by the tests with made-up clients.

## When a tool stops before an answer

| What happened | In Pelote |
| --- | --- |
| Claude Code or OpenCode is killed, OpenCode is closed, or you interrupt Claude Code while a helper is asking | `idle`, "No news since" |
| Mistral Vibe is killed | The line goes away: a part of Vibe that is still running reports the end. If that part is killed too, `idle`, "No news since" |
| Codex is killed | The same, or the line stays: a Codex server shared by several terminals may still be running |

## The page

`pelote open` reads the `.jsonl` files under `~/.claude/projects`, `~/.config/claude/projects` and `~/.codex/sessions`, or under `CLAUDE_CONFIG_DIR` and `CODEX_HOME`.

- The latest 400 session files are opened and the others are counted: older projects or sessions may be missing, and the page then says so.
- Sessions in the cloud, on another computer or in other tools are not seen.
- A command that Claude Code runs itself, like `/model`, starts no turn.
- A helper that Codex starts has its own file, and its minutes go to the session that started it.
- The 24 hours are cut in slices of ten minutes, so up to the first ten minutes may be left out. A very large day is read in part, and the page then says "at least".
- Each settings folder is heard on its own: the page names those that are not.
- A decision from a list is shown apart with its date, and is not counted as a wait.
- Your browser is started with another address, which works once and for one minute: other people on this computer can see how programs are started.

## Several settings folders

- Run `connect` once for each, with the variable of the tool set. Each has its own time in `Last heard`, and folders without a signal are marked separately.
- To keep work and personal apart, give each its own Pelote folder: set `PELOTE_HOME` before every Pelote command, and in the settings of its MCP server. Set the variables of the tools too, or Pelote will keep saying that your usual settings report elsewhere.
- Two computers that share one settings file, through synchronized dotfiles for example, cannot both be connected: the last `connect` wins, and `waiting` on the other one says that the settings moved. Keep that file apart on one of them.
- Two Pelote folders cannot share one settings folder: `connect` refuses the second. `waiting` and `disconnect` give the command to use when the settings of this terminal report to another one.
- If you copy a connected settings folder to make another profile, run `disconnect`, then `connect` in each.

## Terminal labels

- A shared server can serve several sessions. If two sessions in the same project share a terminal or a label is missing, check both sessions.
- Pelote never opens a tab because of a label. It reads them on demand, saves none and leaves them out of `--short`, `--json` and MCP.

## Going to a session

- `pelote next` works in tmux only. For Terminal, iTerm2, Ghostty, an editor or the app of a tool, it says what it knows of the place, and you go there yourself.
- It goes to a pane only if the process that reported the wait still runs with the same start time, was started in that pane, and its tool is in front there. A tool that you suspended with Ctrl-Z is not in front.
- It knows the pane, not the question: answer what you read on the screen. If you already approved an action, the line may still be there ([why](#what-pelote-cannot-see)), and `next` may take you to a session that needs nothing.
- It sees the tmux server of this terminal only. A tmux inside another one, or started with `-L` or `-S`, is another server.
- **Codex** runs one server for all its windows, and the note does not say which window asks. Pelote names the tmux panes where a Codex is in front, and you choose, even if there is only one. The same goes for OpenCode when you start it with `serve`, and for a Codex or an OpenCode whose command line cannot be read.
- If two terminals show the same tmux session, tmux chooses which one moves: the one used last.
- Lists, reports of a script, choices of [`pelote ask`](#choices), ended turns and lines under "No news" are never a place to go to. You make a choice on the page of `pelote open`.
- On Linux, a correction of the clock may change the start time that the system gives. Pelote then opens nothing.
- Tried with tmux 3.4 on Linux, with Claude Code 2.1.358, Codex 0.180.0, Mistral Vibe 3.2.10 and OpenCode 1.19.6. Tried with tmux 3.8b on macOS 27, with Claude Code 2.1.358, Codex 0.180.0 and Mistral Vibe 3.2.9. Not yet tried there with OpenCode.

## Your lists

- Everything live comes first: what waits, what went silent, every warning, and the tools that are connected. Your lists come last, so a small window with `--watch` cuts them first. Its last line then counts what it hides, as `… more below: 12 from your lists`. In each group, the oldest is first.
- **Imported issues.** At most 1,000 open issues are read for one repository, here and by `refresh`: beyond that, the oldest are left out. Each line gives the time of the import, and stays until you run `refresh`. That command alone lets `gh` ask GitHub, when you run it. Pelote reads and stores no token. A repository that cannot be read is named, keeps its earlier import with its age, and does not stop the others. The titles are kept in `~/.pelote`, readable by you only.
- **Your file.** Its line gives the date written in the file. If you add a link, it is followed again each time. A file added at two addresses is counted once, as long as both lead to it. Projects with the status `decision` are shown: each task that is `waiting`, or the next step when there is none.
- A list that cannot be read is named, and hides nothing else. The last line of `waiting` names every list, even one without a decision. `--short` counts them apart, as `2 answers, 1 imported`, and they never ring the bell.
- If two lists match the name you give to `remove`, it asks for the address.
- `disconnect` forgets every list. Your own files stay.

## Reports

- A text over 200 characters is cut, and control characters become spaces.
- Without `--project`, or with the name of the folder you are in, the report joins the project of that folder, under the name of that project, next to the waits of your tools.
- `report --waiting` prints 12 characters, the identifier for `--done`. The command fails with status 1 when the note cannot be written or nothing is open under that identifier, and with status 2 when an option is wrong.
- The next `report --waiting` removes report files last modified more than 24 hours ago.
- A report is a small file in `~/.pelote/reports`, readable by you only: project, fingerprint of the folder or of the project name, date, text. `--done` removes only that report, and `disconnect` erases them all.

## Choices

What `pelote ask` accepts, and what it does in rare cases.

- **Pelote never answers for you, but another program could.** A program that runs under your account can act as you: it can read the address of the page in your terminal or in `~/.pelote-open.log`, drive your browser, or write in `~/.pelote/asks`. Pelote cannot tell it from you. No command and no MCP tool answers, and `ask` never prints the address. To publish, pay or delete, rely on the approval of your tool.
- An image is shown and kept as it is, with what the file holds besides the picture, such as the place or the camera of a photo. It stays on this computer, and its copy is erased with the question.
- A question has up to 300 characters, its context 400, a text 2,000 characters and 40 lines, a comment 1,000. An image has up to 10 MB and 50 million points. Twenty questions may be open at the same time, and Pelote keeps 200 MB of images in all, with those of the answers that nobody read yet. Nothing is cut: beyond that, `ask` refuses and says why, and the page says how many characters to take out of a comment before it can go. The description of an image has up to 200 characters. Two agents that ask at the very same instant may pass the last two limits by one question.
- SVG, GIF, and PNG or WebP files that move are refused: an SVG can hold a program, and an animation is not one image.
- Signs that hide or turn text are taken out. A control character becomes a space.
- A question never changes. If its words or its list of choices were changed on the disk after the page showed them, the page refuses the click and shows it again. The answer holds what was on the screen at the click, with the fingerprint of the image.
- "None of these" can be sent even when an image cannot be shown. Like a letter, it ends the question: what the agent proposes next is a new one.
- The first click that is saved is the only one, with two tabs, two windows or two `pelote open`. The others are told that it was too late.
- If an agent is killed at the very moment it takes the answer, nobody can know whether it had the time to show it. The next `--wait` says `already_read` when its time is over, and that the answer may be lost: ask again. It is never given twice. If nothing of the answer could be printed, it is put back. If a part was printed, it is not given again.
- If the disk is full, the page says that the answer was not saved, and keeps your choice and your comment on the screen.
- After an update from 1.4 or earlier, close the `pelote open` that still runs, and start it again. Its page shows no choice. A newer `open` takes over its notifications and says so, and `ask` tells the agent when only the old one is open. With `--no-notify`, neither can see the old one.
- When Pelote starts again, its address changes, and so does its page: open the new one. Questions and answers are still there.
- A question without an answer, and an answer that nobody read, go away after 24 hours. What was read is erased at once. An empty folder stays for a day, only to say "already read".
- `ask` says when no running Pelote is found. "It may be closed" means that no page asked for news in the last minute: a page in a tab that your browser put to sleep looks the same. A Pelote that stopped less than half a minute ago, or was killed, can still be taken for a running one.
- `pelote demo --ask` asks a real question in the same way, and uses the page that is already open, if there is one. It waits for ten minutes. Its question goes away when it ends, answered or not.
- Everything is in `~/.pelote/asks`, readable by you only. Your other agents see the question through MCP, never its identifier. `disconnect` erases it all.

## What is kept

- The file of an open wait holds the tool, the project folder name, the time, the kind of wait, the process number and start time of the tool, and fingerprints of the session, the request, the project folder and the settings folder.
- It is removed when the wait ends. If the tool was killed, it stays under "No news" for at least a day. After that, the next event of any tool removes it. `disconnect` removes it at once.
- **For another program that watches `~/.pelote/waits`.** The file of a wait disappears when the wait ends: that is, when the tool reports the end, which is often later than your yes. Only OpenCode reports the yes itself ([by tool](#what-pelote-cannot-see)). The file keeps its name until then, `TOOL-SESSION-HELPER-REQUEST.json`, so the name that goes away says which request ended, even with several in one session. `SESSION` is the first 12 characters of the SHA-256 of the `folder` field, a line break and the session identifier of the tool. Look at `at` too: the same request, made again later, has the same name. Two identical requests open at once in one terminal have one file. For Codex, two questions with the same words are identical, even with other choices. Ignore a name that does not end with `.json`: it is a file being written. A file can also change without an end, and its `kind` is `turn` when it is only the note of an ended turn. If the tool was killed, the file stays, as said above. Only read this folder.
- The note of an ended turn also holds the identifier of its session as the tool gives it and, with `--show-questions`, the question it ended with. It stays until the next event of that session, such as your next message or its end: in a session that you leave open, that can be days. If the tool was killed, the next event of any tool removes it after a day. To erase the texts at once, run `pelote connect` without `--show-questions`.
- Each run of `connect` sets the choice about question text for every tool it finds, in the settings folders it follows at that moment, and leaves your other folders alone. When you turn it off or disconnect, the texts of that folder go at once.
- While `pelote open` runs, and once you have connected a tool, added a list, or used `pelote report` or `pelote ask`, `notifier.json` holds its process number, its start time and what this version can notify, so that only one Pelote notifies. It goes when `open` stops. If this folder is read-only, two of them both notify.
- For the same reason as above, each `pelote open` keeps a small file, `open-XXXXXXXX.json`: when its page last asked for news, and nothing else. It holds no address. `pelote setup` keeps `setup.json`: the list of the files that it added.
- Two projects of the same name get the start of their identifier, as in `site (0478)`. When several requests of one project wait together, `next` names them all, up to five, and the agents of the project list each one.

## What setup adds

- Codex shows its model the name of a skill, and not its description, since 0.176. So the name says when to use it. Whether an agent thinks of it by itself depends on the agent: name Pelote in your request if it does not.
- Claude Code first asks you whether it may use the skill. The skill then allows `pelote ask` for that turn only: if you write something before you have chosen, Claude Code may ask you once more. If your organization only accepts its own permission rules, Claude Code ignores this and asks you each time.
- In Codex, the skill waits once, for an hour at most, and reads the command that still runs. With Codex 0.180, an answer given after 130 seconds took two permissions, one to ask and one to wait. If you close Codex, or if the hour is over, it asks you again.
- Codex offers to remember your answer. That is your own rule, in the folder of Codex: `pelote disconnect` does not take it out. `setup` adds none: with a rule, each `pelote ask` would start your shell outside the sandbox, without a question, and the shell first loads the file that `BASH_ENV` names. If that file is in your project, an agent could change it, then have it run there. Codex 0.180 also loads that file outside its sandbox when it starts, and Claude Code 2.1 before each command that it runs, even `ls`, with or without Pelote: do not let `BASH_ENV` name a file of a project.
- The command starts with `/usr/bin/env -i`, so that `PATH`, `NODE_OPTIONS` and the other variables do not reach Pelote, and names Node.js and Pelote by their whole address. `setup` refuses a copy of `npx` or of the code, a Node.js that npm installed for one folder, and what is in the project of the current folder, which an agent could change: Pelote, Node.js, or the folder of `PELOTE_HOME`. It also refuses an address with a quote, a star or another sign that means something in a permission.
- It protects nothing if the agent can write where Pelote or Node.js is installed.
- `PELOTE_HOME` is the one that was set when you ran `setup`. After a move of Node.js or of Pelote, the agent says that the command is not found: run `setup` again. With a version manager such as nvm, this is after each change of version.
- The oldest versions that `setup` accepts are those of `connect`. They are the ones that were tried: older ones may know skills too, but nobody checked.
- `~/.agents/skills` does not move with `CODEX_HOME`: other tools that read this folder see the skill too.
- After an update of Pelote, `setup` shows what changed and asks again. It leaves alone a file that you changed: move it away to get a new one. `disconnect` leaves it too, and says where it is.
- It follows `CLAUDE_CONFIG_DIR`. Run it once for each folder: `disconnect` finds them all from the list that it keeps, `setup.json` in the Pelote folder. If that folder holds a file of this name that Pelote did not write, `setup` changes nothing and `disconnect` leaves it.
- It keeps the real address of each skill. If a link of yours leads elsewhere later, `disconnect` still takes out the first file. If you moved the folder itself, it says which file it no longer finds: delete that one yourself.
- With two Pelote folders, each `disconnect` takes out its own skills. Both use the same file for Codex: it is of the last `setup`.

## Settings files

**What `connect` refuses, and what it rewrites**

- In the settings of Claude Code and Codex, Pelote refuses comments, repeated keys, incomplete JSON, an invisible mark at the start of the file (BOM), numbers with more than 15 digits and exponents that would overflow or risk losing precision. It also leaves a file that you made read-only. Otherwise it rewrites the file, which can change its spacing.
- In `hooks.toml` of Vibe, comments and your own hooks are fine, and stay as they are. Vibe reads nothing of a damaged file, so Pelote refuses it and gives the line to correct. If it is damaged after `connect`, `pelote waiting` gives the line, and the page of `pelote open` says that waits may be missing. It does not see every mistake, such as a key written twice. A list written as `hooks = [...]` is refused, and so is an entry of Pelote whose `command` line was changed by hand, or to which a line was added: Pelote then changes nothing and says which entries to take out. Do not edit the entries of Pelote: a new value on one of its own lines may be put back without a word.
- `pelote.js` of OpenCode is written by Pelote alone: `connect` and `disconnect` replace or delete it whole, and leave a file of that name that is yours.
- If another program saves the file while Pelote prepares its change, that program wins and Pelote asks you to run the command again. It looks one last time just before it writes, but a save in that same instant could still be lost: do not edit these settings while the command runs.

**What `disconnect` leaves**

- If nobody changed the settings after `connect`, it restores the original file byte for byte. After other edits, removing Pelote may also remove empty hook lists.
- When it leaves a file as it is, it prints where it put a readable copy of your settings from before `connect`. Correct the file, then run `disconnect` again.
- It also finds its lines when `~/.pelote` was deleted, or when the settings it follows at that moment have moved. Without `~/.pelote`, it only looks in the settings folders it follows at that moment: run it once for each.
- Codex keeps its own note of the hooks you trusted in `config.toml`, which has no effect once they are gone.

**Settings that moved**

- When connected settings move (a renamed folder, a link that is new or replaced), Pelote does not guess which settings are which. `waiting` and `connect` say so: run `disconnect`, which leaves every connected folder and erases your lists, reports and choices, then `connect` again in each.
- If the old settings cannot be found, `disconnect` leaves your copy from before in `~/.pelote`, prints its address and never deletes it. It may hold a key: delete it yourself when you no longer need it.
- If another file has taken the place of the connected one, `disconnect` leaves it alone and says so, and hooks that moved away are never heard for a profile you connect there later.

## The MCP server

- **When the examples come back.** Without options, the server reads `demo.json` only until you connect a tool, send a report, ask for a choice or add a list. After that, a list with nothing to show stays empty. Removing the last imported list can bring back the examples if no tool is connected and there is no folder of reports or choices.
- **Its own request.** If your agent had to ask you before calling Pelote, the answer leaves that request out: you have just approved it. If another session of the same process is asking for the same call at that moment, its request may be left out instead. `waiting` still lists it until the call ends. Pelote recognizes it by its tool, its arguments and the client that started the server. If two of them look alike, or if `ps` does not work, both stay.
- **Is it declared?** [diagnostic.mjs](diagnostic.mjs) is optional. Run by hand, it looks in the settings of Codex, Claude Code, Vibe and Gemini CLI to tell whether Pelote is declared there, and runs each tool with `--version` to put it next to the last version tried. It prints only that. It follows `CLAUDE_CONFIG_DIR`. Outside macOS it answers `unknown` for Claude Code and Gemini CLI, because it reads their settings with a tool of macOS. Ask them directly: `claude mcp list` or `gemini mcp list`. It only looks for the name `pelote`, not `pelote-issues`.

## Plan limits

- The automated tests run on Linux and macOS. So far, readings with real accounts have only been checked on macOS.
- A failed sign-in may appear as `sign_in` or `unknown`. These screens belong to their makers: after an update, a row may become `unknown` until the reader is fixed.
- Results stay in `~/.cache/pelote` (or `$XDG_CACHE_HOME/pelote`), readable by you only, for ten minutes. When a client does not answer in time, its last measure stands in for up to six hours, with its own date in `at`. `--fresh` never does that.
- With several accounts, the reading follows `CLAUDE_CONFIG_DIR`. Results are kept apart for each `CLAUDE_CONFIG_DIR` and `CODEX_HOME`. After switching accounts in the same folder, run `python3 limits.py --fresh` in the `mcp` folder of [a copy of the code](README.md#from-a-copy-of-the-code).
- Grok and Vibe are opened for a few seconds, so each new reading may add an empty session to their own history.
- Grok may ask once whether you trust the empty folder Pelote opens it in. Pelote never answers for you. If Grok stays `unknown`, open it there once and accept:

```sh
(d="${XDG_CACHE_HOME:-$HOME/.cache}/pelote/empty"; mkdir -p "$d" && cd "$d" && grok)
```
