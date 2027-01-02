# Privacy

This page covers the `pelote` command and the Pelote plugin. Last changed on 2 January 2027.

**Pelote has no account, no server and no statistics. Its maintainer receives nothing when you use it.**

## What stays on your computer

| What | Why | How long |
| --- | --- | --- |
| `pelote ask`: the question, its context, the texts, a copy of the images with what their files hold, such as the place of a photo, the name of the project folder, then your choice and your comment | To show you the choices, and to give your answer to the agent that asked | What the agent read is erased at once. The rest goes after 24 hours, while Pelote runs |
| Waits, if you run `pelote connect`: the tool, the project folder name, the time and the kind of wait, and the text of the question only if you turn it on | To show which agent waits for you | Until the wait ends, or about a day if the tool was killed |
| A copy of the settings that `pelote connect` changes | To put them back | Until `pelote disconnect` |
| Lists and reports that you add | To show them on the page | Until you remove them |

These files are in `~/.pelote`, readable by your account only. Programs that run under your account can read them too. `pelote open` also reads the session files of Claude Code and Codex to show your projects: it keeps no text of your conversations. [Every detail](mcp/LIMITS.md#what-is-kept)

## Who receives something

- **The agent that asked** receives your choice and your comment. It may send them to the company that runs its model, as it does with what you type. The rules of that company apply.
- **Nobody else, unless you ask for it.** Two options use tools that you already have: [GitHub issues](mcp/README.md#your-other-decisions-in-the-same-list), through `gh`, and [plan limits](mcp/README.md#plan-limits), through each client. With the optional [MCP server](mcp/README.md#add-it-to-a-client), your client may pass what it reads to its model.
- **npm and GitHub** see your request when you download Pelote or the plugin, or read these pages. Their own rules apply.

Pelote sells nothing and shows no advertising. Do not put a password, a key, a payment card or a health record in a choice: Pelote does not need them.

## What you can do

- **See it:** open the folder `~/.pelote`.
- **Erase it:** run `pelote disconnect`. [What it may leave](mcp/README.md#taking-it-out)
- **Ask:** [open an issue](https://github.com/guillaumevele/pelote/issues), without anything private in it. For a security flaw, [write in private](https://github.com/guillaumevele/pelote/security/advisories/new).

If this page changes, [its history](https://github.com/guillaumevele/pelote/commits/main/PRIVACY.md) shows what and when. Pelote is made by Guillaume Velé, in France.
