// Turns the open waits of this computer into a pelote.v1 snapshot. Only reads.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { asksFolder, readAsks } from './ask.mjs';
import { canonical, listsFolder, readLists } from './lists.mjs';
import { damagedLine } from './toml.mjs';

export { canonical };

// One address, so that a link to this folder is not taken for another one.
export const askedHome = () => resolve(process.env.PELOTE_HOME || join(homedir(), '.pelote'));
export const peloteHome = () => canonical(askedHome());
export const clientNames = { claude: 'Claude Code', codex: 'Codex', vibe: 'Mistral Vibe', opencode: 'OpenCode' };
const order = Object.keys(clientNames), ids = order.join('|');
// The variable that moves the settings folder of each client.
export const folderVariable = { claude: 'CLAUDE_CONFIG_DIR', codex: 'CODEX_HOME', vibe: 'VIBE_HOME', opencode: 'OPENCODE_CONFIG_DIR' };
// The file each client opens from this terminal. The one of OpenCode is a plugin, entirely written by Pelote.
export const settingsFile = id => {
  const chosen = process.env[folderVariable[id]];
  if (id === 'opencode') return join(resolve(chosen || join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'opencode')), 'plugins', 'pelote.js');
  return join(resolve(chosen || join(homedir(), '.' + id)), { claude: 'settings.json', codex: 'hooks.json', vibe: 'hooks.toml' }[id]);
};
// The value of that variable for a file that settingsFile gave.
export const settingsFolder = (id, file) => id === 'opencode' ? dirname(dirname(file)) : dirname(file);
// The hooks in that file, in the shape of Claude Code. Vibe and OpenCode hold each command on a line of its own.
// A command that the person wrote in another way is left out: only the lines of Pelote must be understood.
export const hooksIn = (id, text) => ['vibe', 'opencode'].includes(id)
  ? { hooks: { all: [{ hooks: [...text.matchAll(/^(?:command =|  (?:open|close):) (".*"),?$/gm)].flatMap(([, command]) => {
    try { return [{ command: JSON.parse(command) }]; } catch (error) { if (mentions(command)) throw error; return []; }
  }) }] } }
  : JSON.parse(text);
export const hookFile = home => join(home, 'hook.sh');
const hour = 3_600_000;
// Names and questions come from elsewhere: never let them drive the terminal.
export const plain = text => text.replace(/[\p{Cc}\p{Cf}]/gu, ' ');
// A folder may have any name. No sign that hides or turns text, and a length that a line can hold.
export const clean = (text, max = 80) => {
  const letters = [...String(text ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu, ' ').replace(/\s+/g, ' ').trim()];
  return letters.length > max ? letters.slice(0, max - 1).join('') + '…' : letters.join('');
};

// Said when an empty list would be mistaken for "nothing is waiting".
export class NotConnected extends Error {
  constructor(message = 'Pelote is not connected yet. The user can run: node pelote.mjs connect') { super(message); }
}

