<h1 align="center">
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="assets/readme/banner-phone-dark.webp">
<source media="(max-width: 600px)" srcset="assets/readme/banner-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="assets/readme/banner-dark.webp">
<img src="assets/readme/banner-light.webp" width="100%" alt="Pelote. See which agent is waiting for you. Beside it, a piece of the app: Waiting for you. pottery-shop, approval needed, for 6 min, answer in Codex. harbor-map, a question, Blue or green for the ferry lines?, for 14 min, answer in Claude Code.">
</picture>
</h1>

**An agent asked you something in a window you are not looking at.** It has stopped, and you do not know. Pelote puts your Claude Code and Codex projects on one page and shows which ones wait for you.

```sh
npx --allow-git=all github:guillaumevele/pelote open
```

Nothing to set up to see your projects. To see who is waiting, [connect your agents](#connect-your-own-agents) once. macOS or Linux, with Git and Node.js 20.19 or later. npm 12 refuses packages from GitHub unless you allow them: the option does it for this command only.

<sub>The pictures show made-up projects, with question text turned on. It is off by default.</sub>

## How a wait reaches you

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="assets/readme/trip-phone-dark.webp">
<source media="(max-width: 600px)" srcset="assets/readme/trip-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="assets/readme/trip-dark.webp">
<img src="assets/readme/trip-light.webp" width="100%" alt="Four steps. 1, your agent asks. 2, a small file lands on your computer. 3, Pelote shows it. 4, you answer in the agent.">
</picture>
</p>

You answer in the tool that asked. Pelote never answers for you. Once the tool reports that the wait is over, the line goes away.

**You do not have to watch the page.** While `pelote open` runs, your computer shows a notification when a new wait lasts five seconds, even with the page closed. It names the project and the tool, never the question. Codex approvals send none, because Codex can review them itself. Once the command is [installed](#connect-your-own-agents), `pelote notify` shows one right away. [Notifications, and their limits](mcp/README.md#notifications)

## The page it opens

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="assets/readme/app-phone-dark.webp">
<source media="(max-width: 600px)" srcset="assets/readme/app-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="assets/readme/app-dark.webp">
<img src="assets/readme/app-light.webp" width="100%" alt="The home page of Pelote. The activity of the last 24 hours is drawn as a landscape. Below, two projects wait for an answer. Beside them, the recent projects with their tool, their state and their active minutes.">
</picture>
</p>

- **Waiting for you**: the project, what it needs, since when, and the tool to answer in.
- **Recent projects**: their tools, their sessions and when each one last wrote something. Pelote opens the latest 400 session files, and says so when older ones are left out. “Active” means that something was written in the last five minutes and the turn is not over. When the files do not prove a state, Pelote says “unknown”.
- **The last 24 hours**: a minute counts when a session wrote something in it. It is not the time you worked.

`open` reads the sessions of Claude Code and Codex. Once connected, Mistral Vibe and OpenCode appear when they wait for you. [What it reads, and its limits](mcp/README.md#the-app-in-your-browser).

## Connect your own agents

<a name="try-it"></a>

**1. Install the `pelote` command.** The same line updates it later: then run `pelote connect` again, with the options you chose. If your system refuses a global install, [use a copy of the code](mcp/README.md#from-a-copy-of-the-code).

```sh
npm install -g --allow-git=all github:guillaumevele/pelote
```

**2. Connect.** This shows the [settings it would change](mcp/README.md#connect-your-tools) and asks before the first change. Add `--show-questions` to read each question in Pelote too: its text is then [kept on your disk](#what-stays-on-your-computer) until you answer. Add `--claude`, `--codex`, `--vibe` or `--opencode` to start with one tool.

```sh
pelote connect
```

**3. Leave it running.** You can close the page: notifications still come.

```sh
pelote open
```

**4. Ask for a first question.** Open a new session in another terminal and paste one of these.

| Tool | What to do |
| --- | --- |
| Claude Code | Ask: “Use AskUserQuestion to let me pick Blue or Green.” |
| Codex CLI | Open `/hooks` and review the Pelote hooks. Codex reports nothing until you trust them. Then enter `/plan` and ask: “Use request_user_input to let me pick Blue or Green.” |

Your project appears under **Waiting for you**. Pick a color in the tool, and the line goes away. Nothing there? [Check the first signal](mcp/README.md#first-signal).

To leave Pelote, run `pelote disconnect`, then `npm uninstall -g pelote`. Disconnect first: it takes the hooks out of your settings. It also erases your Pelote lists and reports. Settings you have not touched since come back as they were. In the others, Pelote removes its own lines [where that is safe](mcp/README.md#taking-it-out). If a settings file has moved, Pelote leaves its backup, which may contain keys, and prints the path.

## What stays on your computer

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="assets/readme/stays-phone-dark.webp">
<source media="(max-width: 600px)" srcset="assets/readme/stays-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="assets/readme/stays-dark.webp">
<img src="assets/readme/stays-light.webp" width="100%" alt="Two rows. pelote open: reads your session files, shows your projects on this computer only, writes nothing. pelote connect: asks you first, adds hooks to the settings of your agents, keeps waits in the folder .pelote of your home.">
</picture>
</p>

- **`open` only reads.** Your browser gets the page from `127.0.0.1`, at an address with a key that changes at each start. The text of your conversations is neither shown nor kept, except a question if you turn that on.
- **Question text stays off** unless you add `--show-questions` to `connect`. It is then kept on your disk until you answer. Vibe never gives it.
- **Keep `~/.pelote` private.** Copies of your settings can contain keys, and [`pelote report`](mcp/README.md#from-a-script-or-another-agent) always saves its text.
- **Pelote contacts no service to build this page or the list.** `npx` and `git` fetch Pelote from GitHub. Two options ask others when you use them: [GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) and [plan limits](mcp/README.md#plan-limits).

## What it can and cannot see

| Tool | Choices | Approval | Chat |
| --- | :---: | :---: | :---: |
| Claude Code 2.1.335 or later | Yes | Yes | Yes |
| Codex 0.180.0 or later | In Plan mode | Yes | Yes |
| Mistral Vibe 3.2.9 or later | Yes | Yes | No |
| OpenCode 1.16.2 or later | Yes | Yes | No |

**Choices** are questions with options to pick. **Chat** is a question left in a plain message: Pelote looks for a question mark in the last paragraph, or just before a final list of choices, outside code and links. That is a guess: it misses a request without one, and lists a question that the agent answered itself. The page says so on the line.

**An empty list means that nothing was reported.** It is not proof that nothing waits. Cloud sessions are not seen. An approval can stay listed until its command ends. [Limits by tool](mcp/README.md#what-it-does)

If you only use Claude Code and run your sessions in the background, its own `claude agents` view may be enough.

## The same list in a terminal

Add `--bell` for a sound when a new wait lasts five seconds. Codex approvals stay silent, because Codex can review them itself.

```sh
pelote waiting --watch
```

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="assets/readme/waiting-phone-dark.png">
<source media="(max-width: 600px)" srcset="assets/readme/waiting-phone-light.png">
<source media="(prefers-color-scheme: dark)" srcset="assets/readme/waiting-dark.png">
<img src="assets/readme/waiting-light.png" width="100%" alt="What pelote waiting prints. Needs your answer: website, Answer in Claude Code: Blue or green?, 14 min ago. Asked you in chat: choir-app, Reply in Codex: Update the tests too?, 6 min ago. Needs an approval: podcast, Approve or refuse an action in OpenCode, 2 min ago. Finished: shop, 3 min ago.">
</picture>
</p>

`pelote demo` prints it with made-up projects. It does not read or change your agent settings.

## Go further

- [Show a count](mcp/README.md#from-any-folder) in tmux or in a status line.
- [Add GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) that wait for a decision to the same list.
- [Let an agent read the list](mcp/README.md#add-it-to-a-client) through the optional MCP server. The client may pass what it reads to its model.
- [See Pelote on a phone](PHONE.md): a film, and a [demo in your browser](https://guillaumevele.github.io/pelote/). That app is private, and does more than what you install here.

## License

Pelote is open source: the terminal tool and MCP server in [`mcp`](mcp), and the code of the page in `docs/index.html`, use the [Apache License 2.0](mcp/LICENSE). Use them, change them, build on them.

The Pelote name, the cat, the icon, the landscapes, the images, the video and the film are © 2026 Guillaume Velé, all rights reserved. You may run Pelote and share it unchanged with them. If you share a changed version, use another name and replace the reserved artwork. [The details](LICENSE.md)

## Credits

Built by [Guillaume Velé](https://github.com/guillaumevele). [Third-party assets](CREDITS.md) keep their licenses. Product names belong to their owners and imply no partnership.
