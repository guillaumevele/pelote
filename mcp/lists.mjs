// Decisions that come from imported issues or from a pelote.v1 file, shown after what waits right now.
// Pelote reads the file each time and never changes it. Its own notes stay in the Pelote folder. No package needed.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseJSON } from './json.mjs';

// The same address whether the file exists or not, even through a linked folder.
export function canonical(path) {
  try { return realpathSync.native(path); } catch (error) { if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error; }
  return join(canonical(dirname(path)), basename(path));
}

// The notes of Pelote that disconnect may erase. A name of twelve digits proves nothing: PELOTE_HOME may be a folder of the person.
// "isNote" looks at the parsed note, and "start" is how one that was cut while writing begins. A note that cannot be read is said by an error, at the end.
export function eraseNotes(folder, isNote, start) {
  let erased = false, stuck;
  for (const name of names(folder)) try {
    const file = join(folder, name), text = readFileSync(file, 'utf8');
    let note;
    try { note = JSON.parse(text); } catch { if (!name.endsWith('.new') || !(start.startsWith(text) || text.startsWith(start))) continue; }
    if (note !== undefined && !isNote(note, name)) continue;
    unlinkSync(file);
    erased = true;
  } catch (error) { if (error.code !== 'ENOENT') stuck = error; }
  removeEmpty(folder);
  if (stuck) throw stuck;
  return erased || !existsSync(folder);
}

// Where an address leads now, or the address itself when nobody can tell.
const follow = path => { try { return canonical(path); } catch { return path; } };

const short = value => createHash('sha256').update(value).digest('hex').slice(0, 12);
export const listsFolder = home => join(home, 'lists');
const unnamed = 'without a name';
const own = /^[0-9a-f]{12}\.json(\.new)?$/;
// The name of a note comes from what it holds, and this is how each one begins.
const isNote = (note, name) => note !== null && typeof note === 'object' &&
  name.startsWith(short(typeof note.file === 'string' ? 'file\n' + note.file : 'import\n' + String(note.name).toLowerCase()) + '.');
const start = '{"name":"';
const words = value => typeof value === 'string' && /\S/.test(value);

// Said to the person who adds the file.
const refuse = why => Object.assign(new Error(why), { why });

// Only what is shown is checked here, and the first field to fix is named. check.mjs looks at the whole file: it needs a copy of the code.
function decisions(raw, imported = false) {
  let data;
  try { data = parseJSON(raw); } catch { throw refuse('this is not JSON, or it has the same key twice'); }
  if (data?.schema !== 'pelote.v1') throw refuse('its "schema" is not "pelote.v1"');
  if (data.source === 'demo') throw refuse('its "source" is "demo", for made-up projects. Real decisions say "local"');
  if (data.source !== 'local') throw refuse('its "source" is not "local"');
  if (!/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(data.at) || !Number.isFinite(Date.parse(data.at))) throw refuse('its "at" is not a date such as 2026-03-10T12:15:00.000Z');
  if (!Array.isArray(data.projects)) throw refuse('its "projects" is not a list');
  const rows = data.projects.flatMap((project, i) => {
    const { id, name, status, next, tasks } = project ?? {}, wrong = (field, why) => refuse(`"projects.${i}.${field}" ${why}`);
    if (!words(name)) throw wrong('name', 'has no words');
    if (!['decision', 'active', 'idle'].includes(status)) throw wrong('status', 'is not "decision", "active" or "idle"');
    if (next !== null && !words(next)) throw wrong('next', 'has no words. Without a next step, write null');
    if (!Array.isArray(tasks)) throw wrong('tasks', 'is not a list');
    const bad = tasks.findIndex(task => !words(task?.title));
    if (bad >= 0) throw wrong(`tasks.${bad}.title`, 'has no words');
    if (status !== 'decision') return [];
    const asks = tasks.filter(task => task.status === 'waiting').map(task => task.title);
    if (imported && !asks.length) return [];  // Only an issue can be decided there.
    return (asks.length ? asks : [next ?? 'see this project']).map(text => ({ project: name, id, text }));
  });
  return { at: data.at, rows };
}

