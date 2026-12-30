# Pelote

**Which agent has been waiting for a yes since this morning?**

You give work to several coding agents, then you do something else. In the evening, one of them is still where it stopped: it asked you a question, and you did not see it.

Pelote keeps one list, in your terminal: which project is waiting for you, and since when.

<p align="center"><img src="assets/liste.png" width="720" alt="What pelote waiting prints, with made-up projects. Needs your answer: garden-fest, a question in Claude Code, 9 hours ago; choir-app, a question in Mistral Vibe, just now. From your lists: studio/site, issue 12, Which cover?, imported 2 hours ago."></p>

It listens to Claude Code, Codex, Mistral Vibe and OpenCode. Below them, it can list the GitHub issues you labeled `needs-decision`.

**Pelote shows, you answer.** It does not reply for you, and it does not open the right tab: it names the project, and you go there.

I run my agents in [T3 Code](https://github.com/pingdotgg/t3code), and I'm keeping it. Pelote works next to it: when T3 Code runs Claude Code or Codex, their waits show up in the list too. I tried this on Linux only.

## Try it

You need git and Node.js 20.19 or later, on macOS or Linux.

First, with made-up projects. This connects nothing and does not touch your settings:

```sh
npx -y github:guillaumevele/pelote demo
```

### Connect your own agents

The command is in the `mcp` folder, next to an [optional MCP server](#ask-from-any-agent) that `connect` does not install:

```sh
git clone https://github.com/guillaumevele/pelote.git
cd pelote/mcp
node pelote.mjs connect
```

`connect` changes the settings of your agents, so it first shows which files it will change and what it adds. Nothing is written before your yes. Undoing it also erases the lists and reports you gave to Pelote: `node pelote.mjs disconnect` puts your settings back as they were if nobody edited them since. Otherwise, it takes out its own part and keeps your changes. If it cannot do that safely, it leaves the file alone and tells you what to correct: [the exact limits](mcp/README.md#taking-it-out).

It works with Claude Code (2.1.335 or later), Codex (0.180.0 or later), Mistral Vibe (3.2.9 or later) and OpenCode (1.16.2 or later). All four were tried on macOS and Linux.

Then:

1. Restart your open sessions.
2. If you use Codex, open it once in a terminal and accept the new hooks. Until then, it reports nothing. `/hooks` shows them again.
3. If you run Codex in T3 Code, do step 2 first: T3 Code does not show you that request.

Leave this open in a corner:

```sh
node pelote.mjs waiting --watch --bell
```

To see a first wait, tell Claude Code: "Ask me a question before you continue." The bell rings when a new wait of an agent lasts more than five seconds, except for Codex approvals.

For the short form, `pelote waiting`, from any folder, run this once in a second terminal, in the same `pelote/mcp` folder:

```sh
npm install -g .
```

If your system refuses (`EACCES`), keep `node pelote.mjs`: it does the same.

`pelote waiting --short` gives [one line for tmux or the status line of Claude Code](mcp/README.md#from-any-folder). To add your GitHub issues below your agents, follow [the guide](mcp/README.md#your-other-decisions-in-the-same-list).

## What it does not do

- It never answers an agent, and never approves anything.
- It does not listen to Grok or Gemini. Any script or agent can still add its own line with [`pelote report`](mcp/README.md#from-a-script-or-another-agent).
- It does not see everything. A question written as plain text is missed, and so are cloud sessions. With its default settings, Codex asks questions that Pelote can see only in Plan mode, and in T3 Code it asks for approvals, not questions. Codex does not report the choice of a plan, or a question it asks without waiting for the answer.
- An approval you gave may stay listed until the command ends. Codex may also review a request itself, so its approvals are listed without the bell.
- In the list, GitHub issues are a copy, with the time of the import on each line. Nothing refreshes by itself: `pelote refresh` reads them again.
- An empty list means that nothing was reported, not that every agent is done.

**What it keeps, on your computer:** the tool, the folder name, the time and the kind of wait, a few technical identifiers, the titles of the issues you import, and a copy of your settings until `disconnect` (or longer, if it cannot put them back safely: it then tells you where the copy is). For the waits it hears from your agents, it keeps the text of a question only if you connect with `--show-questions`. What you or a script write with `pelote report` is always stored, in plain text, and the agents that use the MCP server can read it. Never share the `~/.pelote` folder: your settings may hold a key. Pelote sends nothing itself. [How it works, and all its limits](mcp/README.md#connect-your-tools).

If you only use Claude Code, its own `claude agents` view may be enough.

## Ask from any agent

This part is optional. The `mcp` folder of your copy also holds a small MCP server. It can only read: it never starts work and never approves anything. The agent you add it to can read your list, and may send it to its model provider. From `pelote/mcp`:

```sh
npm ci --ignore-scripts
node check.mjs
```

The second line tries the server on the sample data.

Then add it to your client, from the same folder. Claude Code:

```sh
claude mcp add --scope user pelote -- node "$(pwd)/server.mjs"
```

Codex:

```sh
codex mcp add pelote -- node "$(pwd)/server.mjs"
```

Grok Build:

```sh
grok mcp add pelote -- node "$(pwd)/server.mjs"
```

Mistral Vibe:

```sh
vibe mcp add pelote --transport stdio --command node --arg "$(pwd)/server.mjs"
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

It adapts to your setup. A client you don't have is `missing`, one that can't answer is `sign_in` or `unknown`, and a number is never guessed. If a client is too slow, you get its last figure, with its date, for up to six hours. Pelote itself reads no token and sends no prompt to a model. To answer, a client may contact its own provider. It needs Python 3. The tests run on Linux and macOS, but real accounts have only been read on macOS so far.

### Which project is waiting for me?

Ask: "Which project is waiting for my decision, and what should I look at?" The answer comes from this computer: the sessions of the tools you connected, what `pelote report` wrote, and the lists you added. On a fresh setup, before you first connect a tool, send a report or add a list, it comes from the sample data. After that, your list may be empty, for example once you have closed your only report. Two other sources can join your sessions in the same list, or be used alone:

- **From GitHub issues.** One command imports the issues of a repository. Label an open issue `needs-decision`, then import it. [Next to your sessions](mcp/README.md#your-other-decisions-in-the-same-list), `pelote refresh` reads it again. [Alone](mcp/README.md#import-github-issues), in its own file, you import again yourself.
- **From your own tools.** A snapshot is a plain JSON file, described in [Write your own snapshot](mcp/README.md#write-your-own-snapshot). Any script can produce one.

The [guide for agents](AGENTS.md) covers the reading rules and how to add a source.

## The phone app and the demo

The phone app in the pictures below is private. [The demo in your browser](https://guillaumevele.github.io/pelote/) shows what it looks like, with made-up projects.

<p align="center"><img src="assets/hero.png" alt="Pelote on a phone: teams at work, projects, today's thread and media" width="100%"></p>

### Why I built it

I work on a lot of projects at once, with several AIs: Claude, Codex, Gemini, Grok and Mistral Vibe.

One main orchestrator reports to me on all of it, and it kept spamming me. With that many projects in the same conversation, I was getting lost. Which one had finished? Which one was stuck? Which one had been waiting for a yes since this morning?

So I made the screen I was missing. I open it on my phone, I see what needs me, I answer, and I close it.

<p align="center"><a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4"><img src="assets/film.jpg" width="86%" alt="The film: All your AIs. One thread."></a><br><sub><a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4">The film</a>, 39 seconds, with sound. It shows the private phone app, not the terminal tool.</sub></p>

### A view, not another cockpit

There are already good tools for launching and driving agents. The app sits above them:

```mermaid
flowchart TB
  A["Claude · Codex · Gemini<br>Grok · Mistral Vibe"] --> P(["Pelote<br>one thread"])
  P -- "what needs you" --> Y(("You"))
  Y -- "yes, no, or do it this way" --> P
```

Your agents stay where they are, with the tools you already like. If you change models next month, the view stays the same.

### The approach

Six ideas hold the whole thing together. You can take them without taking the code.

**1. Start from the decision, not the conversation.**
A chat log tells you everything that was said. What you need first is the one question that is blocking the work.

**2. Show the result.**
You can't approve an image from a sentence about it. The phone app puts the image, the page or the video in front of you, next to the question.

**3. One view, whichever AI is behind it.**
A project often moves from one model to another. You follow the project, and the provider is a detail on the line.

**4. Say how old the information is.**
A dashboard that shows yesterday's state as if it were live is worse than none. When a source stops answering, the app says so, and every MCP result carries the date of its data.

**5. Reading is not permission.**
An agent that can read "waiting for a decision" has not been given the decision. Only a person gives it.

**6. Nothing pending? Close the app.**
The best state of this screen is an empty one. It says so, and lets you go.

### What it looks like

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

### The demo in your browser

**[Open the demo](https://guillaumevele.github.io/pelote/)**, on a phone or a computer. The projects are made up and the page sends nothing.

Answer a question, compare the two covers, hand off a note. The interface comes in eight languages and follows the one your browser uses. The [60 animated pixel icons](https://guillaumevele.github.io/pelote/Icones.html) have their own page, where you can step through each one frame by frame.

To keep a copy, clone the repository and open `docs/index.html`.

## What is here, and what is not

| In this repository | Not in this repository |
| --- | --- |
| The interactive demo, the icons and the film, in `docs` | The private app I use every day, which reads my live sessions |
| The connection to Claude Code, Codex, Mistral Vibe and OpenCode, the MCP server, its sample data and its tests, in `mcp` | Any real project, message or account |

## License

The terminal tool and the MCP server, everything in [`mcp`](mcp), are open source under the [Apache License 2.0](mcp/LICENSE). Use it, change it, ship it.

The demo, the film, the interface design, the cat and the Pelote name are © 2026 Guillaume Velé, all rights reserved. You can look, share the link and borrow the ideas. Ask before reusing the files. Parts by other authors keep their own licenses, listed in [CREDITS.md](CREDITS.md).

## Credits

Designed and built by [Guillaume Velé](https://github.com/guillaumevele). Fonts, icons and sounds from other authors are listed in [CREDITS.md](CREDITS.md). Product names and logos belong to their owners, and their presence implies no partnership.
