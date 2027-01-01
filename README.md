<h1 align="center">
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/banner-phone-dark.webp">
<source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/banner-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/banner-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/banner-light.webp" width="100%" alt="Pelote. See which agent is waiting for you. Beside it, a piece of the app: Waiting for you. pottery-shop, approval needed, for 6 min, answer in Codex. harbor-map, a question, Blue or green for the ferry lines?, for 14 min, answer in Claude Code.">
</picture>
</h1>

**An agent asked you something in a window you are not looking at.** It has stopped, and you do not know. Pelote shows on one page which of your agents wait for you: Claude Code, Codex, Mistral Vibe and OpenCode. In Claude Code and Codex, it also notices a question left in plain chat, and tells it from a turn that only ended. It is free, its code is open, and it runs on your computer, without an account.

```sh
cd && npx pelote-cli@latest open
```

This shows your Claude Code and Codex projects, with nothing to set up. To see who is waiting, [connect your agents](#connect-your-own-agents) once. The line starts with `cd`, to leave the current folder: [`npx` obeys the project it starts in](mcp/README.md#install-the-command). You need macOS or Linux, and Node.js 20.19 or later.

- **Pelote never answers for you.** You answer in the tool that asked. When an agent shows you [images or texts to choose from](#let-an-agent-show-you-choices), you click one on the page. [What another program could do](mcp/LIMITS.md#choices)
- **Pelote sends nothing itself.** [What stays on your computer](#what-stays-on-your-computer)
- **Pelote says what it does not know.** An empty list means that nothing was reported, not that nothing waits. [What it cannot see](#what-it-can-and-cannot-see)

**You do not have to watch the page.** While `pelote open` runs, your computer shows a notification when a new wait lasts, even with the page closed. It names the project and the tool, never the question. Once the command is [installed](#connect-your-own-agents), `pelote notify` shows one right away. [When they come, and their limits](mcp/README.md#notifications)

## The page it opens

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/app-phone-dark.webp">
<source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/app-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/app-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/app-light.webp" width="100%" alt="The home page of Pelote. The activity of the last 24 hours is drawn as a landscape. Below, two projects wait for an answer. Beside them, the recent projects with their tool, their state and their active minutes.">
</picture>
</p>

<sub>The pictures show made-up projects, with question text turned on. It is off by default.</sub>

- **Waiting for you**: the project, what it needs, since when, and the tool to answer in.
- **Recent projects**: their tools, their sessions and when each one last wrote something. “Active” means that something was written in the last five minutes and the turn is not over. When the files do not prove a state, Pelote says “unknown”.
- **The last 24 hours**: a minute counts when a session wrote something in it. It is not the time you worked.

Pelote opens the latest 400 session files, and says so when older ones are left out. [What it reads](mcp/README.md#the-app-in-your-browser)

## How a wait reaches you

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/trip-phone-dark.webp">
<source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/trip-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/trip-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/trip-light.webp" width="100%" alt="Four steps. 1, your agent asks. 2, a small file lands on your computer. 3, Pelote shows it. 4, you answer in the agent.">
</picture>
</p>

The line goes away once the tool reports that the wait is over.

## Connect your own agents

<a name="try-it"></a>

**1. Install the `pelote` command.** On npm, its package is named `pelote-cli`. If you installed Pelote from GitHub, first run `npm uninstall -g pelote`. To update it later, come back here: this line always names the latest version. Then run step 2 again, with the options you chose. If your system refuses a global install, [use a copy of the code](mcp/README.md#from-a-copy-of-the-code).

```sh
npm install -g pelote-cli@1.5.0
```

**2. Connect.** This shows the [settings it would change](mcp/README.md#connect-your-tools) and asks before the first change. Add `--show-questions` to read each question in Pelote too: its text is then [kept on your disk](#what-stays-on-your-computer) until you answer. Add `--claude`, `--codex`, `--vibe` or `--opencode` to start with one tool.

```sh
pelote connect
```

Sessions that were already open are not followed: close them and open them again. The next start of OpenCode may show an empty screen for a minute or two, while it downloads a package of its own.

**3. Keep this terminal open.** You can close the page: notifications still come, until this command stops. [Run it without a terminal](mcp/README.md#without-a-terminal)

```sh
pelote open
```

**4. Ask for a first question.** Open a new session in another terminal and paste one of these.

| Tool | What to do |
| --- | --- |
| Claude Code | Ask: “Use AskUserQuestion to let me pick Blue or Green.” |
| Codex CLI | Open `/hooks` and review the Pelote hooks. Codex reports nothing until you trust them. Then enter `/plan` and ask: “Use request_user_input to let me pick Blue or Green.” |

Your project appears under **Waiting for you**. Pick a color in the tool, and the line goes away. Nothing there? [Check the first signal](mcp/README.md#first-signal).

**To leave Pelote,** run this. It takes the hooks out of your settings, erases your Pelote lists, reports and choices, then removes the command. If it stops before the end, do what it says and run it again. [What it puts back, and what it may leave](mcp/README.md#taking-it-out)

```sh
pelote disconnect && npm uninstall -g pelote-cli pelote
```

## What it can and cannot see

| Tool | Choices | Approval | Chat |
| --- | :---: | :---: | :---: |
| Claude Code 2.1.335 or later | Yes | Yes | Yes |
| Codex 0.180.0 or later | In Plan mode | Yes | Yes |
| Mistral Vibe 3.2.9 or later | Yes | Yes | No |
| OpenCode 1.16.2 or later | Yes | Yes | No |

- **Choices** are questions with options to pick.
- **Approval**: the line can stay until the command you approved ends. Codex can also review a request itself.
- **Chat** is a question left in a plain message. That is a guess, from a question mark in the last paragraph or just before a final list of choices: it misses a request without one, and lists a question that the agent answered itself.
- Cloud sessions are not seen.

[Every known limit, by tool](mcp/LIMITS.md#what-pelote-cannot-see). If you only use Claude Code, its own notifications, or its `claude agents` view for background sessions, may be enough.

## What stays on your computer

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/stays-phone-dark.webp">
<source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/stays-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/stays-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/stays-light.webp" width="100%" alt="Two rows. pelote open: reads your session files, shows your projects on this computer only, changes no settings. pelote connect: asks you first, adds hooks to the settings of your agents, keeps waits in the folder .pelote of your home.">
</picture>
</p>

- **`open` reads your sessions and never changes them.** It writes in `~/.pelote` only: the choice that you click for [`pelote ask`](#let-an-agent-show-you-choices), and, once something can wait, its own process number, so that only one Pelote notifies. Your browser gets the page from `127.0.0.1`, at an address with a key that changes at each start. The text of your conversations is neither shown nor kept, except a question if you turn that on with `--show-questions`. Vibe never gives it.
- **Keep `~/.pelote` private.** Copies of your settings can contain keys, and [`pelote report`](mcp/README.md#from-a-script-or-another-agent) always saves its text.
- **Pelote contacts no service to build this page or the list.** `npx` and `npm` fetch Pelote from npm. Two options ask others when you use them: [GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) and [plan limits](mcp/README.md#plan-limits).

## Let an agent show you choices

Two covers, four colors, three first lines: an agent can put them side by side on the page, as large as it can, and get back the one you click with your comment.

```sh
pelote ask "Which cover for “Le large”?" --context "The short film is ready, only its cover is missing." --image dawn.png --image night.png --image wave.png
```

<p>
<picture>
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/ask-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/ask-light.webp" width="100%" alt="The page of Pelote with a question, Which cover for “Le large”? Three covers stand side by side, A, B and C: dawn, a lighthouse at night, a great wave. B is chosen. Under them, None of these, a comment and a button, Send B.">
</picture>
</p>

It works without `connect`. No answer is never taken for a yes, and an answer is given only once. [How to use it, its limits, and the lines for your `CLAUDE.md` or `AGENTS.md`](mcp/README.md#ask-the-person-to-choose)

## The same list in a terminal

Add `--bell` for a [sound](mcp/README.md#from-any-folder) when a new wait lasts.

```sh
pelote waiting --watch
```

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/waiting-phone-dark.png">
<source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/waiting-phone-light.png">
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/waiting-dark.png">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/waiting-light.png" width="100%" alt="What pelote waiting prints. Needs your answer: website, Answer in Claude Code: Blue or green?, 14 min ago. Asked you in chat: choir-app, Reply in Codex: Update the tests too?, 6 min ago. Needs an approval: podcast, Approve or refuse an action in OpenCode, 2 min ago. Turn ended: shop, 3 min ago.">
</picture>
</p>

`pelote demo` prints it with made-up projects. It reads and changes nothing.

## Go further

- [Show the count in a status bar](mcp/extras/README.md): tmux, the macOS menu bar with SwiftBar or xbar, Waybar.
- [Add GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) that wait for a decision to the same list.
- [Let an agent read the list](mcp/README.md#add-it-to-a-client) through the optional MCP server. The client may pass what it reads to its model.
- [See Pelote on a phone](PHONE.md): a film, and a [demo in your browser](https://guillaumevele.github.io/pelote/). That app is private, and does more than what you install here.

[What changed in each version](CHANGELOG.md)

## License

Pelote is open source: the terminal tool and MCP server in [`mcp`](mcp), and the code of the page in `docs/index.html`, use the [Apache License 2.0](mcp/LICENSE). Use them, change them, build on them.

The Pelote name, the cat, the icon, the landscapes, the images, the video and the film are © 2026 Guillaume Velé, all rights reserved. You may run Pelote and share it unchanged with them. If you share a changed version, use another name and replace the reserved artwork. [The details](LICENSE.md)

## Credits

Built by [Guillaume Velé](https://github.com/guillaumevele). [Third-party assets](CREDITS.md) keep their licenses. Product names belong to their owners and imply no partnership.
