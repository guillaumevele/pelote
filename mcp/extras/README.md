# Pelote in a status bar

`pelote waiting --short` prints one line, such as `2 answers, 1 approval`. It names no project. You need the [installed command](../README.md#install-the-command) and [connected tools](../README.md#connect-your-tools).

## What the line says

| You see | It means |
| --- | --- |
| `2 answers` | Questions, plans and forms that were reported and not closed. A question noticed in plain chat counts too, and that one is a guess. |
| `1 approval` | A tool asked to do something. If you just said yes, it may stay until the command ends. Codex may also review it itself. |
| `1 to check` | The tool stopped, or went silent, before an answer was seen |
| `Codex not heard` | Pelote cannot be sure about this tool. More may be waiting. |
| `Codex reports elsewhere` | Its settings belong to another Pelote folder |
| `1 wait not read`, `plan.json not read` | Something is there, and Pelote cannot read it |
| `3 imported` | Decisions from [your lists](../README.md#your-other-decisions-in-the-same-list), always last |
| `Pelote: not connected` | No tool is connected, and no report, choice or list waits |
| `Pelote: cannot read` | Pelote cannot read its own folder |
| `Pelote: error` | Written by the setups below: the command was not found, or it failed |
| Nothing | No wait was reported, and every connected tool was heard |

**The number is what was reported, not a proven total.** When Pelote is not sure, the line says so in words after the number, and it never prints a zero. So keep the whole line: a bar that cuts it, or a script that keeps only the number, hides the doubt.

## tmux

Add this to `~/.tmux.conf`, then run `tmux source-file ~/.tmux.conf`:

```tmux
set -g status-right-length 120
set -g status-right '#(pelote waiting --short || echo "Pelote: error") %H:%M'
```

It takes the place of what you had on the right, and keeps the time. Without the first line, tmux cuts the right side after 40 characters. It reads the line again every 15 seconds: `status-interval` changes that.

## SwiftBar or xbar, on macOS

[pelote.10s.sh](pelote.10s.sh) shows the line in the menu bar, and the whole list in its menu. That list names your projects, and shows your questions if you chose `--show-questions`: think of it before you share your screen. When nothing waits, the bar says `Pelote`.

For SwiftBar, put your own plugin folder in the first line:

```sh
plugins="$HOME/SwiftBar"
install -m 755 "$(npm root -g)/pelote-cli/mcp/extras/pelote.10s.sh" "$plugins/"
```

For xbar:

```sh
install -m 755 "$(npm root -g)/pelote-cli/mcp/extras/pelote.10s.sh" "$HOME/Library/Application Support/xbar/plugins/"
```

Then refresh the plugins in the app. To run it less often, rename your copy, for example to `pelote.1m.sh`. If the bar says `Pelote: error`, its menu says why: a menu bar app may not find `pelote` or `node`. Write their folder at the top of your copy, where the comment says.

## Waybar, on Linux

Add `"custom/pelote"` to one of your `modules-left`, `modules-center` or `modules-right` lists, and this module to the same file, `~/.config/waybar/config` or `config.jsonc`:

```jsonc
"custom/pelote": {
  "exec": "pelote waiting --short || echo 'Pelote: error'",
  "interval": 10,
  "escape": true
}
```

Keep the part after `||`: Waybar hides a module whose command fails, and that would look calm. It also hides this one when nothing waits.

## If the bar and your terminal disagree

A bar starts with its own environment. In the setup for tmux or Waybar, replace only `pelote waiting --short`, and keep what follows it. In the menu bar script, use the two places at the top.

- **Another `PATH`.** The command, or the `node` it needs, may not be found. Put the folder that `dirname "$(command -v pelote)"` prints in your terminal before the command. For example: `PATH=$HOME/.local/bin:$PATH pelote waiting --short`.
- **Another Pelote folder.** If you set `PELOTE_HOME`, set it there too: `PELOTE_HOME=$HOME/.pelote-work pelote waiting --short`.

The commands and the script are tested without the bars themselves: Pelote runs them as the guide of each one describes, for [tmux](https://man.openbsd.org/tmux.1#STATUS_LINE), [SwiftBar](https://github.com/swiftbar/SwiftBar#creating-plugins), [xbar](https://github.com/matryer/xbar-plugins/blob/main/CONTRIBUTING.md) and [Waybar](https://github.com/Alexays/Waybar/wiki/Module:-Custom).
