// The notifications of "pelote open": sent by its own process, so that they come with the page closed or asleep.
// They name the project, the tool and the kind of wait. Never the text of a question.
import { execFile } from 'node:child_process';
import { clean, clientNames, isOpen } from './live.mjs';
import { outside, program } from './programs.mjs';

const listed = words => words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0];
// Each line stays true if the person answered a moment ago.
const lines = {
  question: tool => `A question is waiting in ${tool}.`, plan: tool => `A plan to review is waiting in ${tool}.`, form: tool => `A form to fill in is waiting in ${tool}.`,
  turn: tool => `${tool} may have a question for you.`, report: () => 'A script reported that it is waiting.',
  approval: tool => `An action needs your approval in ${tool}.`, asked: tool => `${tool} asked for an approval 30 seconds ago.`
};
// What surely waits. A question read in a message is a guess, and Vibe and Codex never say that an action was approved.
const sure = row => row.kind !== 'turn' && isOpen(row);

// One notification for everything that came together. The names go in the title alone: on Linux, some desktops read signs of HTML in the rest.
export function wording(rows) {
  const names = [...new Set(rows.map(row => row.title))].map(name => clean(name, 40)), tools = [...new Set(rows.map(row => clientNames[row.client] ?? 'a script'))];
  return {
    title: 'Pelote · ' + (names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : listed(names)),
    body: rows.length > 1 && rows.every(row => row.client === 'report') ? `${rows.length} requests were reported by scripts.` : rows.length > 1 ? rows.every(sure) ? `${rows.length} requests are waiting in ${listed(tools)}.` : `${rows.length} requests came from ${listed(tools)}. Some may need nothing from you.`
      : rows[0].kind === 'approval' && !sure(rows[0]) ? lines.asked(tools[0]) : (Object.hasOwn(lines, rows[0].kind) ? lines[rows[0].kind] : lines.question)(tools[0])
  };
}

// For "pelote notify": macOS never tells whether a notification was really shown, so the person looks.
export const example = { title: 'Pelote · pottery-shop', body: 'A question is waiting in Claude Code. This is only a test.' };

// The names are arguments, never a part of the script: a folder may have any name, even the one of an option.
const script = 'on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run';

// What this system offers to show a notification, or nothing. "shown" is then told whether the command worked.
export function systemNotifier({ platform = process.platform, path = process.env.PATH, run = execFile } = {}) {
  const send = (command, before) => ({ title, body }, shown) => { run(command, [...before, '--', title, body], { ...outside(), timeout: 10_000 }, error => shown(!error)); };
  if (platform === 'darwin') return send('/usr/bin/osascript', ['-e', script]);
  const file = program('notify-send', path);
  if (file) return send(file, ['--app-name=Pelote']);
}
