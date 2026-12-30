<p align="center"><img src="assets/hero.png" alt="Pelote on a phone: teams at work, projects, today's thread and media" width="100%"></p>

<h1 align="center">Pelote</h1>

<p align="center"><b>All your AIs. One thread.</b><br>See every AI at a glance. Step in when it matters.</p>

<p align="center"><a href="https://guillaumevele.github.io/pelote/"><b>Try the demo</b></a> · <a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4"><b>Watch the film</b></a> · <a href="#connect-your-own-agents"><b>Connect your agents</b></a></p>

What you can use today: an **interactive demo** in your browser, with made-up projects; a **command in your terminal** that shows when Claude Code, Codex, Mistral Vibe or OpenCode needs you; and a **read-only MCP server** that tells your agents the same, and how much of each AI plan is left. The phone app on these pictures is the one I use every day. It stays private, and the demo shows what it looks like.

<br>

## Why I built it

I work on a lot of projects at once, with several AIs: Claude, Codex, Gemini, Grok and Mistral Vibe. I run them all in [T3 Code](https://github.com/pingdotgg/t3code), and I'm keeping it.

One main orchestrator reports to me on all of it, and it kept spamming me. With that many projects in the same conversation, I was getting lost. Which one had finished? Which one was stuck? Which one had been waiting for a yes since this morning?

So I made the screen I was missing. I open it on my phone, I see what needs me, I answer, and I close it.

<p align="center"><a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4"><img src="assets/film.jpg" width="86%" alt="The film: All your AIs. One thread."></a><br><sub><a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4">The film</a>, 39 seconds, with sound</sub></p>

## A view, not another cockpit

There are already good tools for launching and driving agents, and T3 Code is the one I use. Pelote doesn't replace it, it sits above. This is how the app works:

```mermaid
flowchart TB
  A["Claude · Codex · Gemini<br>Grok · Mistral Vibe"] --> P(["Pelote<br>one thread"])
  P -- "what needs you" --> Y(("You"))
  Y -- "yes, no, or do it this way" --> P
```

Your agents stay where they are, with the tools you already like. If you change models next month, the view stays the same.

## The approach

Six ideas hold the whole thing together. You can take them without taking the code.

**1. Start from the decision, not the conversation.**
A chat log tells you everything that was said. What you need first is the one question that is blocking the work.

**2. Show the result.**
You can't approve an image from a sentence about it. Pelote puts the image, the page or the video in front of you, next to the question.

**3. One view, whichever AI is behind it.**
A project often moves from one model to another. You follow the project, and the provider is a detail on the line.

**4. Say how old the information is.**
A dashboard that shows yesterday's state as if it were live is worse than none. When a source stops answering, the app says so, and every MCP result carries the date of its data.

**5. Reading is not permission.**
An agent that can read "waiting for a decision" has not been given the decision. Only a person gives it.

**6. Nothing pending? Close the app.**
The best state of this screen is an empty one. It says so, and lets you go.

## What it looks like

<p align="center">
<img src="assets/home.png" width="200" alt="Home: the last 24 hours and the decisions to make">
<img src="assets/projects.png" width="200" alt="Projects, with the ones awaiting a reply first">
<img src="assets/work.png" width="200" alt="Teams at work and tasks by status">
<img src="assets/media.png" width="200" alt="Images, videos and documents from every project">
</p>

- **Today's thread.** The last 24 hours, then the decisions to make.
- **Projects.** Those waiting for you come first, with progress and tokens.
- **Work.** Who is on what, and for how long.
- **Media.** Every image, video and document, whoever made it.

## Try it

**[Open the demo](https://guillaumevele.github.io/pelote/)**, on a phone or a computer. The projects are made up and the page sends nothing.

Answer a question, compare the two covers, hand off a note. The interface comes in eight languages and follows the one your browser uses. The [60 animated pixel icons](https://guillaumevele.github.io/pelote/Icones.html) have their own page, where you can step through each one frame by frame.

To keep a copy, clone the repository and open `docs/index.html`.

To see the terminal command with made-up projects, on macOS or Linux with Node.js 20.19 or later. It connects nothing:

```sh
npx -y github:guillaumevele/pelote demo
```

## Connect your own agents

You need Node.js 20.19 or later, on macOS or Linux. Nothing else to install.

```sh
git clone https://github.com/guillaumevele/pelote.git
cd pelote/mcp
node pelote.mjs connect
```

`connect` finds Claude Code (2.1.335 or later), Codex (0.180.0 or later), Mistral Vibe (3.2.9 or later) and OpenCode (1.16.2 or later), shows what it will add to their settings, and waits for your yes. Then:

1. Restart the sessions that were already open.
2. In Codex, trust the new hooks when it asks, or type `/hooks`.
3. To see your first wait, tell Claude Code: "Ask me a question before you continue."

From then on they say by themselves when they need you:

```sh
node pelote.mjs waiting   # add --watch to keep it open, and --bell to hear one that lasts (not the approvals of Codex)
```

```
Needs your answer
  website      Answer a question in Claude Code.  4 min ago

Needs an approval
  podcast      Approve or refuse an action in Claude Code.  just now
  Already approved in Claude Code? The line stays until the command ends.

From your lists
  studio/site  Decide: #12 Which cover for the launch?  imported 2 h ago
```

A question and an approval are kept apart: one needs your judgment, the other a click. A question goes away when you answer. An approval stays until the command ends, because only OpenCode says when you approve. To see the question itself, connect with `--show-questions`. `node pelote.mjs disconnect` puts your settings back. It does not remove the MCP server below: [see how](mcp/README.md#taking-it-out).

For a command that works from any folder, run `npm install -g .` here once: then it is `pelote waiting`. It also gives [one short line for tmux or the status line of Claude Code](mcp/README.md#from-any-folder).

Pelote notes the tool, the folder name, the time and the kind of wait on your computer, and sends nothing itself. If you add the MCP server below to an agent, that agent and its model provider will see these lines.

An empty list means that nothing was reported, not that every agent is done. Pelote says when it last heard each tool. It does not see a question an agent writes as plain text or a cloud session, and it does not listen to Gemini or Grok. Those two can still ask Pelote through MCP, and any script or agent can say that it waits, in one line: [`pelote report`](mcp/README.md#from-a-script-or-another-agent). If you only use Claude Code, its own `claude agents` view may be enough. [How it works, and its limits](mcp/README.md#connect-your-tools).

The last line above is a GitHub issue. The same list can hold the issues that wait for your decision, and the decisions of a file of your own, each with its source and its age. `node pelote.mjs refresh` reads your imported issues again, when you ask: [see how](mcp/README.md#your-other-decisions-in-the-same-list).

### Ask from any agent

This part is optional. The same folder holds a small MCP server. It can only read: it never starts work and never approves anything.

```sh
npm ci --ignore-scripts
node check.mjs
```

Then add it to your client, from the same folder:

```sh
claude mcp add --scope user pelote -- node "$(pwd)/server.mjs"  # Claude Code
codex mcp add pelote -- node "$(pwd)/server.mjs"  # Codex
grok mcp add pelote -- node "$(pwd)/server.mjs"  # Grok Build
vibe mcp add pelote --transport stdio --command node --arg "$(pwd)/server.mjs"  # Mistral Vibe
```

For another client, use the [JSON configuration in the guide](mcp/README.md#add-it-to-a-client).

### How much is left on each plan?

Ask your agent: "Which of my AI plans has room left?" The `pelote_limits` tool finds the clients installed on your computer and reads the usage each one reports.

| Provider | Read from | What you get |
| --- | --- | --- |
| Claude | Claude Code | 5-hour session and week |
| OpenAI | Codex | The windows of your plan |
| Google | Antigravity (`agy`) | 5 hours and week |
| Grok | Grok Build | Week or month |
| Mistral | Vibe | Month |

It adapts to your setup. A client you don't have is `missing`, one that can't answer is `sign_in` or `unknown`, and a number is never guessed. Pelote itself reads no token and sends no prompt to a model. It needs Python 3. The tests run on Linux and macOS, but real accounts have only been read on macOS so far.

### Which project is waiting for me?

Ask: "Which project is waiting for my decision, and what should I look at?" Once one of your tools is connected, the answer comes from your own sessions, on this computer. Before that, it comes from the sample data. The view on a phone is still a demo. Two other sources can join your sessions in the same list, or be used alone:

- **From GitHub issues.** One command imports the issues of a repository. Label an issue `needs-decision` and your agent will find it. [Next to your sessions](mcp/README.md#your-other-decisions-in-the-same-list), or [alone](mcp/README.md#import-github-issues).
- **From your own tools.** A snapshot is a plain JSON file, described in [Write your own snapshot](mcp/README.md#write-your-own-snapshot). Any script can produce one.

The [guide for agents](AGENTS.md) covers the reading rules and how to add a source.

## What is here, and what is not

| In this repository | Not in this repository |
| --- | --- |
| The interactive demo, the icons and the film, in `docs` | The private app I use every day, which reads my live sessions |
| The connection to Claude Code, Codex, Mistral Vibe and OpenCode, the MCP server, its sample data and its tests, in `mcp` | Any real project, message or account |

## License

The MCP server, everything in [`mcp`](mcp), is open source under the [Apache License 2.0](mcp/LICENSE). Use it, change it, ship it.

The demo, the film, the interface design, the cat and the Pelote name are © 2026 Guillaume Velé, all rights reserved. You can look, share the link and borrow the ideas. Ask before reusing the files. Parts by other authors keep their own licenses, listed in [CREDITS.md](CREDITS.md).

## Credits

Designed and built by [Guillaume Velé](https://github.com/guillaumevele). Fonts, icons and sounds from other authors are listed in [CREDITS.md](CREDITS.md). Product names and logos belong to their owners, and their presence implies no partnership.