function readFile(file) {
  let data;
  try {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > 2_000_000) throw refuse('this is not a file, or it is larger than 2 MB');
    data = readFileSync(file);
  } catch (error) {
    if (error.why) throw error;
    throw refuse(['ENOENT', 'ENOTDIR'].includes(error.code) ? `there is no file at this address: ${file}` : `this file cannot be read (${error.code ?? error.message})`);
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { throw refuse('this is not a text in UTF-8'); }
}

const names = folder => { try { return readdirSync(folder).filter(name => own.test(name)); } catch (error) { if (error.code === 'ENOENT') return []; throw error; } };

// Every list, each with its rows, or "lost" when it cannot be read.
// "address" is the file, or else the note about it: two lists may have the same name.
// "unsure" when the note itself cannot be read: it may be a file of the person, so Pelote says it and never takes it out.
// Two addresses may lead to one file today: both lists stay, and its decisions are given once.
export function readLists(home) {
  const folder = listsFolder(home), seen = new Set();
  return names(folder).filter(name => name.endsWith('.json')).flatMap(key => {
    let name = unnamed, imported = false, address = join(folder, key), text = '', note;
    try { note = JSON.parse(text = readFileSync(address, 'utf8')); } catch (error) {
      if (error.code === 'ENOENT' || !text.startsWith(start) && !start.startsWith(text)) return [];
      return { key, name, imported, address, rows: [], lost: true, unsure: true };
    }
    if (!isNote(note, key)) return [];
    try {
      if (words(note.name)) name = note.name;
      imported = note.file === undefined;
      if (words(note.file)) address = note.file;
      return { key, name, imported, address, ...decisions(imported ? JSON.stringify(note.snapshot) : readFile(note.file), imported) };
    } catch { return { key, name, imported, address, rows: [], lost: true }; }
  }).sort((a, b) => a.name.localeCompare(b.name) || (a.key < b.key ? -1 : 1)).map(list => {
    if (list.imported || list.lost) return list;
    const file = follow(list.address);
    return seen.has(file) ? { ...list, rows: [] } : (seen.add(file), list);
  });
}

function keep(home, about, note) {
  const folder = listsFolder(home), file = join(folder, short(about) + '.json');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeFileSync(file + '.new', JSON.stringify(note), { mode: 0o600 });
  renameSync(file + '.new', file);
}

// Reads the file first: nothing is added when it cannot be used.
// The address is kept as given: a link may lead to another file tomorrow.
export function addFile(path, home) {
  const file = resolve(path), { rows } = decisions(readFile(file)), name = basename(file);
  keep(home, 'file\n' + file, { name, file });
  return { name, file, count: rows.length };
}

// The same repository again takes the place of the import before.
export function addImport(name, snapshot, home, status) {
  const { rows } = decisions(JSON.stringify(snapshot), true);
  keep(home, 'import\n' + name.toLowerCase(), { name, status, snapshot });
  return rows.length;
}

// The imports, with the status chosen then, for refresh. The date is missing when the note cannot be read.
export function imports(home) {
  return readLists(home).filter(list => list.imported && list.name !== unnamed).map(({ key, name, at }) => {
    const { status } = JSON.parse(readFileSync(join(listsFolder(home), key), 'utf8'));
    return { name, at, status: ['decision', 'active', 'idle'].includes(status) ? status : 'active' };
  });
}

const removeEmpty = folder => { try { rmdirSync(folder); } catch (error) { if (!['ENOTEMPTY', 'EEXIST', 'ENOENT'].includes(error.code)) throw error; } };

// Gives the lists of this name or address. One is taken out only when it is alone. The file of the person stays.
// The same words may be the address of one list and the name of another: then both are given.
export function removeList(name, home) {
  const all = readLists(home).filter(list => !list.unsure), at = resolve(name);
  const closest = (...ways) => ways.map(same => all.filter(same)).find(some => some.length) ?? [];
  // An address may pass through a link, and GitHub ignores the case of a name.
  const there = closest(list => list.address === at, list => follow(list.address) === follow(at));
  const named = closest(list => list.name === name, list => list.imported && list.name.toLowerCase() === name.toLowerCase());
  const found = [...new Set([...there, ...named])];
  if (found.length !== 1) return found;
  unlinkSync(join(listsFolder(home), found[0].key));
  removeEmpty(listsFolder(home));
  return found;
}

// Forgets them all, for disconnect. False when there was none.
export const clearLists = home => existsSync(listsFolder(home)) && eraseNotes(listsFolder(home), isNote, start);
