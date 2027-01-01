// The notifications of "pelote open": sent by its own process, so that they come with the page closed or asleep.
// They name the project, the tool and the kind of wait. Never the text of a question.
import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clean, clientNames, isOpen } from './live.mjs';
import { outside, program } from './programs.mjs';

const listed = words => words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0];
// Each line stays true if the person answered a moment ago.
const lines = {
  question: tool => `A question is waiting in ${tool}.`, plan: tool => `A plan to review is waiting in ${tool}.`, form: tool => `A form to fill in is waiting in ${tool}.`,
  turn: tool => `${tool} may have a question for you.`, report: () => 'A script reported that it is waiting.', ask: () => 'A choice is waiting for you on the page of Pelote.',
  approval: tool => `An action needs your approval in ${tool}.`, asked: tool => `${tool} asked for an approval 30 seconds ago.`
};
// What surely waits. A question read in a message is a guess, and Vibe and Codex never say that an action was approved.
const sure = row => row.kind !== 'turn' && isOpen(row);

// One notification for everything that came together. The names stay apart from the sentence: on Linux, some desktops read signs of HTML in it.
export function wording(rows) {
  const names = [...new Set(rows.map(row => row.title))].map(name => clean(name, 40)), tools = [...new Set(rows.map(row => clientNames[row.client] ?? (row.client === 'ask' ? 'the page of Pelote' : 'a script')))];
  return {
    project: names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : listed(names),
    body: rows.length > 1 && rows.every(row => row.client === 'report') ? `${rows.length} requests were reported by scripts.` : rows.length > 1 ? rows.every(sure) ? `${rows.length} requests are waiting in ${listed(tools)}.` : `${rows.length} requests came from ${listed(tools)}. Some may need nothing from you.`
      : rows[0].kind === 'approval' && !sure(rows[0]) ? lines.asked(tools[0]) : (Object.hasOwn(lines, rows[0].kind) ? lines[rows[0].kind] : lines.question)(tools[0])
  };
}

// For "pelote notify": macOS never tells whether a notification was really shown, so the person looks.
export const example = { project: 'pottery-shop', body: 'A question is waiting in Claude Code. This is only a test.' };

// The names are arguments, never a part of the script: a folder may have any name, even the one of an option.
const script = 'on run argv\ndisplay notification (item 2 of argv) with title "Pelote" subtitle (item 1 of argv)\nend run';

// What this system offers to show a notification, or nothing. "shown" is then told whether the command worked.
export function systemNotifier({ platform = process.platform, path = process.env.PATH, run = execFile } = {}) {
  const send = (command, before, title) => ({ project, body }, shown) => { run(command, [...before, '--', title + project, body], { ...outside(), timeout: 10_000 }, error => shown(!error)); };
  if (platform === 'darwin') return send('/usr/bin/osascript', ['-e', script], '');
  const file = program('notify-send', path);
  if (file) return send(file, ['--app-name=Pelote'], 'Pelote · ');
}

// Two windows of Pelote would say everything twice: the first one notes its number in the Pelote folder, and the other one stays silent until it is gone.
const startOf = pid => { try { return execFileSync('/bin/ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' }, stdio: ['ignore', 'pipe', 'ignore'] }).trim().replace(/\s+/g, ' '); } catch { return ''; } };
const noteOf = home => join(home, 'notifier.json');
// Erased only when it is a note of Pelote, or nothing at all: PELOTE_HOME may be a folder that holds other things.
export function dropNote(home) {
  try { if (/^(\{"pid":\d+,"started":"[^"]*"\})?$/.test(readFileSync(noteOf(home), 'utf8'))) unlinkSync(noteOf(home)); } catch { /* none, or out of reach */ }
}
export function onlyOne(home) {
  const file = noteOf(home), me = { pid: process.pid, started: startOf(process.pid) };
  let known;
  const noted = () => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
  const holder = () => {
    const text = noted();
    try {
      const { pid, started } = JSON.parse(text);
      if (!Number.isSafeInteger(pid) || pid < 2) return;
      try { process.kill(pid, 0); } catch (error) { if (error.code !== 'EPERM') return; }
      // The number of a program that ended may belong to another one since. Looked at once for each note.
      if (known !== text && pid !== me.pid && started !== startOf(pid)) return;
      known = text;
      return pid;
    } catch { /* none, or damaged */ }
  };
  return {
    // The number of the Pelote that notifies, if it is another one. Without one, this one takes the place.
    other() {
      let pid = holder();
      if (pid === undefined) {
        dropNote(home);
        try { writeFileSync(file, JSON.stringify(me), { flag: 'wx', mode: 0o600 }); } catch { /* another one was faster, or nothing can be written here: then twice is better than never */ }
        pid = holder();
      }
      return pid === me.pid ? undefined : pid;
    },
    leave() { if (holder() === me.pid) dropNote(home); }
  };
}
