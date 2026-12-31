# Pelote on a phone

**This is a demo with made-up projects.** The app I use is private. The demo cannot read your sessions or send answers to your agents. [Try the demo in your browser](https://guillaumevele.github.io/pelote/) or [connect your own agents](README.md#connect-your-own-agents) with the public tool, which reads your own sessions.

<p align="center"><img src="assets/hero.png" alt="Pelote on a phone: teams at work, projects, today's thread and media" width="100%"></p>

## Why I built it

I work on several projects at once with Claude, Codex, Gemini, Grok and Mistral Vibe.

One main orchestrator reports to me on all of it, and it kept spamming me. With that many projects in the same conversation, I was getting lost. Which one had finished? Which one was stuck? Which one had been waiting for a yes since this morning?

So I made the screen I was missing. I open it on my phone, I see what needs me, I answer, and I close it.

<!-- Film: to replace it, change the two links, the picture, its text and the length below. -->
<p align="center"><a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4"><img src="assets/film.jpg" width="86%" alt="The film: All your AIs. One thread."></a><br><sub><a href="https://guillaumevele.github.io/pelote/film/Pelote-EN.mp4">The film</a> shows the private phone app in 39 seconds, with sound.</sub></p>

## How the app fits into my day

I keep my agents in the tools where I started them. The phone app collects their requests in one place.

```mermaid
flowchart TB
  A["Claude · Codex · Gemini<br>Grok · Mistral Vibe"] --> P(["Pelote<br>one thread"])
  P -- "what needs you" --> Y(("You"))
  Y -- "yes, no, or do it this way" --> P
```

Your agents stay where they are, with the tools you already like. If you change models next month, the view stays the same.

## The approach

Six ideas hold the whole thing together. You can take them without taking the code.

**1. Start from the decision.**
A chat log tells you everything that was said. What you need first is the one question that is blocking the work.

**2. Show the result.**
You can't approve an image from a sentence about it. The phone app puts the image, the page or the video in front of you, next to the question.

**3. One view, whichever AI is behind it.**
A project often moves from one model to another. You follow the project, and the provider is a detail on the line.

**4. Say how old the information is.**
A dashboard that shows yesterday's state as if it were live is worse than none. When a source stops answering, the app says so, and every MCP result carries the date of its data.

**5. Leave the decision to a person.**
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

## The demo in your browser

**[Open the demo](https://guillaumevele.github.io/pelote/)**, on a phone or a computer. The projects are made up and the page sends nothing.

Answer a question, compare the two covers, hand off a note. The interface comes in eight languages and follows the one your browser uses. The [60 animated pixel icons](https://guillaumevele.github.io/pelote/Icones.html) have their own page, where you can step through each one frame by frame.

To keep a copy, clone the repository and open `docs/index.html`.

## What ships in this repository

| In this repository | Not in this repository |
| --- | --- |
| The interactive demo, the icons and the film, in `docs` | The private app I use every day, which reads my live sessions |
| The connection to Claude Code, Codex, Mistral Vibe and OpenCode, the MCP server, its sample data and its tests, in `mcp` | Any real project, message or account |

[License and credits](README.md#license)
