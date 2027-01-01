#!/bin/sh
# Pelote in the macOS menu bar, for SwiftBar or xbar. "10s" in the file name is how often it runs.
# <xbar.title>Pelote</xbar.title>
# <xbar.version>v1.0</xbar.version>
# <xbar.author>Guillaume Velé</xbar.author>
# <xbar.author.github>guillaumevele</xbar.author.github>
# <xbar.desc>See which coding agent waits for you.</xbar.desc>
# <xbar.dependencies>node,pelote</xbar.dependencies>
# <xbar.abouturl>https://github.com/guillaumevele/pelote</xbar.abouturl>

# A menu bar app may not know the PATH of your terminal. If the bar says "Pelote: error",
# write here the folder that this command prints in your terminal: dirname "$(command -v pelote)"
folder=

# If you chose another Pelote folder, remove the "#" and write it here:
# export PELOTE_HOME="$HOME/.pelote-work"

PATH="${folder:+$folder:}$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin"
export PATH

# These apps read what follows a "|" as an order, such as a program to run. A question may hold one.
safe() { tr '|' '/'; }

# Never an empty bar: it would look the same when this file fails.
line=$(pelote waiting --short 2>/dev/null) || line=${line:-Pelote: error}
printf '%s\n' "${line:-Pelote}" | safe

# The menu: the whole list, with its doubts. An empty line becomes a separator.
echo '---'
pelote waiting 2>&1 | safe | sed -e 's/$/ | font=Menlo size=12 length=120 trim=false ansi=false emojize=false/' -e 's/^ | font=.*/---/'
exit 0
