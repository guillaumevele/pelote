// pelote next: brings the tmux client to the pane of the next session that waits. It changes what is shown, and never types or answers.
import { execFileSync } from 'node:child_process';
import { clientNames, describe, isDone, plain } from './live.mjs';
import { outside, program } from './programs.mjs';

// Each program is asked with fixed words, and a pane by its number: tmux runs what some signs in a name contain.
const limit = { encoding: 'utf8', timeout: 5000, maxBuffer: 20_000_000 };
const ps = (...args) => execFileSync('/bin/ps', args, { ...limit, env: { TZ: 'UTC', LC_ALL: 'C' }, stdio: ['ignore', 'pipe', 'ignore'] });

// "front" means that the process is among those that the terminal listens to now.
export const processesOf = text => new Map(text.split('\n').flatMap(line => {
  const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(\S+)\s+(\S+)\s+(.*?)\s*$/);
  return m ? [[+m[1], { parent: +m[2], started: m[3].replace(/\s+/g, ' '), tty: m[4], front: m[5].includes('+'), name: m[6].toLowerCase() }]] : [];
}));
export const panesOf = text => text.split('\n').flatMap(line => {
  const m = line.match(/^(%\d+) (\/dev\/\S+) (\d+) ([01])$/);
  return m ? [{ id: m[1], tty: m[2], pid: +m[3], dead: m[4] === '1' }] : [];
});

// Such a process answers for windows that are elsewhere. Codex starts one for all its windows, and none of them is named in the note.
const servers = {
  codex: words => words.some(word => ['app-server', 'mcp-server'].includes(word)),
  // Just after the name of the program: "web" is also a word of many prompts.
  opencode: words => ['serve', 'web', 'acp'].includes(words[words.findIndex(word => /opencode[^/]*$/i.test(word)) + 1])
};

// The pane of a wait, or only the place to look at. The note names a process: each of these must agree, because its number may belong to another one since.
export function locate({ pid, started, client, process: name = client }, processes, panes, wordsOf) {
  const owner = processes.get(pid);
  if (!owner || !started || owner.started !== started) return { where: 'terminal not known' };
  const serves = at => servers[client]?.(wordsOf(at));
  // ps may give no words, or only the name between signs: then it may be such a server.
  const unread = words => /^\s*(?:[([]\S*[)\]]\s*)?$/.test(words.join(' '));
  if (servers[client] && unread(wordsOf(pid)) || serves(pid)) {
    const fronts = [...processes].filter(([at, { front, name: seen }]) => front && seen.includes(name) && !serves(at)).map(([, { tty }]) => '/dev/' + tty);
    const maybe = panes.filter(pane => !pane.dead && fronts.includes(pane.tty)).map(pane => pane.id);
    return maybe.length ? { where: `maybe tmux pane ${maybe.join(' or ')}`, maybe } : { where: 'window not known' };
  }
  if (!/^(?:pts\/\d+|tty\w+)$/.test(owner.tty)) return { where: 'not in a terminal' };
  const mine = panes.filter(pane => pane.tty === '/dev/' + owner.tty);
  if (!mine.length) return { where: `terminal ${owner.tty}` };
  const parents = new Set();
  for (let at = pid; processes.has(at) && !parents.has(at); at = processes.get(at).parent) parents.add(at);
  if (mine.length > 1 || mine[0].dead || !parents.has(mine[0].pid)) return { where: `terminal ${owner.tty}, pane not sure` };
  // Vibe reports through a child of its own, and the terminal listens to the parent. The name keeps the shell of a suspended client out.
  if (![...parents].some(at => processes.get(at).front && processes.get(at).tty === owner.tty && processes.get(at).name.includes(name))) return { where: `tmux pane ${mine[0].id}, behind another program` };
  return { pane: mine[0].id };
}

// A list, a report or a choice has no session to go to: the last one is answered on the page.
const waits = row => !row.quiet && !row.reviewed && !isDone(row) && !['list', 'report', 'ask'].includes(row.kind);

// Oldest first, as in the list. From a pane that waits itself, the one after it.
// When that one cannot be found for sure, the person chooses: going to another one would hide it.
export function choose(rows, find, here, asked) {
  // Several questions in one pane are one place. A server has one number for all its windows: there, each project keeps its line.
  const sessions = new Map();
  for (const row of rows.filter(waits)) {
    const found = find(row), key = found.pane ?? JSON.stringify([row.pid ?? row.key, row.place]);
    if (!sessions.has(key)) sessions.set(key, { row, ...found });
  }
  const all = [...sessions.values()];
  if (asked) return all.some(({ pane, maybe }) => pane === asked || maybe?.includes(asked)) ? { pane: asked } : { sessions: all };
  // In front of the only window it can be, the person has seen it. With two, it may be the other one.
  const seen = ({ pane, maybe }) => Boolean(here) && (pane === here || maybe?.length === 1 && maybe[0] === here);
  const last = all.findLastIndex(seen), next = [...all.slice(last + 1), ...all.slice(0, last + 1)].find(one => !seen(one));
  if (!next) return all.length && all.every(({ pane }) => pane) ? { already: true } : { sessions: all };
  return next.pane ? { pane: next.pane } : { sessions: all };
}

// "moved": the client now shows the pane. "said": what to print otherwise, or nothing when no session waits.
export function next(rows, { asked, me, ago }) {
  const file = program('tmux'), inside = Boolean(process.env.TMUX);
  const tmux = (...args) => execFileSync(file, args, { ...limit, ...outside(), stdio: ['ignore', 'pipe', 'pipe'] });
  const ask = (...args) => { try { return tmux(...args); } catch { return ''; } };
  if (!rows.some(waits)) return {};
  let processes = new Map();
  try { processes = processesOf(ps('-axo', 'pid=,ppid=,lstart=,tty=,stat=,comm=')); } catch { /* nothing is sure then */ }
  const panes = file ? panesOf(ask('list-panes', '-a', '-F', '#{pane_id} #{pane_tty} #{pane_pid} #{pane_dead}')) : [];
  const wordsOf = pid => { try { return ps('-o', 'args=', '-p', String(pid)).trim().split(/\s+/); } catch { return []; } };
  const here = inside && file ? ask('display-message', '-p', '#{pane_id}').trim() : undefined;
  const { pane, already, sessions } = choose(rows, row => locate(row, processes, panes, wordsOf), here, asked);
  if (already) {
    // In the status line: text in the pane would cover the question.
    ask('display-message', 'Pelote: no other session waits');
    return { moved: true };
  }
  const line = ({ row, pane, where }) => `  ${plain(row.title)}  ${plain(describe({ ...row, text: undefined }, true))}  ${ago(row.at)}  ${pane ? `tmux pane ${pane}` : where}`;
  if (pane && inside) {
    try { tmux('switch-client', '-t', pane); return { moved: true }; } catch (error) {
      return { said: `tmux could not go to pane ${pane}: ${plain(String(error.stderr || error.message)).trim()}` };
    }
  }
  if (pane) return { said: `Nothing was opened, because this terminal is not inside tmux. The session is in tmux pane ${pane}. To see it here:\n  tmux attach -t '${pane}'` };
  const found = [...new Set(sessions.flatMap(({ pane, maybe }) => pane ?? maybe ?? []))];
  return { said: [
    asked ? `Nothing was opened: no session surely waits in pane ${asked}.` : 'Nothing was opened, because Pelote is not sure where the next session is.',
    ...sessions.map(line),
    ...found.length ? ['To go to one of them:', ...found.map(pane => `  ${me} next ${pane}`)] : []
  ].join('\n') };
}