function list(dir) {
  try { return readdirSync(dir); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}

// One record for each settings folder that connect changed. Without any, nothing is connected.
function records(home) {
  return list(home).flatMap(name => {
    const [, id, folder] = name.match(new RegExp(`^settings-(${ids})-([0-9a-f]{12})\\.json$`)) ?? [];
    if (!id) return [];
    try {
      const row = JSON.parse(readFileSync(join(home, name), 'utf8'));
      if (typeof row.file === 'string') return [{ ...row, id, folder, name }];
    } catch { /* damaged, or not readable */ }
    return existsSync(join(home, name)) ? [{ id, folder, name, damaged: true }] : [];
  }).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

// The settings the client opens now are not the ones that connect changed: a folder was renamed, a link was replaced.
export const strayed = ({ file, asked = file }) => { try { return canonical(asked) !== file; } catch { return false; } };

export const connections = (home = peloteHome()) => records(home).filter(row => !row.damaged);
export const damaged = (home = peloteHome()) => records(home).filter(row => row.damaged);
// After disconnect, a damaged record may stay on disk without its receiver: it no longer counts.
const counted = home => records(home).filter(row => !row.damaged || existsSync(join(home, 'hook.sh')));

export const isConnected = (home = peloteHome()) => counted(home).length > 0;

// Written by "pelote report", from its first use until disconnect.
export const reportsFolder = home => join(home, 'reports');
const reportName = /^[0-9a-f]{12}\.json$/;
// What "pelote report" writes, and nothing else.
export const isReport = note => Object.keys(note ?? {}).join() === 'project,place,at,text' && [note.project, note.text].every(value => typeof value === 'string' && /\S/.test(value)) &&
  /^[0-9a-f]{12}$/.test(note.place) && Number.isFinite(Date.parse(note.at));
// An empty list is worth showing as soon as something can fill it.
export const isUsed = (home = peloteHome()) => isConnected(home) || existsSync(reportsFolder(home)) || existsSync(listsFolder(home)) || existsSync(asksFolder(home));

// Looks in the raw text, where an editor may have written the quote as \u0027.
export const mentions = text => new RegExp(`hook\\.sh(?:'|\\\\u0027) (${ids}) (open|close)`).test(text);
export const quote = text => `'${text.replaceAll("'", "'\\''")}'`;

// The hooks of any Pelote folder, also one that was moved or deleted.
export const ours = hook => typeof hook?.command === 'string' ? hook.command.match(/^\[ ! -f ('.*\/hook\.sh') \] \|\| \/bin\/sh \1 ([a-z]+) (?:open|close) [0-9a-f]{12}(?: text)?$/s)?.[1] : undefined;
// Another Pelote folder that still works owns its hooks: neither connect nor disconnect touches them.
export const elsewhere = (hook, home) => {
  const file = ours(hook)?.slice(1, -1).replaceAll("'\\''", "'");
  return file && existsSync(file) && canonical(file) !== canonical(hookFile(home)) ? dirname(file) : undefined;
};
export const otherHome = (data, home) => Object.values(data.hooks ?? {}).flat().flatMap(group => Array.isArray(group?.hooks) ? group.hooks : [])
  .map(hook => elsewhere(hook, home)).find(Boolean);

// The settings in use may report to a Pelote folder that this terminal does not know: PELOTE_HOME differs.
// Not for settings with a record here: deaf() speaks of them.
export function reportsElsewhere(home = peloteHome()) {
  return Object.entries(clientNames).flatMap(([id, name]) => {
    try {
      const file = settingsFile(id), other = otherHome(hooksIn(id, readFileSync(file, 'utf8')), home);
      return other && !connections(home).some(row => row.file === canonical(file)) ? [{ name, file, state: 'elsewhere', other }] : [];
    } catch { return []; }  // Absent, or not plain JSON: said by the other checks.
  });
}

function short(path) {
  const user = resolve(homedir());
  return path.startsWith(user + '/') ? '~' + path.slice(user.length) : path;
}

// What Pelote is connected to, and what it is not. It never guesses which settings someone uses.
// The addresses are for the terminal only.
export function connected(home = peloteHome(), paths = false) {
  const all = records(home);
  if (!isUsed(home)) return;
  const yes = [], no = [];
  for (const [id, name] of Object.entries(clientNames)) {
    const mine = all.filter(row => row.id === id), known = mine.filter(row => !row.damaged);
    // Most people have neither Vibe nor OpenCode: name them once they were used here.
    if (!mine.length) { if (['claude', 'codex'].includes(id) || existsSync(settingsFolder(id, settingsFile(id)))) no.push(name); }
    else if (known.length) yes.push(`${name} (${paths ? known.map(row => short(settingsFolder(id, row.asked ?? row.file)) + (deaf(home, row) ? ' [not heard, see above]' : '')).sort().join(', ')
      : known.length + (known.length > 1 ? ' settings folders' : ' settings folder')})`);
  }
  return { yes: yes.join(', '), no: no.join(', '), lists: readLists(home) };
}

// The hooks that report to this Pelote folder, for these settings. Those of another one do not count.
export function countHooks(data, home, id, folder) {
  const start = `/bin/sh ${quote(join(home, 'hook.sh'))} ${id} `;
  return Object.values(data?.hooks ?? {}).flat().flatMap(group => group?.hooks ?? [])
    .filter(hook => typeof hook?.command === 'string' && hook.command.includes(start) && hook.command.includes(` ${folder}`)).length;
}

// Where the person turned the hooks off, in the words to look for. Codex has that choice in the file beside, as its own "features list" reads it.
// Only the plain forms: a choice made in a project, a profile or by an organization is not seen here.
export function hooksOff(id, file, data) {
  if (data?.disableAllHooks === true) return 'disableAllHooks';
  if (id !== 'codex') return;
  let text, table = '';
  try { text = readFileSync(join(dirname(file), 'config.toml'), 'utf8'); } catch { return; }
  for (const line of text.split('\n')) {
    table = line.match(/^\s*\[+\s*([^\]]+?)\s*\]/)?.[1] ?? table;
    if (/^\s*["']?(?:codex_)?hooks["']?\s*=\s*false\b/.test(line) && table === 'features' ||
      !table && /^\s*features\s*(?:\.\s*|=\s*\{(?:.*[,\s])?)(?:codex_)?hooks\s*=\s*false\b/.test(line)) return 'hooks = false in config.toml';
  }
}

const deaf = (home, row, paths) => broken(home, row, paths) ?? unknown(home, row) ?? silent(home, row);

// An event came and was not noted: its shape is not one that Pelote knows, or its receiver did not reach its end. Left by hook.sh.
function unknown(home, { id, folder }) {
  let why;
  try { why = readFileSync(join(home, `unread-${id}-${folder}`), 'utf8'); } catch (error) { if (error.code === 'ENOENT') return; }
  return why === 'shape' ? `An event of ${clientNames[id]} cannot be read, so a wait may be missing. This tool may have changed: update Pelote first. Run connect again.`
    : `An event of ${clientNames[id]} was lost, so a wait may be missing. Look in the tool: the disk may be full, or Node.js may not start. Run connect again.`;
}

// Nothing is wrong: no session was opened since connect, as far as Pelote knows.
function silent(home, { id, folder }) {
  if (existsSync(join(home, `heard-${id}-${folder}`))) return;
  return id === 'codex' ? 'Codex has not reported since connect. Open it and trust the Pelote hooks when it asks, or type /hooks.'
    : `${clientNames[id]} has not reported since connect. Sessions opened before connect may need a restart.`;
}

function broken(home, { id, folder, file, asked, hooks, damaged }, paths) {
  const name = clientNames[id];
  const place = paths ? ` in ${home}` : '';  // An agent does not need the address.
  if (damaged) return `Pelote cannot read its note about ${name}${place}, so it does not know what is waiting there. Run connect again.`;
  const moved = `The settings of ${name} moved since connect, so its silence proves nothing. Run disconnect, then connect again in each settings folder.`;
  if (strayed({ file, asked })) return moved;
  let text, data;
  try { text = readFileSync(file, 'utf8'); data = hooksIn(id, text); } catch (error) {
    if (error.code === 'ENOENT') return moved;
    return `The settings of ${name} cannot be read, so its silence proves nothing.`;
  }
  const bad = id === 'vibe' && damagedLine(text);
  if (bad) return `Line ${bad} of the settings of ${name} is damaged, so ${name} may run no hook at all. Correct it: until then, its silence proves nothing.`;
  let found = 0, any = 0;
  try { found = countHooks(data, home, id, folder); any = countHooks(data, home, id, ''); } catch { /* hooks of a shape nobody knows */ }
  if (!found && any) return moved;  // Written for another settings folder.
  if (!found) return Object.values(data?.hooks ?? {}).flat().flatMap(group => group?.hooks ?? []).some(ours) ? `${name} now reports to another Pelote folder${paths ? ` than ${home}` : ''}, so its silence here proves nothing.`
    : `${name} no longer has the Pelote hooks in its settings. Run connect again.`;
  if (found < hooks) return `Some Pelote hooks are missing from the settings of ${name}, so its silence proves nothing. Run connect again.`;
  const off = hooksOff(id, asked ?? file, data);
  if (off) return `Hooks are turned off in the settings of ${name} (${off}), so it reports nothing.`;
  try {
    accessSync(join(home, 'waits'), constants.W_OK | constants.X_OK);
    for (const part of ['hook.sh', 'receive.mjs']) accessSync(join(home, part), constants.R_OK);
  } catch { return `Pelote cannot note anything${place}. Run connect again.`; }
  try {
    const node = readFileSync(join(home, 'hook.sh'), 'utf8').match(/^node='(.*)'$/m)?.[1].replaceAll("'\\''", "'");
    if (node) accessSync(node, constants.X_OK);
  } catch { return `The Node.js that Pelote used is gone, so ${name} may not be heard. Run connect again.`; }
}

// Each settings folder that connect changed, with the addresses it goes by, and whether it is heard. For "pelote open".
export const listening = (home = peloteHome()) => counted(home).map(row => ({ tool: row.id,
  folders: row.damaged ? [] : [...new Set([row.asked ?? row.file, row.file])].map(file => settingsFolder(row.id, file)),
  state: broken(home, row) ? 'broken' : silent(home, row) ? 'unheard' : 'heard' }));
// Something that should be shown cannot be read: silentClients says what.
export const unreadable = (home = peloteHome()) => unread(home).length > 0 || counted(home).some(row => unknown(home, row)) || readLists(home).some(({ lost }) => lost);

// Terminal only. One clock per settings folder, even when a sibling is silent.
export function lastHeard(home = peloteHome()) {
  const all = connections(home);
  const last = [];
  for (const { id, folder, asked, file } of all) {
    try {
      const at = statSync(join(home, `heard-${id}-${folder}`)).mtime.toISOString();
      const multiple = all.some(other => other.id === id && other.folder !== folder);
      const profile = multiple ? ` (${plain(short(settingsFolder(id, asked ?? file)))})` : '';
      last.push({ name: clientNames[id] + profile, at });
    } catch { /* never heard */ }
  }
  return last.sort((a, b) => a.name.localeCompare(b.name));
}

// The notes that are there and cannot be read. One that goes away between two reads was answered.
function unread(home) {
  const asks = [];
  try { readAsks(home, asks); } catch { asks.push(asksFolder(home)); }
  return [...asks, ...[[join(home, 'waits'), new RegExp(`^(${ids})-.*\\.json$`)], [reportsFolder(home), reportName]].flatMap(([folder, own]) => {
    try {
      return list(folder).filter(name => own.test(name)).map(name => join(folder, name)).filter(file => {
        try { JSON.parse(readFileSync(file, 'utf8')); } catch (error) { return error.code !== 'ENOENT'; }
        return false;
      });
    } catch { return [folder]; }
  })];
}

export const silentNames = (home = peloteHome()) =>
  [...new Set(counted(home).filter(row => deaf(home, row)).map(({ id }) => clientNames[id]))].sort();

// Connected settings that Pelote cannot hear: their silence proves nothing.
// The terminal gives "command", which writes the line that connects one row again. It also sees the addresses.
export function silentClients({ home = peloteHome(), command } = {}) {
  const paths = Boolean(command);
  const all = counted(home);
  const lines = all.flatMap(row => {
    const why = deaf(home, row, paths);
    if (!why) return [];
    const several = all.filter(({ id }) => id === row.id).length > 1;
    const again = ' Run connect again.', run = paths && row.asked && why.endsWith(again);
    return [(run ? why.slice(0, -again.length) : why) + (several ? paths ? ` Settings: ${row.file ?? row.name}` : ' This is about one of its settings folders.' : '') +
      (run ? ` Run: ${command(row)}` : '')];
  });
  for (const file of unread(home)) lines.push('A wait cannot be read, so it is not shown.' + (paths ? ` See the rights of ${file}` : ''));
  for (const { name, address, lost, unsure } of readLists(home)) if (lost) lines.push(`The list ${name} cannot be read, so its decisions are not shown.` + (!paths ? '' : unsure ? ` See the file ${address}` : ` Run: ${command({ list: address })}`));
  // With paths, the caller gives the command to run there.
  if (isUsed(home) && !paths) for (const { name } of reportsElsewhere(home)) lines.push(`The settings of ${name} in use here report to another Pelote folder, so its silence here proves nothing.`);
  return [...new Set(lines)];
}

// The processes that still run, or nothing when ps does not work: a sandbox may forbid it.
function running(pids, ps) {
  if (!pids.length) return new Map();
  let out;
  try {
    out = execFileSync(ps, ['-o', 'pid=,lstart=,tty=,stat=,comm=', '-p', [...pids, process.pid].join(',')],
      { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' }, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (error) { out = error.stdout ?? ''; }
  const rows = new Map(out.trim().split('\n').filter(Boolean).flatMap(line => {
    const [pid, ...rest] = line.trim().split(/\s+/);
    // Z: dead, not collected by its parent yet.
    return rest[6]?.startsWith('Z') ? [] : [[+pid, { started: rest.slice(0, 5).join(' '), tty: rest[5], name: rest.slice(7).join(' ').toLowerCase() }]];
  }));
  return rows.has(process.pid) ? rows : undefined;
}

// A hint for the terminal view only. A matching name alone can keep a wait
// visible after a clock change, but cannot tie it to a particular terminal.
function markTerminals(rows, found) {
  const groups = new Map();
  for (const row of rows) {
    delete row.terminal; // Never trust a hint left in a note.
    if (row.quiet || !order.includes(row.client) || !row.place) continue;
    const key = JSON.stringify([row.client, row.place]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  for (const group of groups.values()) {
    const hints = group.map(({ client, pid, started, process }) => {
      const owner = found?.get(pid);
      const name = client === 'vibe' && process === 'python' ? 'python' : client;
      if (!Number.isSafeInteger(pid) || pid <= 1 || !owner || owner.started !== started || !owner.name.includes(name)) return;
      if (/^(?:pts\/\d+|tty[a-z]?\d+|s\d+)$/.test(owner.tty)) return owner.tty;
    });
    // One session may have several questions. Two sessions may share a terminal.
    if (hints.every(Boolean) && new Set(hints).size === new Set(group.map(row => row.pid)).size) {
      group.forEach((row, i) => { row.terminal = hints[i]; });
    }
  }
}

// The approval that let this very call through: it stays listed until the call ends, and the call is being answered now.
// Same tool, same arguments, and asked by the client that started this server. When two look alike, both stay.
function thisCall(rows, { tool, input }) {
  const sorted = Object.fromEntries(Object.entries(input ?? {}).sort(([a], [b]) => a < b ? -1 : 1));
  const mark = value => createHash('sha256').update(value).digest('hex').slice(0, 12);
  // Vibe and OpenCode give the name of the tool only.
  const marks = [mark(tool + '\n' + JSON.stringify(sorted)), mark(tool)];
  const alike = rows.filter(row => marks.includes(row.pelote) && row.pid && !row.quiet);
  if (alike.length !== 1) return;
  try {
    const parent = new Map(execFileSync('/bin/ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 20_000_000 })
      .trim().split('\n').map(line => line.trim().split(/\s+/).map(Number)));
    for (let pid = process.ppid; pid > 1; pid = parent.get(pid)) if (pid === alike[0].pid) return alike[0];
  } catch { /* ps did not work: leave the line */ }
}

function exists(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

// Codex can give every approval to its own reviewer. Only the choice written in its main settings: one made for a session, a profile or a project is not seen here.
export function reviews(folder) {
  try {
    const [top] = readFileSync(join(folder, 'config.toml'), 'utf8').split(/^[ \t]*\[/m);
    return /^[ \t]*["']?approvals_reviewer["']?[ \t]*=[ \t]*["'](?:auto_review|guardian_subagent)["']/m.test(top);
  } catch { return false; }
}

export function readWaits(home = peloteHome(), ps = '/bin/ps') {
  const from = new Map(connections(home).map(row => [row.id + row.folder, row]));
  const noted = list(join(home, 'waits')).filter(name => name.endsWith('.json')).flatMap(name => {
    try {
      const row = JSON.parse(readFileSync(join(home, 'waits', name), 'utf8'));
      const settings = from.get(row.client + row.folder);
      if (!settings) return [];  // Disconnected.
      if (settings.texts !== true) delete row.text;
      delete row.reviewed;
      if (row.client === 'codex' && row.kind === 'approval' && typeof settings.file === 'string' && reviews(settingsFolder('codex', settings.asked ?? settings.file))) row.reviewed = true;
      return clientNames[row.client] && row.project && Number.isFinite(Date.parse(row.at)) ? [{ ...row, key: name + row.at }] : [];
    } catch { return []; }  // Answered between the two reads, or said by unread.
  });
  // OpenCode runs the plugins of both folders when OPENCODE_CONFIG_DIR adds one: the same request is then noted twice.
  const request = ({ client, pid, place, key }) => client === 'opencode' ? [pid, place, key.split('-')[3].slice(0, 12)].join() : key;
  const seen = new Map();
  for (const row of noted) if (!seen.has(request(row)) || row.text) seen.set(request(row), row);
  const rows = [...seen.values()];
  for (const name of list(reportsFolder(home)).filter(name => reportName.test(name))) {
    try {
      const note = JSON.parse(readFileSync(join(reportsFolder(home), name), 'utf8'));
      if (isReport(note)) rows.push({ client: 'report', kind: 'report', ...note, key: name });
    } catch { /* closed between the two reads, or said by unread */ }
  }
  // The name, never the identifier: only the agent that asked may read the answer.
  try { for (const { name, project, place, at, question } of readAsks(home)) rows.push({ client: 'ask', kind: 'ask', project, place, at, text: question, key: name }); } catch { /* said by unread */ }
  // Imported: known as of a date, never as a wait of this moment. One file may hold two projects of the same name.
  for (const { key, name: list, imported, at, rows: asks } of readLists(home)) for (const [i, { project, id, text }] of asks.entries()) {
    rows.push({ client: 'list', kind: 'list', project, place: createHash('sha256').update(JSON.stringify(['list', key, project, id])).digest('hex').slice(0, 12), at, text, list, imported, key: `${key} ${i}` });
  }
  const found = running([...new Set(rows.map(row => row.pid).filter(Number.isInteger))], ps);
  // Linux works out the start time from a clock that may be corrected: then the name decides.
  const alive = ({ pid, started, client, process = client }) => {
    if (!found) return exists(pid);
    const owner = found.get(pid);
    return owner && (owner.started === started || owner.name.includes(process));
  };
  // Two folders of the same name: the start of the identifier tells them apart.
  const twins = ({ project, place }) => rows.some(row => row.project === project && row.place !== place);
  const waits = rows.map(row => ({
    ...row, name: clientNames[row.client] ?? (row.kind === 'list' ? row.imported ? 'Imported list' : 'Your file' : row.kind === 'ask' ? 'Choice' : 'Report'), title: row.project + (twins(row) ? ` (${row.place.slice(0, 4)})` : ''),
    // Without a client to look at, an hour of silence is not proof of waiting, nor of an answer.
    // A choice can be made for a day, whoever waits for it: its agent comes back to read it.
    quiet: !['list', 'ask'].includes(row.kind) && (row.unsure === true || (row.pid ? !alive(row) : Date.now() - Date.parse(row.at) > hour))
    // One rule: what waits right now, oldest first, then what was imported, oldest first.
  })).sort((a, b) => (a.kind === 'list') - (b.kind === 'list') || a.at.localeCompare(b.at));
  // A turn that ended in a session since closed asks for nothing any more.
  const kept = waits.filter(row => !(row.kind === 'turn' && row.quiet && (row.pid || row.unsure || !row.asks)));
  markTerminals(kept, found);
  return kept;
}

// An agent whose turn only ended waits for nothing: it is shown, and never counted.
export const isDone = row => row.kind === 'turn' && !row.asks;

export function describe({ kind, name, text, quiet, asks }, short = false) {
  if (kind === 'list') return `Decide: ${text}`;
  if (kind === 'ask') return `Choose on the page of "pelote open": ${text}`;
  if (kind === 'report') return quiet ? `Reported more than an hour ago, and not closed: ${text}` : `Reported: ${text}`;
  if (quiet) return `Check ${name}: it stopped, or went silent, before an answer was seen.`;
  if (kind === 'turn') return !asks ? `The turn ended in ${name}.` : text ? `Reply in ${name}: ${text}` : `Reply to a question in the chat of ${name}.`;
  if (kind === 'question') return text ? `Answer in ${name}: ${text}` : `Answer a question in ${name}.`;
  if (kind === 'form') return `Fill in a form in ${name}.`;
  if (kind === 'plan') return `Review a plan in ${name}.`;
  // OpenCode says at once that it was answered. Codex may let its own reviewer decide, and does not say so.
  if (short || name === clientNames.opencode) return `Approve or refuse an action in ${name}.`;
  return `Approve or refuse an action in ${name}. If you did, ${name === clientNames.codex ? 'or if Codex reviews it for you, it may still be listed' : 'it may still be running'}.`;
}

// The same doubt, said once for a list that a person reads whole. An agent may repeat one line alone: there it stays on each.
export function doubt(rows) {
  const some = order.filter(id => id !== 'opencode' && rows.some(row => row.kind === 'approval' && !row.quiet && row.client === id));
  if (!some.length) return;
  const names = some.map(id => clientNames[id]), last = names.pop();
  return `Already approved in ${names.length ? names.join(', ') + ' or ' : ''}${last}? The line stays until the command ends.` +
    (some.includes('codex') ? ' Codex may also review a request itself.' : '');
}

const answers = row => !['approval', 'list'].includes(row.kind);

// One line for a status bar. Without any project name, and never empty when Pelote cannot be sure.
export function shortLine(home = peloteHome()) {
  const away = reportsElsewhere(home).map(({ name }) => name + ' reports elsewhere');
  if (!isUsed(home)) return away.join(', ') || 'Pelote: not connected';
  const rows = readWaits(home).filter(row => !isDone(row));
  const asks = rows.filter(row => !row.quiet);
  const count = (n, one, more) => n ? [`${n} ${n > 1 ? more : one}`] : [];
  return [
    ...count(asks.filter(answers).length, 'answer', 'answers'),
    ...count(asks.filter(row => row.kind === 'approval').length, 'approval', 'approvals'),
    ...count(rows.length - asks.length, 'to check', 'to check'),
    ...silentNames(home).map(name => name + ' not heard'),
    ...count(unread(home).length, 'wait not read', 'waits not read'),
    ...readLists(home).filter(list => list.lost).map(({ name }) => plain(name) + ' not read'),
    ...away,
    // Last: a status bar may cut the end.
    ...count(asks.filter(row => row.kind === 'list').length, 'imported', 'imported')
  ].join(', ') || (isConnected(home) ? '' : 'Pelote: not connected');  // Reports or lists alone: no tool is heard.
}

// In a small window, keeps the top: what is live comes first, then the lists. The last row stays free for the cursor.
// "kinds" gives the word for each line to count when it is hidden.
const wide = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60]|\p{Emoji_Presentation}/u;
export function fit(text, rows, columns, kinds = new Map()) {
  if (!rows || !columns) return text;
  const lines = text.split('\n');
  const bare = line => [...line.replace(/\x1b\[[\d;]*m/g, '')], size = c => wide.test(c) ? 2 : 1;
  const height = line => Math.max(1, Math.ceil(bare(line).reduce((n, c) => n + size(c), 0) / columns));
  if (lines.reduce((n, line) => n + height(line), 0) < rows) return text;
  // What is hidden below the first lines, by kind and in the order of the screen.
  const more = from => {
    const hidden = lines.slice(from).map(line => kinds.get(line)).filter(Boolean);
    return ['… more below', [...new Set(hidden)].map(kind => {
      const n = hidden.filter(other => other === kind).length;
      return `${n} ${kind}${kind === 'warning' && n > 1 ? 's' : ''}`;
    }).join(', ')].filter(Boolean).join(': ');
  };
  const top = [];
  let left = rows - 1 - height(more(0));
  for (const line of lines) {
    if (left < 1) break;
    if (height(line) <= left) { top.push(line); left -= height(line); continue; }
    // A long question is cut, so that its project is always seen.
    let room = left * (columns - 1) - 1;
    top.push(bare(line).filter(c => (room -= size(c)) >= 0).join('') + '…');
    break;
  }
  return [...top, more(top.length)].join('\n');
}

// How long a new wait must last before it deserves a sound or a notification. Infinity: not as long as nothing more is known.
// Only OpenCode says that an action was approved. Claude Code says that its prompt is still on the screen, after a few seconds.
// Vibe and Codex say neither: half a minute, and words that stay true when the command runs since.
const patience = ({ client, kind, confirmed }) => kind !== 'approval' || client === 'opencode' || confirmed ? 5000 : client === 'claude' ? Infinity : 30_000;

// An approval that was surely still open when it was last heard of.
export const isOpen = row => patience(row) === 5000;

// Which waits deserve a sound or a notification, once each. Not those that the reviewer of Codex answers.
export function newCalls(rows, before, now = Date.now()) {
  const seen = new Map(), fresh = [];
  for (const row of rows) {
    const { key, quiet, kind, reviewed } = row;
    if (isDone(row)) continue;
    if (quiet || kind === 'list' || reviewed) continue;
    // The time of the first look, or null once it rang or was there from the start.
    let since = before ? before.has(key) ? before.get(key) : now : null;
    if (since !== null && now - since >= patience(row)) { fresh.push(row); since = null; }
    seen.set(key, since);
  }
  return { calls: fresh.length, fresh, seen };
}

const sentence = text => /[.?!…]$/.test(text) ? text : text + '.';

// Every open wait of a project, so that no approval hides behind a question.
function summary(rows) {
  const counts = new Map();
  for (const line of rows.map(row => row.kind === 'list' ? sentence(describe(row)) : describe(row))) counts.set(line, (counts.get(line) ?? 0) + 1);
  const lines = [...counts].map(([line, n]) => n > 1 ? `${line} (${n} times)` : line);
  const more = [...counts.values()].slice(5).reduce((sum, n) => sum + n, 0);
  return lines.slice(0, 5).join(' ') + (more ? ` And ${more} more.` : '') + (rows.some(row => row.kind === 'list') ? ` ${rows.some(row => row.imported) ? 'Imported' : 'From a file'}, so it may be settled since.` : '');
}

const slug = name => name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';

export function liveSnapshot(home = peloteHome(), call) {
  const groups = new Map(), waits = readWaits(home).filter(row => !isDone(row)), mine = call && thisCall(waits, call);
  for (const row of waits) if (row !== mine) groups.set(row.place, [...groups.get(row.place) ?? [], row]);
  const projects = [...groups].map(([place, rows]) => {
    const asks = rows.filter(row => !row.quiet);
    const answer = asks.find(row => row.kind !== 'approval');
    const first = answer ?? asks[0] ?? rows[0];
    const open = [...asks.filter(row => row.kind !== 'approval'), ...asks.filter(row => row.kind === 'approval')];
    const seen = {};
    return {
      // Always with the folder: a name alone could pass to another project of the same name.
      id: slug(first.project) + '-' + place,
      name: first.title,
      status: answer ? 'decision' : asks.length ? 'active' : 'idle',
      // Rows come oldest first: an approval may have been waiting longer than the question.
      phase: first.kind === 'list' ? `${first.imported ? 'Imported at' : 'File dated'} ${first.at}` : asks.length ? `Waiting since ${asks[0].at}` : `No news since ${first.at}`,
      next: summary([...open, ...rows.filter(row => row.quiet)]),
      agents: rows.map(row => {
        seen[row.name] = (seen[row.name] ?? 0) + 1;
        return { name: row.name + (seen[row.name] > 1 ? ' ' + seen[row.name] : ''),
          status: row.quiet ? 'idle' : 'waiting', task: row.kind === 'list' ? `${sentence(describe(row))} From ${row.list}, as of ${row.at}.` : `${describe(row)} Since ${row.at}.` };
      }),
      tasks: [], usage: [], machines: []
    };
  });
  return { schema: 'pelote.v1', source: 'local', at: new Date().toISOString(), projects };
}

export function liveSource(call) {
  let snapshot;
  try { snapshot = isUsed() && liveSnapshot(undefined, call); } catch {
    throw new NotConnected('Pelote cannot read its notes, so it does not know what is waiting. To see why, the user can run: node pelote.mjs waiting');
  }
  if (!snapshot) {
    const [there] = reportsElsewhere();
    throw there ? new NotConnected(`The settings of ${there.name} in use here report to another Pelote folder. The user can run: node pelote.mjs waiting. It gives the command to read that folder.`) : new NotConnected();
  }
  return snapshot;
}
