# Pelote

**Which agent needs your answer?** Leave one terminal open for Claude Code, Codex, Mistral Vibe and OpenCode. See the project, what it needs and how long it has waited. Answer in the original tool.

<p align="center"><img src="assets/liste.png" width="720" alt="What pelote waiting prints, with made-up projects. Needs your answer: garden-fest, a question in Claude Code, 9 hours ago; choir-app, a question in Mistral Vibe, just now. From your lists: studio/site, issue 12, Which cover?, imported 2 hours ago."></p>

Here, `garden-fest` has waited nine hours in Claude Code. If two sessions look alike, [terminal labels](mcp/README.md#which-terminal) such as `[pts/3]` can help. Without labels, check both. Pelote never opens a tab, replies or approves anything.

## Try it

Already have the terminal package? Run `pelote demo`, then `pelote connect` when you want to review the settings changes. The [full guide and optional MCP server](https://github.com/guillaumevele/pelote/tree/main/mcp) live in the source repository.

On macOS or Linux with Git and Node.js 20.19 or later, start in a folder where you want to keep Pelote. The demo uses made-up projects and leaves your agent settings alone.

```sh
git clone --depth 1 https://github.com/guillaumevele/pelote.git &&
  cd pelote/mcp &&
  node pelote.mjs demo
```

## Connect your own agents

Stay in `pelote/mcp`. Run `connect` to preview the [settings changes](mcp/README.md#connect-your-tools) and decide whether to apply them. Add `--codex` or `--claude` to start with just one. Running it again can refresh Pelote’s own hook files without another prompt. No npm install is needed.

**Question text is off by default.** To include it, add `--show-questions` to your chosen command, for example `node pelote.mjs connect --codex --show-questions` for Codex alone. Text stays on disk until you answer. Vibe never supplies it. Optional MCP clients can share it with their model providers.

```sh
node pelote.mjs connect
```

Leave the list open in this terminal. Add `--bell` for a sound after five seconds. Codex approvals stay silent because Codex can review them itself.

```sh
node pelote.mjs waiting --watch
```

Open a **new session** in another terminal. Try one of these prompts.

| Tool | First question |
| --- | --- |
| Claude Code | Use AskUserQuestion to let me pick Blue or Green. |
| Codex CLI | Review the Pelote hooks with `/hooks`. Codex reports nothing until you trust them. Enter `/plan`, then ask “Use request_user_input to let me pick Blue or Green.” |

When the tool shows a choice, look for your project under **Needs your answer**. Pick a color in that tool. Its line should disappear. If the agent only writes a chat message, Pelote cannot see it. For [T3 Code](mcp/README.md#what-it-does), review Codex hooks in the terminal first. Codex questions may be missing in T3.

**Next time**, use the `waiting --watch` command printed by `connect` from any folder. **Last heard** tells you when each tool last sent a signal. [Keep a shortcut](mcp/README.md#from-any-folder) or [troubleshoot a silent tool](mcp/README.md#first-signal).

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
