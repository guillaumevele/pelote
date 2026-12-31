<h1 align="center">
<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="assets/readme/banner-phone-dark.png">
<source media="(max-width: 600px)" srcset="assets/readme/banner-phone-light.png">
<source media="(prefers-color-scheme: dark)" srcset="assets/readme/banner-dark.png">
<img src="assets/readme/banner-light.png" width="100%" alt="Pelote. See which coding agent is waiting for you.">
</picture>
</h1>

**An agent asked you something in a window you are not looking at.** It has stopped, and you do not know.

Pelote lists the questions and approval requests of Claude Code, Codex, Mistral Vibe and OpenCode in one terminal. You answer in the tool that asked. Pelote never answers for you.

<picture>
<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="assets/readme/waiting-phone-dark.png">
<source media="(max-width: 600px)" srcset="assets/readme/waiting-phone-light.png">
<source media="(prefers-color-scheme: dark)" srcset="assets/readme/waiting-dark.png">
<img src="assets/readme/waiting-light.png" width="100%" alt="What pelote waiting prints. Needs your answer: website, Answer in Claude Code: Blue or green?, 14 min ago. Asked you in chat: choir-app, Reply in Codex: Update the tests too?, 6 min ago. Needs an approval: podcast, Approve or refuse an action in OpenCode, 2 min ago. Finished: shop, 3 min ago.">
</picture>

<sub>Made-up projects, with question text turned on. It is off by default.</sub>

## Try it

Nothing to install: [open the demo in your browser](https://guillaumevele.github.io/pelote/). It shows my private phone app with made-up projects, not the terminal tool below.

To try the terminal tool, you need Git and Node.js 20.19 or later, on macOS or Linux. Its demo uses made-up projects and does not read or change your agent settings.

```sh
git clone --depth 1 https://github.com/guillaumevele/pelote.git &&
  cd pelote/mcp &&
  node pelote.mjs demo
```

## Connect your own agents

**1. Connect.** Stay in `pelote/mcp`. This shows the [settings it would change](mcp/README.md#connect-your-tools) and asks before the first change. Add `--claude`, `--codex`, `--vibe` or `--opencode` to start with one tool.

```sh
node pelote.mjs connect
```

**2. Leave the list open.** Add `--bell` for a sound when a new wait lasts five seconds. Codex approvals stay silent, because Codex can review them itself.

```sh
node pelote.mjs waiting --watch
```

**3. Ask for a first question.** Open a new session in another terminal and paste one of these.

| Tool | What to do |
| --- | --- |
| Claude Code | Ask: “Use AskUserQuestion to let me pick Blue or Green.” |
| Codex CLI | Open `/hooks` and review the Pelote hooks. Codex reports nothing until you trust them. Then enter `/plan` and ask: “Use request_user_input to let me pick Blue or Green.” |

Your project appears under **Needs your answer**. Pick a color in the tool, and the line goes away. Nothing there? [Check the first signal](mcp/README.md#first-signal).

To stop, run `node pelote.mjs disconnect`. It also erases your Pelote lists and reports. Settings you have not touched since come back as they were. In the others, Pelote removes its own lines [where that is safe](mcp/README.md#taking-it-out). If they have moved, it leaves your old copy, which may contain keys, and prints its address.

## What it can and cannot see

| Tool | Choices | Approval | Chat |
| --- | :---: | :---: | :---: |
| Claude Code | Yes | Yes | Yes |
| Codex | In Plan mode | Yes | Yes |
| Mistral Vibe | Yes | Yes | No |
| OpenCode | Yes | Yes | No |

**Choices** are questions with options to pick. **Chat** is a question left in a plain message: Pelote looks for a question mark in the last paragraph, outside code and links. It misses the others.

- **An empty list means that nothing was reported.** It is not proof that nothing waits. Cloud sessions are not seen. An approval can stay listed until its command ends. [Limits by tool](mcp/README.md#what-it-does)
- **Question text stays off** unless you add `--show-questions` to `connect`. It is then kept on your disk until you answer. Vibe never gives it.
- **Keep `~/.pelote` private.** Copies of your settings can contain keys, and [`pelote report`](mcp/README.md#from-a-script-or-another-agent) always saves its text.
- **Pelote contacts no service to build this list.** Two options do ask others, when you use them: [GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) and [plan limits](mcp/README.md#plan-limits).

If you only use Claude Code, its own `claude agents` view may be enough.

## Go further

- [Open the list from any folder](mcp/README.md#from-any-folder), or show a count in tmux or in a status line.
- [Add GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) that wait for a decision to the same list.
- [Let an agent read the list](mcp/README.md#add-it-to-a-client) through the optional MCP server. The client may pass what it reads to its model.
- [See Pelote on a phone](PHONE.md): a browser demo and a film. That app is private.

## License

The terminal tool and MCP server in [`mcp`](mcp) use the [Apache License 2.0](mcp/LICENSE).

The demo, film, images, interface design, cat and Pelote name are © 2026 Guillaume Velé, all rights reserved. Share the link and borrow the ideas. Ask before reusing the files.

## Credits

Built by [Guillaume Velé](https://github.com/guillaumevele). [Third-party assets](CREDITS.md) keep their licenses. Product names belong to their owners and imply no partnership.
