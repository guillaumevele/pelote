# What changed

After each update, run `pelote connect` again with the options you chose: until then, your tools keep the hooks of the version before. If you used `pelote setup`, run it again too.

## 1.6.0

The hooks are the same as in 1.5.2: if you come from that version, there is nothing to connect again. Close the `pelote open` that still runs, and start it again: the page of 1.5.2 does not show a question with `--alt`.

New:

- `pelote demo --ask` opens a real choice between three covers, and shows your answer in the terminal.
- `pelote setup` teaches Claude Code and Codex to show you choices with `pelote ask`. It shows each file that it adds and what it allows, asks first, and changes no file of yours. `pelote disconnect` takes it out.
- A plugin gives the same instructions to Claude Code, Codex and Antigravity, without any permission. [The plugin](plugins/pelote/README.md)
- [Privacy](PRIVACY.md) says in one page what Pelote keeps, and who receives something.
- `pelote ask` says when no Pelote runs, or when its page seems closed, and gives the command to open it. Its standard output, its JSON and its exit codes are the same.
- `--alt "WORDS"`, after an `--image`, says what the image shows. A screen reader reads it with the choice, and the enlarged image shows it.
- A screenshot of a whole page opens at its own size, and you scroll to read it. Any image that is larger than the window has a button for that.

Changed:

- The guide no longer tells you to open the folder of the questions to Codex with `--add-dir`. An agent that can write there can also write an answer in your place. If you start Codex that way, stop, and run `pelote setup`.
- After a mistake in a command, Pelote says what is wrong, and no longer prints the whole help after it. `pelote open --help` shows the help of that command only, and no line is longer than 80 columns.

Corrected:

- The page of `pelote open` can be enlarged again, with the keyboard and with two fingers.
- Questions and texts in Arabic or Hebrew are shown in their own direction.
- A screen reader says that a choice has come, and that the question under your eyes has ended. A comment that was not sent stays on the screen.
- A comment of more than 1,000 characters was cut without a word when you pasted it. Now nothing is cut: the page says how many characters to take out.
- When Pelote was closed or started again, its old page said to try again, which could not work. It now says to open the new address.
- Three long texts no longer go into three very thin columns.
- `pelote ask` says in which folder it did not find an image.
- The spaces that begin the lines of a text are kept. Two choices that are the same are refused.
- An image that is cut short is refused, and no longer shown as a broken one.
- After a reader that was killed, the next `pelote ask --wait` ends within a few seconds, and no longer after its whole time.
- When the disk is full, the page says so.
- The guide gives Mistral Vibe 3.2.10 and OpenCode 1.19.6 as the last versions tried on macOS too.
- One test of the plan limits failed with the Python of Apple. Nothing changes in what you install.

## 1.5.2

The hooks are the same as in 1.5.1: if you come from that version, there is nothing to connect again. Close the `pelote open` that still runs, and start it again.

Corrected:

- On a slow computer, `pelote ask --wait` could say `waiting` when the answer was there, if another reader had just put it back. Nothing was lost: the next `--wait` gave it. It now looks a last time.
- For an instant, the page could still show a question whose answer an agent was taking. A click at that moment saved nothing.
- While `disconnect` erased a question that already had an answer, a click at that very moment could be saved as a second one. The question now goes away in one go.
- An answer given the day after its question could be erased, if its agent could not print it at the very moment of the daily cleaning.
- Large images, which Chrome would not prepare all at once, were said to be impossible to show, and could not be chosen: two of four at 24 million points, or six of sixteen photos of 12 million on the home page. They are now prepared one after the other, up to the limit of 50 million.
- With only OpenCode or Mistral Vibe connected, the page no longer says to start `claude` or `codex`: it says when a project of these tools appears.
- `pelote waiting --json` named a command that the installed Pelote does not have. It now gives the one that works in your terminal.
- `pelote ask` and `pelote report` say what is wrong in the line that was typed, and no longer print the whole help.
- `pelote add` says apart that a file is not there, that it cannot be read, which field to fix, or that Pelote cannot write. The help says that `refresh` needs a copy of the code.
- `pelote open` no longer promises a notification for your agents when none is connected. It gives the command to connect them.
- The guide gives Mistral Vibe 3.2.10 and OpenCode 1.19.6 as the last versions tried: the test that follows them from `connect` to `disconnect` passes with both on Linux. On macOS, the last ones tried are still 3.2.9 and 1.16.2.

## 1.5.1

Run `pelote connect` again after this update, with the options you chose: one correction is in the file that your tools start. The lines in your settings stay the same, so Codex should not ask you to review them again. Then close the `pelote open` that still runs, and start it again.

Changed:

- The home page shows the images of a question in small, on its card. The button still opens them in full.
- The license of the repository is now the plain [Apache License 2.0](LICENSE), and covers the README and the guides too. The name and the artwork stay reserved: [the list](ARTWORK.md).
- The README begins with `pelote ask`, and is a third shorter.
- On the page of a question, the path at the top names the project, and the button to send ends where the choices end.

Corrected:

