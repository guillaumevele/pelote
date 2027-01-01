# What changed

After each update, run `pelote connect` again with the options you chose: until then, your tools keep the hooks of the version before.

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
