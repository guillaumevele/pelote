# Pelote

**Which agent needs your answer?** Pelote lists questions and approvals from Claude Code, Codex, Mistral Vibe and OpenCode in your terminal, with the project and time waiting.

<p align="center"><img src="assets/liste.png" width="720" alt="What pelote waiting prints, with made-up projects. Needs your answer: garden-fest, a question in Claude Code, 9 hours ago; choir-app, a question in Mistral Vibe, just now. From your lists: studio/site, issue 12, Which cover?, imported 2 hours ago."></p>

Here, `garden-fest` has waited nine hours. Answer in Claude Code. If two Claude Code sessions are waiting on that project, [terminal labels](mcp/README.md#which-terminal) like `[pts/3]` can help tell them apart. Without labels, check both. Pelote never opens a tab, replies or approves anything.

## Try it

On macOS or Linux with Git and Node.js 20.19 or later, try sample projects without changing your settings.

```sh
npx -y github:guillaumevele/pelote demo
```

## Connect your own agents

`connect` asks before changing [your tools’ settings](mcp/README.md#connect-your-tools). It can refresh its own hook files on a subsequent run. No extra packages required.

Question text is off by default. To **show questions**, replace the last line with `node pelote.mjs connect --show-questions`. Pelote stores the text locally until you answer. Vibe never supplies it. Optional MCP clients can share this text with their model providers.

```sh
git clone https://github.com/guillaumevele/pelote.git
cd pelote/mcp
node pelote.mjs connect
```

1. Restart your sessions. For Codex, open it in a terminal and review the new hooks with `/hooks`. Codex reports nothing until you accept them. Do this before using [T3 Code](https://github.com/pingdotgg/t3code).
2. In `pelote/mcp`, start the list and leave it open.

```sh
node pelote.mjs waiting --watch --bell
```

In Claude Code, try this prompt.

> Use AskUserQuestion to let me choose a cover color. Offer Blue and Green.

Look for your project under **Needs your answer** in `waiting`. Pick a color in Claude Code and the line should disappear. Plain chat questions are invisible.

The bell rings for new requests still open after five seconds. Codex approvals stay silent because Codex can review them itself.

**To disconnect**, run `node pelote.mjs disconnect`. This erases your lists and reports. It restores unchanged settings or removes its own edits where safe. [Check what it keeps](mcp/README.md#taking-it-out).

## What it does not do

- An empty list means nothing was reported. Pelote misses cloud sessions. An approval can remain listed until its command finishes. [Limits by tool](mcp/README.md#what-it-does)
- Keep `~/.pelote` private. Settings backups can contain keys. Text added with [`pelote report`](mcp/README.md#from-a-script-or-another-agent) is always saved in plain text, even when question text is off.

If you only use Claude Code, its `claude agents` view may be enough.

[Terminal shortcuts](mcp/README.md#from-any-folder) · [GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) · [Optional MCP server](mcp/README.md#add-it-to-a-client) · [Private phone app and sample demo](PHONE.md)

## License

The terminal tool and MCP server in [`mcp`](mcp) use the [Apache License 2.0](mcp/LICENSE).

The demo, film, interface design, cat and Pelote name are © 2026 Guillaume Velé, all rights reserved. Share the link and borrow the ideas. Ask before reusing the files.

## Credits

Built by [Guillaume Velé](https://github.com/guillaumevele). [Third-party assets](CREDITS.md) retain their licenses. Product names and logos belong to their owners and imply no partnership.
