# Pelote

**See the choices before you choose.**

Your agent made three covers. In a terminal, it can only describe them. With this plugin, it puts 2 to 4 images or texts side by side on a page of your own computer. You click one, or none of them, with a comment if you like, and the agent goes on with your choice.

![The icon of Pelote: a white cat in pixels, on blue.](assets/icon.png)

## Before you start

The plugin is only the instructions for your agent. The page comes from the `pelote` command, which you install yourself. You need macOS or Linux, and Node.js 20.19 or later.

1. Install the command, as [its guide](https://github.com/guillaumevele/pelote#readme) says.
2. Run `pelote open`, and leave it running: the choices appear on its page.
3. Add this plugin. For Claude Code, in a terminal: `claude plugin install pelote --marketplace guillaumevele/pelote`.
4. Start a new session of your agent.

## Try it

- “Write three first lines for a short story about the sea, and let me choose one on the page of Pelote.”
- “Make three versions of this icon as PNG files, and let me pick one with Pelote.”
- “Here are two screenshots of the home page. Show them to me side by side with Pelote, and keep the one I click.”

## What it runs

- `pelote ask`, with a question and 2 to 4 images or texts, then `pelote ask --wait`, which waits for your click. Nothing else: the plugin has no program, no hook and no server of its own, and it installs nothing.
- It gives your agent no permission. Your tool can ask you before each of these commands. In Codex, they need to run outside the sandbox, because Pelote keeps the question in your home folder.
- In Claude Code, `pelote setup` can replace this plugin if you no longer want to be asked: it adds the same instructions with the permission for `pelote ask`, after it shows you each file. In Codex, it gives no permission either. Use one or the other, not both.

## What it keeps, and what it sends

The question, a copy of the images and your answer stay in `~/.pelote` on your computer. What was read is erased at once, and the rest after 24 hours, while Pelote runs. Pelote has no account and sends nothing itself. Your agent receives your choice and your comment, and handles them as it does everything that you tell it. [Privacy](https://github.com/guillaumevele/pelote/blob/main/PRIVACY.md)

## What it does not do

- It does not answer for you. Silence is never a yes.
- It is not made for a yes or no, nor to approve a payment, a publication or a deletion: your agent asks you that in its own window.
- It does not work in cloud sessions, nor on Windows.

## Help and license

[Ask a question or report a problem](https://github.com/guillaumevele/pelote/issues). [Report a security flaw](https://github.com/guillaumevele/pelote/security/advisories/new) in private.

[Apache License 2.0](LICENSE). The Pelote name and the icon are not covered by it: [what you may do with them](https://github.com/guillaumevele/pelote/blob/main/ARTWORK.md). Made by [Guillaume Velé](https://github.com/guillaumevele), not by the makers of the agents that it works with.
