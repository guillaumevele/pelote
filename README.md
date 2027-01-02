<h1 align="center">Pelote</h1>

<p align="center"><strong>Your agents show you. You choose.</strong></p>

<p>
<picture>
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/ask-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/ask-light.webp" width="100%" alt="The page of Pelote with a question, Which cover for “Le large”? Three covers stand side by side, A, B and C: dawn, a lighthouse at night, a great wave. B is chosen. Under them, None of these, a comment and a button, Send B.">
</picture>
</p>

An agent puts two to four images or texts side by side on a page of your computer. You click one and send it, and the agent gets your choice, with your comment.

You need macOS or Linux, and Node.js 20.19 or later.

**1. Install.**

```sh
npm install -g pelote-cli@1.6.0
```

**2. Try it.** Three covers open in your browser. Click one, then **Send**: your terminal shows the answer. If no browser opens, open the address that the terminal shows.

```sh
pelote demo --ask
```

**3. Set up your agent**, Claude Code or Codex. This shows [each file that it adds, and what it allows](mcp/README.md#for-your-agents), and asks first.

```sh
pelote setup
```

**4. Open the page**, and leave this running: the choices appear there.

```sh
pelote open
```

Then paste this in a new session of your agent:

```text
Write three first lines for a short story about the sea, and let me choose one on the page of Pelote.
```

**Silence is never taken for a yes**, and an answer is given only once. [Images, limits, and other agents](mcp/README.md#ask-the-person-to-choose)

Pelote is free and open source. To try it without installing, run `cd && npx pelote-cli@latest demo --ask`. It starts with `cd` to leave the current folder: [`npx` obeys the project it starts in](mcp/README.md#install-the-command). If npm is not allowed to install, [use your own folder](mcp/README.md#install-the-command). There is also [a plugin](plugins/pelote/README.md), which gives your agent the instructions alone.

## See which agent is waiting for you

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/banner-phone-dark.webp">
<source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/banner-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/banner-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/banner-light.webp" width="100%" alt="Pelote. See which agent is waiting for you. Beside it, a piece of the app: Waiting for you. pottery-shop, approval needed, for 6 min, answer in Codex. harbor-map, a question, Blue or green for the ferry lines?, for 14 min, answer in Claude Code.">
</picture>
</p>

**An agent asked you something in a window you are not looking at.** Once [connected](#connect-your-own-agents), Pelote shows on the same page which of your agents wait: Claude Code, Codex, Mistral Vibe and OpenCode. While `pelote open` runs, a notification tells you when a new wait lasts, even with the page closed. It names the project and the tool, never the question. [Their limits](mcp/README.md#notifications)

<p><a href="https://guillaumevele.github.io/pelote/film/Pelote-waiting-EN.mp4"><img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/film-waiting.webp" width="100%" alt="Play the film. Almost. 3 questions you never answered: Publish it? Which photo first? Keep the old address?"></a><br><sub><a href="https://guillaumevele.github.io/pelote/film/Pelote-waiting-EN.mp4">The film</a>: 26 seconds, with sound. Music and sounds made with AI.</sub></p>

- **Pelote never answers for you.** Except for `pelote ask`, you answer in the tool that asked. [What another program could do](mcp/LIMITS.md#choices)
- **Pelote sends nothing itself.** [What stays on your computer](#what-stays-on-your-computer)
- **Pelote says what it does not know.** An empty list means that nothing was reported, not that nothing waits.

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/app-phone-dark.webp">
<source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/app-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/app-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/app-light.webp" width="100%" alt="The home page of Pelote. The activity of the last 24 hours is drawn as a landscape. Below, two projects wait for an answer. Beside them, the recent projects with their tool, their state and their active minutes.">
</picture>
</p>

<sub>The pictures show made-up projects, with question text turned on. It is off by default.</sub>

Claude Code and Codex projects appear without connecting. [What the page reads](mcp/README.md#the-app-in-your-browser)

The same list in a terminal: `pelote waiting --watch`. In tmux, `pelote next` goes to the next session that waits.

## Connect your own agents

`pelote setup` lets your agents show you choices. `pelote connect` is for the rest: it adds the hooks that tell Pelote who waits for you.

<a name="try-it"></a>

**1. Connect.** This shows the [settings it would change](mcp/README.md#connect-your-tools) and asks before the first change. Add `--show-questions` to read each question in Pelote too: its text is then [kept on your disk](#what-stays-on-your-computer) until you answer. Add `--claude`, `--codex`, `--vibe` or `--opencode` to start with one tool.

```sh
pelote connect
```

Sessions that were already open are not followed: close them and open them again.

**2. Keep `pelote open` running**, in a terminal or [without one](mcp/README.md#without-a-terminal).

**3. Ask for a first question**, in a new session.

| Tool | What to do |
| --- | --- |
| Claude Code | Ask: “Use AskUserQuestion to let me pick Blue or Green.” |
| Codex CLI | Open `/hooks` and review the Pelote hooks. Codex reports nothing until you trust them. Then enter `/plan` and ask: “Use request_user_input to let me pick Blue or Green.” |

Nothing under **Waiting for you**? [Check the first signal](mcp/README.md#first-signal).

**To update,** install again with the line at the top, then run `pelote setup` if you used it, and `pelote connect` with the options you chose if you connected your tools. If you installed Pelote from GitHub, first run `npm uninstall -g pelote`.

**To leave Pelote,** run this. It takes the hooks out of your settings, removes what `setup` added, erases your Pelote lists, reports and choices, then removes the command. If it stops before the end, do what it says and run it again. [What it puts back, and what it may leave](mcp/README.md#taking-it-out)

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
- **Chat** is a question left in a plain message. That is a guess: it misses some, and lists some that the agent answered itself.
- Cloud sessions are not seen.

[Every known limit, by tool](mcp/LIMITS.md#what-pelote-cannot-see). If you only use Claude Code, its own notifications may be enough.

## What stays on your computer

<p>
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/stays-phone-dark.webp">
<source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/stays-phone-light.webp">
<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/stays-dark.webp">
<img src="https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/readme/stays-light.webp" width="100%" alt="Two rows. pelote open: reads your session files, shows your projects on this computer only, changes no settings. pelote connect: asks you first, adds hooks to the settings of your agents, keeps waits in the folder .pelote of your home.">
</picture>
</p>

- **`open` reads your sessions and never changes them.** It writes in `~/.pelote` only. Your browser gets the page from `127.0.0.1`, at an address with a key that changes at each start. The text of your conversations is neither shown nor kept, except a question if you turn that on with `--show-questions`.
- **Keep `~/.pelote` private.** Copies of your settings can contain keys, `pelote ask` keeps its texts and images there, and [`pelote report`](mcp/README.md#from-a-script-or-another-agent) always saves its text.
- **Pelote contacts no service to build this page or the list.** `npx` and `npm` fetch Pelote from npm. Two options ask others when you use them: [GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) and [plan limits](mcp/README.md#plan-limits).

## Go further

[Status bars](mcp/extras/README.md) · [MCP server](mcp/README.md#add-it-to-a-client): the client may pass what it reads to its model · [Pelote on a phone](PHONE.md), a private app · [Demo in your browser](https://guillaumevele.github.io/pelote/) · [What changed](CHANGELOG.md)

## License

[Apache License 2.0](LICENSE). The Pelote name, the cat and the artwork are [not covered by it](ARTWORK.md).

Built by [Guillaume Velé](https://github.com/guillaumevele). Follow the work on [X, @guillaume_vele](https://x.com/guillaume_vele). [Third-party assets](CREDITS.md) keep their licenses. Product names belong to their owners and imply no partnership.