- `pelote ask` left a question that nobody could read the answer of, when it was stopped or could not print the identifier. The identifier now goes out first. If it cannot, nothing is asked, and it says so.
- A computer whose clock went back by more than a day lost the answers that still waited for their agent. The time of `--wait` no longer follows that clock either.
- While `connect` waits for your yes, a settings file that you protect, or a link that you move, is now left alone.
- When the folder of the waits refuses a new one, Pelote says that a wait may be missing.
- The guide told you to let an agent in a sandbox write in all of `~/.pelote`. Your hooks run from there, outside the sandbox: [for `pelote report`](mcp/README.md#from-a-script-or-another-agent), give it `~/.pelote/reports` only. If you gave it more, take that back.

## 1.5.0

The hooks are the same as in 1.4.2: if you come from that version, there is nothing to connect again. Close the `pelote open` that still runs, and start it again: the page of 1.4 or earlier does not show the choices of `pelote ask`.

New:

- `pelote ask`: an agent shows 2 to 4 images or texts side by side on the page of `pelote open`, and gets back the one that you click, or `none`, with your comment. Each image can be enlarged first. `--context` says what it was doing, and why it stopped. Pelote never answers for you: no answer is never a yes, and an answer is given only once.
- The page could only read. It now saves that choice, in the Pelote folder only.
- In tmux, `pelote next` goes to the next session that waits. When it is not sure which pane that is, it opens nothing and shows the choices. It never types. Codex does not say which of its windows asks, so there you choose.

## 1.4.2

Run `pelote connect` again after this update, with the options you chose: two corrections are in the files that your tools start. Until then, the hooks of the version before go on as they were. The lines in your settings stay the same, so Codex should not ask you to review them again.

New:

- Pelote is on npm, under the name `pelote-cli`: `npm install -g pelote-cli@1.4.2`. The command is still `pelote`, and Git is no longer needed. If you installed Pelote from GitHub, first run `npm uninstall -g pelote`: your connected tools stay as they are.

Corrected:

- The end of a turn was missed if Claude Code or Codex put other spaces in what they report. Neither does today.
- A request made just before the computer went to sleep could be lost when it woke up.
- A `hooks.toml` of Mistral Vibe damaged after `connect` is now said, with the line to correct. Vibe may then run no hook at all, and Pelote kept saying that it was heard.
- In `pelote waiting`, a question asked in chat more than an hour ago, in a session that Pelote could not check, was listed twice.
- When Pelote closes what Grok or Vibe left behind, it checks each program again just before it stops it, in case another one took its number.
- After an import of issues, the command to read GitHub again was one that the installed `pelote` cannot run. It is now the one of the copy of the code.
- `pelote open` said that it changes nothing. It changes no settings, and notes its own process number once you are connected. The MCP server said that a question in plain text is never seen: one at the end of a turn of Claude Code or Codex is guessed.

## 1.4.1

The hooks are the same as in 1.4.0: if you come from that version, there is nothing to connect again.

**Security: do not start Pelote with `npx` inside a project that you do not trust.** `npx` obeys the folder it starts in. With a `.npmrc` or a `node_modules/.bin` made for it, such a project could make the `npx` line of 1.4.0 and earlier run one of its own programs, before Pelote or in its place. This is how `npx` works, so Pelote cannot prevent it once the line has started. What changed is the line: in the guides and in what Pelote prints, it now begins with `cd &&`, which leaves the project first. If you saved an older line, add it. The installed `pelote` command does not have this problem.

Corrected:

- A tool that had stopped, but that its parent program had not cleared yet, could still be counted as waiting. It is now under "to check".
- Reading the plan limits of Grok could leave an MCP server running each time, when Claude Code or Cursor had one set up. Pelote now opens Grok without those servers, and closes what Grok or Vibe left behind, once it had a few seconds to finish. A restart of the computer ends the servers left by earlier versions.
- `connect` leaves a damaged `hooks.toml` of Mistral Vibe as it is, and gives the line to correct. 1.4.0 could add its lines to it, and Vibe would then run none of them.
- The guide said that the note of an ended turn goes after about a day. In a session that you leave open, it stays until the next event of that session, with the text of its question if you chose `--show-questions`.
- The guide now says, where you connect, that sessions already open are not followed, and that OpenCode may first show an empty screen. It also says which command needs a copy of the code, and that `pelote open` always shows the text of a `pelote report`.
- [SECURITY.md](SECURITY.md) says what Pelote reads, writes and sends. The [limits](mcp/LIMITS.md#what-pelote-cannot-see) now say that an agent in a container or on another computer is not followed.
- A picture of the README said that `pelote open` writes nothing. It changes no settings, and notes its own process number once you are connected.

## 1.4.0

**Security: update if you have 1.3.1 or earlier.** `pelote connect` looks for your tools on the PATH, and runs each one to read its version. When it was started through `npx` in a folder with a `node_modules/.bin`, or when the PATH had a relative folder, it could run a program of that folder named `claude`, `codex`, `vibe` or `opencode`. A project from someone else could hold such a program. Pelote no longer runs a program from these places.

New:

- A notification when a new wait lasts, while `pelote open` runs, even with the page closed. `pelote notify` shows one right away.
- `pelote open` can go on in the background, and only one Pelote notifies at a time.
- Pelote says when an event of a tool cannot be read, when a tool is newer than the last version tried, and when the hooks are those of another version.
- A question just before a final list of choices is noticed.
- Setups for tmux, SwiftBar, xbar and Waybar, and a shorter guide.
- `pelote --version`.

Corrected:

- Many sessions no longer slow an agent down.
- When `connect` cannot edit your settings, because they are read-only or damaged for example, it leaves them as they are and says why. Empty settings are accepted. With `sudo` in your own home, it changes nothing.
- "Finished" is now "Turn ended": Pelote knows that the turn ended, not that the work is done.
