# Security

## Versions

Only the latest version is corrected. [What changed](CHANGELOG.md) says when an update matters for your security, and whether to run `pelote connect` again.

## What Pelote reads, writes and sends

- **It reads** the session files of Claude Code and Codex for the page, the settings of the tools you connect, what their hooks report, the lists you add, and the images that `pelote ask` names. `pelote next` also asks `ps` and `tmux` which pane a wait comes from.
- **It writes** in `~/.pelote`, readable by you only. That includes the questions of `pelote ask`, a copy of their images, and the choice that you click: this click is the only thing that the page can write. `pelote connect` also adds its hooks to the settings of your tools, after it asks you, and `pelote disconnect` takes them out. `pelote setup` adds a skill for Claude Code and for Codex, and a rule for Codex, in files of their own, after it shows them and asks you: they let these agents run `ask` of this very copy of Pelote, and nothing else, without asking each time. For Codex, this is outside its sandbox. [What that allows](mcp/README.md#for-your-agents). The optional plan limits keep their results in `~/.cache/pelote`.
- **It sends nothing by itself.** The page is served on `127.0.0.1` only, at an address with a key. Two options ask other services, through tools you already have: [GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list) through `gh`, and [plan limits](mcp/README.md#plan-limits) through each client. With the MCP server, your client may pass what it reads to its model.

[Privacy](PRIVACY.md) says the same in one page.

`~/.pelote` can hold copies of your settings, with the keys written in them: do not share it. [What is kept](mcp/LIMITS.md#what-is-kept)

## What counts as a flaw

For example: a project, a web page or another user of the computer that makes Pelote run a program, reads the page or `~/.pelote`, changes your settings, or answers a `pelote ask` in your place. So is a text that Pelote keeps or shows, when this page or the guide says that it does not.

A program that already runs under your account can read and change your files, with or without Pelote. It could also imitate your click on a `pelote ask`: [what protects an answer](mcp/README.md#what-protects-an-answer).

To report one, use [Report a vulnerability](https://github.com/guillaumevele/pelote/security/advisories/new): only the maintainer sees it. Please do not write its details in a public issue.
