<p align="center"><img src="assets/hero.png" alt="Pelote on a phone: teams at work, projects, today's thread and media" width="100%"></p>

<h1 align="center">Pelote</h1>

<p align="center"><b>All your AIs. One thread.</b><br>See every AI at a glance. Step in when it matters.</p>

<p align="center"><a href="https://guillaumevele.github.io/pelote/"><b>Try the demo</b></a> · <a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4"><b>Watch the film</b></a> · <a href="#connect-your-own-agents"><b>Connect your agents</b></a></p>

This repository has two things you can use today: an **interactive demo** that opens in your browser, and a **read-only MCP server** that tells your agents what is waiting and how much of each AI plan is left. The app I use every day reads my own live sessions and stays private.

<br>

## Why I built it

I work on a lot of projects at once, with several AIs: Claude, Codex, Gemini, Grok and Mistral Vibe. I run them all in [T3 Code](https://github.com/pingdotgg/t3code), and I'm keeping it.

One main orchestrator reports to me on all of it, and it kept spamming me. With that many projects in the same conversation, I was getting lost. Which one had finished? Which one was stuck? Which one had been waiting for a yes since this morning?

So I made the screen I was missing. I open it on my phone, I see what needs me, I answer, and I close it.

<p align="center"><a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4"><img src="assets/film.jpg" width="86%" alt="The film: All your AIs. One thread."></a><br><sub><a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4">The film</a>, 39 seconds, with sound</sub></p>

## A view, not another cockpit

There are already good tools for launching and driving agents, and T3 Code is the one I use. Pelote doesn't replace it, it sits above. This is how the app works:

```mermaid
flowchart LR
  A[Claude] --> P
  B[Codex] --> P
  C[Gemini] --> P
  D[Grok] --> P
  E[Mistral Vibe] --> P
  P([Pelote<br>one thread]) -- "what needs you" --> Y((You))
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

<table>
  <tr>
    <td width="25%" valign="top"><img src="assets/home.png" alt="Home: the last 24 hours and the decisions to make" width="100%"><br><b>Today's thread.</b> The last 24 hours, then the decisions to make.</td>
    <td width="25%" valign="top"><img src="assets/projects.png" alt="Projects, with the ones awaiting a reply first" width="100%"><br><b>Projects.</b> Those waiting for you come first, with progress and tokens.</td>
    <td width="25%" valign="top"><img src="assets/work.png" alt="Teams at work and tasks by status" width="100%"><br><b>Work.</b> Who is on what, and for how long.</td>
    <td width="25%" valign="top"><img src="assets/media.png" alt="Images, videos and documents from every project" width="100%"><br><b>Media.</b> Every image, video and document, whoever made it.</td>
  </tr>
</table>

## Try it

**[Open the demo](https://guillaumevele.github.io/pelote/)**, on a phone or a computer. The projects are made up and the page sends nothing.

Answer a question, compare the two covers, hand off a note. The interface comes in eight languages and follows the one your browser uses. The [60 animated pixel icons](https://guillaumevele.github.io/pelote/Icones.html) have their own page, where you can step through each one frame by frame.

To keep a copy, clone the repository and open `docs/index.html`.

## Connect your own agents

The [`mcp`](mcp/README.md) folder is a small server that runs on your machine. It can only read: it never starts work and never approves anything. You need Node.js 22.22.3 or later.

```sh
git clone https://github.com/guillaumevele/pelote.git
cd pelote/mcp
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

It adapts to your setup. A client you don't have is `missing`, one that can't answer is `sign_in` or `unknown`, and a number is never guessed. Pelote itself reads no token and sends no prompt to a model. It needs Python 3. I use it on macOS; it is written for Linux too, but not tested there yet.

### Which project is waiting for me?

With the sample data, ask: "Which project is waiting for my decision, and what should I look at?" Then feed it your own projects:

- **From GitHub issues.** One command turns the issues of a repository into a snapshot. [See how](mcp/README.md#import-github-issues).
- **From your own tools.** A snapshot is a plain JSON file, described in [Write your own snapshot](mcp/README.md#write-your-own-snapshot). Any script can produce one.

The [guide for agents](AGENTS.md) covers the reading rules and how to add a source.

## What is here, and what is not

| In this repository | Not in this repository |
| --- | --- |
| The interactive demo, the icons and the film, in `docs` | The private app I use every day, which reads my live sessions |
| The MCP server, its sample data and its tests, in `mcp` | Any real project, message or account |

## License

The MCP server, everything in [`mcp`](mcp), is open source under the [Apache License 2.0](mcp/LICENSE). Use it, change it, ship it.

The demo, the film, the interface design, the cat and the Pelote name are © 2026 Guillaume Velé, all rights reserved. You can look, share the link and borrow the ideas. Ask before reusing the files. Parts by other authors keep their own licenses, listed in [CREDITS.md](CREDITS.md).

## Credits

Designed and built by [Guillaume Velé](https://github.com/guillaumevele). Fonts, icons and sounds from other authors are listed in [CREDITS.md](CREDITS.md). Product names and logos belong to their owners, and their presence implies no partnership.
