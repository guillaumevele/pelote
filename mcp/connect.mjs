// Adds Pelote's hooks to the settings of Claude Code and Codex, and takes them out again.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parseJSON } from './json.mjs';
import { canonical, clientNames, connections, countHooks, damaged, mentions, peloteHome, quote, strayed } from './live.mjs';

const closing = ['PostToolUse', 'UserPromptSubmit', 'Stop', 'SubagentStop', 'Interrupt', 'SessionEnd'];
const clients = {
  claude: {
    dir: () => process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), file: 'settings.json', least: '2.1.335',
    // A network request of a sandboxed command has no event of its own, only this notification.
    matchers: { Notification: '^permission_prompt$' },
    events: { PermissionRequest: 'open', Elicitation: 'open', Notification: 'open',
      ...Object.fromEntries([...closing, 'PostToolUseFailure', 'PostToolBatch', 'StopFailure', 'ElicitationResult'].map(e => [e, 'close'])) }
  },
  codex: {
    dir: () => process.env.CODEX_HOME || join(homedir(), '.codex'), file: 'hooks.json', least: '0.180.0',
    // A question of Codex is a tool call of its own, without a permission request.
    matchers: { PreToolUse: '^request_user_input$' },
    events: { PermissionRequest: 'open', PreToolUse: 'open', ...Object.fromEntries(closing.map(e => [e, 'close'])) }
  }
};

const digest = data => createHash('sha256').update(data).digest('hex');
const read = file => { try { return readFileSync(file); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null; throw error; } };
const hookFile = home => join(home, 'hook.sh');
const folderOf = file => digest(file).slice(0, 12);
const recordFile = (home, id, folder) => join(home, `settings-${id}-${folder}.json`);
const copyFile = (home, id, folder) => join(home, `before-${id}-${folder}.json`);
// What disconnect could not put back. Pelote never deletes it.
const keptFile = (home, id, data) => join(home, `kept-${id}-${folderOf(data)}.json`);
const heardFile = (home, id, folder) => join(home, `heard-${id}-${folder}`);
// Without the test, a deleted folder would give exit code 2 where sh is dash, and 2 blocks the client.
const command = (home, ...words) => `[ ! -f ${quote(hookFile(home))} ] || /bin/sh ${quote(hookFile(home))} ${words.join(' ')}`;
// The hooks of any Pelote folder, also one that was moved or deleted.
const ours = hook => typeof hook?.command === 'string' ? hook.command.match(/^\[ ! -f ('.*\/hook\.sh') \] \|\| \/bin\/sh \1 (?:claude|codex) (?:open|close) [0-9a-f]{12}(?: text)?$/s)?.[1] : undefined;
// Another Pelote folder that still works owns its hooks: neither connect nor disconnect touches them.
const elsewhere = (hook, home) => {
  const file = ours(hook)?.slice(1, -1).replaceAll("'\\''", "'");
  return file && existsSync(file) && canonical(file) !== canonical(hookFile(home)) ? dirname(file) : undefined;
};
const otherHome = (data, home) => Object.values(data.hooks ?? {}).flat().flatMap(group => Array.isArray(group?.hooks) ? group.hooks : [])
  .map(hook => elsewhere(hook, home)).find(Boolean);

// The settings in use may report to a Pelote folder that this terminal does not know: PELOTE_HOME differs.
export function reportsElsewhere(home = peloteHome()) {
  return Object.entries(clients).flatMap(([id, { dir, file }]) => {
    try {
      const path = join(resolve(dir()), file), other = otherHome(JSON.parse(read(path)), home);
      return other ? [{ name: clientNames[id], file: path, state: 'elsewhere', other }] : [];
    } catch { return []; }  // Not plain JSON, or not readable: said by the other checks.
  });
}

class Changed extends Error {
  constructor() { super('this file changed meanwhile. That change was kept'); }
}

const remove = file => { try { unlinkSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; } };
const removeEmpty = dir => { try { rmdirSync(dir); } catch { /* used by something else */ } };

// "before" is what the file held when the new version was prepared. Someone else may have saved it since:
// look again right before the change. No file system lets us close the last instant between the two.
function unchanged(file, before) {
  const now = read(file);
  if (now === null ? before !== null : !before?.equals(now)) throw new Changed();
}

// A half-written copy left by a run that was stopped may hold a key.
function sweep(file) {
  let names = [];
  try { names = readdirSync(dirname(file)); } catch { /* no folder yet */ }
  for (const name of names) {
    const pid = name.startsWith(basename(file) + '.pelote-') && name.match(/\.pelote-(\d+)$/)?.[1];
    if (!pid || +pid === process.pid) continue;
    try { process.kill(+pid, 0); } catch (error) { if (error.code === 'ESRCH') remove(join(dirname(file), name)); }
  }
}

function save(file, data, mode, before) {
  sweep(file);
  const next = `${file}.pelote-${process.pid}`;
  try {
    writeFileSync(next, data, { mode, flag: 'wx' });
    chmodSync(next, mode);
    if (before !== undefined) unchanged(file, before);
    renameSync(next, file);
  } catch (error) { if (error.code !== 'EEXIST') remove(next); throw error; }
}

function onPath(name) {
  return (process.env.PATH ?? '').split(delimiter).map(dir => join(dir, name)).find(file => {
    try { return statSync(file).isFile(); } catch { return false; }
  });
}

function version(binary) {
  try {
    return execFileSync(binary, ['--version'], { encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'ignore'] })
      .match(/\d+\.\d+\.\d+/)?.[0];
  } catch { return undefined; }
}

function older(a, b) {
  const [x, y] = [a, b].map(v => v.split('.').map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] < y[i];
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Refuses what a rewrite would silently change: bytes that are not UTF-8, and numbers longer than JavaScript keeps.
function parseSettings(bytes) {
  const raw = bytes.toString('utf8');
  if (!Buffer.from(raw).equals(bytes)) throw new Error();
  const numbers = raw.replace(/"(?:[^"\\]|\\.)*"/gs, '').match(/\d[\d.]*/g) ?? [];
  if (numbers.some(n => n.replace(/\D/g, '').length > 15)) throw new Error();
  const data = parseJSON(raw);
  if (!isObject(data) || data.hooks !== undefined && !isObject(data.hooks) ||
      !Object.values(data.hooks ?? {}).every(Array.isArray)) throw new Error();
  return data;
}

function withoutPelote(data, home) {
  const mine = hook => ours(hook) && !elsewhere(hook, home);
  const result = structuredClone(data);
  for (const [event, groups] of Object.entries(result.hooks ?? {})) {
    const kept = groups.flatMap(group => {
      if (!Array.isArray(group?.hooks) || !group.hooks.some(mine)) return [group];
      const hooks = group.hooks.filter(hook => !mine(hook));
      return hooks.length ? [{ ...group, hooks }] : [];
    });
    if (kept.length) result.hooks[event] = kept;
    else if (groups.length) delete result.hooks[event];
  }
  if (result.hooks && data.hooks && Object.keys(data.hooks).length && !Object.keys(result.hooks).length) delete result.hooks;
  return result;
}

function withPelote(data, home, id, folder, showQuestions) {
  const result = structuredClone(data);
  result.hooks ??= {};
  for (const [event, mode] of Object.entries(clients[id].events)) {
    // Both clients give Interrupt and SessionEnd at most a few seconds.
    const matcher = clients[id].matchers?.[event];
    (result.hooks[event] ??= []).push({ ...matcher && { matcher }, hooks: [{ type: 'command', command: command(home, id, mode, folder, ...mode === 'open' && showQuestions ? ['text'] : []), timeout: ['Interrupt', 'SessionEnd'].includes(event) ? 3 : 10 }] });
  }
  return result;
}

function format(data, like = '') {
  const indent = like.match(/^\{\r?\n([ \t]+)/)?.[1] ?? 2;
  return JSON.stringify(data, null, indent) + '\n';
}

// What connect would do for one client. Writes nothing.
function plan(id, home, showQuestions) {
  const { dir: folder, file: name, least } = clients[id];
  const dir = resolve(folder());
  const step = { id, name: clientNames[id], file: join(dir, name) };
  const binary = onPath(id);
  if (!binary) return { ...step, state: 'missing' };
  const found = version(binary);
  if (!found) return { ...step, state: 'refused', why: 'its version could not be read' };
  if (older(found, least)) return { ...step, state: 'refused', why: `version ${found} is too old, ${least} or later is needed` };
  try {
    let entry = null;
    try { entry = lstatSync(step.file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (entry?.isSymbolicLink() && !existsSync(step.file)) return { ...step, state: 'refused', why: 'this is a link to a file that does not exist' };
    step.target = canonical(step.file);  // Follow a link to a dotfiles folder, never replace it.
    step.before = read(step.target);
    if (step.before && statSync(step.target).nlink > 1) return { ...step, state: 'refused', why: 'this file has a second name (a hard link) that would stop following it' };
    const text = step.before?.toString('utf8') ?? '{}';
    const data = parseSettings(step.before ?? Buffer.from(text));
    const other = otherHome(data, home);
    if (other) return { ...step, state: 'refused', why: `it already reports to another Pelote folder, ${other}. Run disconnect there first` };
    const clean = withoutPelote(data, home);
    const known = connections(home).filter(row => row.id === id);
    step.folder = folderOf(step.target);
    const record = known.find(row => row.folder === step.folder);
    // Pelote does not guess which settings are which once an address changed. Disconnect takes everything out first.
    if (record && (!step.before || strayed(record)) ||
        known.some(row => row !== record && (row.asked === step.file || text.includes(` ${row.folder}`)))) {
      return { ...step, state: 'refused', why: 'these settings moved since connect. Run disconnect, then connect again in each settings folder' };
    }
    const wanted = withPelote(clean, home, id, step.folder, showQuestions);
    const same = isDeepStrictEqual(data, wanted);
    const kept = record ? record.texts === true : mentions(text) ? /[0-9a-f]{12} text"/.test(text) : showQuestions;
    step.switched = kept !== showQuestions;
    step.off = data.disableAllHooks === true;
    if (same && record && !step.switched) return { ...step, state: 'already' };
    step.after = Buffer.from(format(wanted, text));
    // Entries left by a lost Pelote folder are not part of the original.
    // What an earlier connect kept is the original, as long as nobody changed the file since.
    step.made = record?.made ?? false;
    if (record?.original !== undefined && digest(step.before) === record.written) {
      step.original = record.original === null ? null : Buffer.from(record.original, 'base64');
    } else step.original = isDeepStrictEqual(data, clean) ? step.before : Buffer.from(format(clean, text));
    return { ...step, state: 'add' };
  } catch {
    return { ...step, state: 'refused', why: 'this file is not plain JSON that Pelote can edit safely. Nothing was changed' };
  }
}

export const planAll = ({ home = peloteHome(), showQuestions = false } = {}) => Object.keys(clients).map(id => {
  const step = plan(id, home, showQuestions);
  if (showQuestions || !['missing', 'refused'].includes(step.state)) return step;
  // These settings cannot be changed now, but Pelote can still stop keeping the texts.
  try {
    const target = canonical(step.file), text = read(target)?.toString('utf8') ?? '';
    const rows = connections(home).filter(row => row.id === id && row.texts === true && (row.file === target || row.asked === step.file || text.includes(` ${row.folder}`)));
    if (rows.length) step.mute = rows.map(row => row.folder);
  } catch { /* the address cannot be read */ }
  return step;
});
export const placesOf = () => Object.values(clients).map(({ dir, file }) => join(resolve(dir()), file));
export const eventsOf = id => Object.keys(clients[id].events);

// Only what Pelote wrote is replaced or removed. The folder may hold other things.
const written = {
  'hook.sh': text => text.startsWith('#!/bin/sh\n# Written by "pelote connect".'),
  'receive.mjs': text => text.startsWith('// Started by hook.sh when Claude Code or Codex reports an event.')
};
const waitName = /^(claude|codex)-(([0-9a-f]{12}-){2}([0-9a-f]{12}|notice)\.json(\.new-\d+)?|(open|close)\.\w{6})$/;
export const strangers = (home = peloteHome()) => Object.keys(written).map(name => join(home, name))
  .filter(file => { const data = read(file); return data !== null && !written[basename(file)](data.toString('utf8')); });

export function installReceiver(home = peloteHome()) {
  mkdirSync(join(home, 'waits'), { recursive: true, mode: 0o700 });
  // Prefer the name on PATH: the real file moves at each Node.js update.
  const found = onPath('node'), onpath = found && resolve(found);
  const node = onpath && realpathSync(onpath) === realpathSync(process.execPath) ? onpath : process.execPath;
  // A copy, so that Pelote's own folder can move.
  save(join(home, 'receive.mjs'), readFileSync(new URL('./receive.mjs', import.meta.url)), 0o600);
  save(hookFile(home), `#!/bin/sh
# Written by "pelote connect". Usage: hook.sh claude|codex open|close settings-folder [text], with the event on standard input.
# It never blocks the client: no output, always exit 0, and the work goes on in the background.
# "close" does nothing while no wait is open. The marker file keeps the time and the order of the events.
trap 'exit 0' EXIT  # Where sh is dash, a failure would end with 2, and 2 blocks the client.
home=${quote(home)}
receiver=$home/receive.mjs
node=${quote(node)}
input=$(cat)
unset NODE_OPTIONS
[ -f "$home/settings-$1-$3.json" ] || exit 0  # Disconnected: a session still open may keep the old hooks.
[ -z "$GROK_HOOK_EVENT" ] || exit 0  # Grok also runs the hooks of Claude Code.
[ -x "$node" ] || node=$(command -v node) || { rm -f "$home/heard-$1-$3"; exit 0; }
cd "$home/waits" 2>/dev/null && [ -w . ] && [ -f "$receiver" ] || exit 0
# Only now, when an event can be noted, does this client count as heard. The date tells when.
# Events of Grok and Cursor carry these keys: the receiver looks closer and leaves them out.
case $input in *'"hookEventName"'*|*'"cursor_version"'*) ;; *) ( : >"$home/heard-$1-$3" ) 2>/dev/null ;; esac
if [ "$2" = close ]; then
  for wait in "$1"-*.json "$1"-open.*; do [ -e "$wait" ] && break; done
  [ -e "$wait" ] || exit 0
fi
marker=$(mktemp "$1-$2.XXXXXX" 2>/dev/null) || { rm -f "$home/heard-$1-$3"; exit 0; }  # A full disk: do not pass for heard.
session=$(printf '%.2000s' "$input")
session=\${session#*'"session_id"'}
session=\${session#*'"'}
printf '%s' "\${session%%'"'*}" >"$marker"
above=$(/bin/ps -o ppid= -p "$PPID" 2>/dev/null)
(
  trap '' HUP INT
  printf '%s' "$input" | "$node" "$receiver" "$home" "$1" "$2" "$marker" "\${4:-quiet}" "$3" "$PPID" $above || rm -f "$home/heard-$1-$3"
  rm -f "$marker"
) </dev/null >/dev/null 2>&1 &
exit 0
`, 0o700);
}

// The waits of one settings folder.
function waitsOf(home, id, folder, use) {
  const waits = join(home, 'waits');
  for (const name of existsSync(waits) ? readdirSync(waits) : []) {
    if (!name.startsWith(id + '-') || !waitName.test(name) || !name.endsWith('.json')) continue;
    try {
      const wait = JSON.parse(readFileSync(join(waits, name), 'utf8'));
      if (wait.folder === folder) use(join(waits, name), wait);
    } catch { /* answered meanwhile */ }
  }
}

// The record goes first: from then on nothing is noted for this folder any more.
function forgetRecord(home, id, folder) {
  for (const file of [recordFile, copyFile, heardFile]) remove(file(home, id, folder));
  waitsOf(home, id, folder, remove);
}

export function apply(step, { home = peloteHome(), showQuestions = false } = {}) {
  unchanged(step.target, step.before);
  const dir = dirname(step.target);
  const made = mkdirSync(dir, { recursive: true, mode: 0o700 }) !== undefined || step.made;
  const mode = step.before ? statSync(step.target).mode & 0o777 : 0o600;
  const file = recordFile(home, step.id, step.folder);
  const earlier = read(file);
  // The original is safe on disk before the settings change.
  save(file, JSON.stringify({ id: step.id, file: step.target, asked: step.file, made, texts: showQuestions, hooks: countHooks(JSON.parse(step.after), home, step.id, step.folder),
    original: step.original?.toString('base64') ?? null, written: digest(step.after) }), 0o600);
  try { save(step.target, step.after, mode, step.before); } catch (error) {
    // Another connect wrote the very same settings meanwhile: its note must stay.
    if (error instanceof Changed && read(step.target)?.equals(step.after)) return showQuestions || dropTexts(home, step.id, step.folder);
    if (earlier) save(file, earlier, 0o600);
    else remove(file);
    if (earlier && !showQuestions) mute({ id: step.id, mute: [step.folder] }, home);
    throw error;
  }
  remove(heardFile(home, step.id, step.folder));  // Said by earlier hooks. The new ones may have to be trusted again.
  return showQuestions || dropTexts(home, step.id, step.folder);
}

// Texts already noted go as soon as this folder stops keeping them.
// Says whether nothing is left on disk.
export function dropTexts(home, id, folder) {
  const waits = join(home, 'waits');
  let gone = true;
  for (const name of existsSync(waits) ? readdirSync(waits) : []) {
    // Left by a receiver that was killed while writing.
    const pid = name.startsWith(id + '-') && waitName.test(name) && name.match(/\.new-(\d+)$/)?.[1];
    if (!pid) continue;
    try { process.kill(+pid, 0); } catch (error) { if (error.code === 'ESRCH') try { remove(join(waits, name)); } catch { gone = false; } }
  }
  waitsOf(home, id, folder, (file, { text, ...wait }) => {
    if (text !== undefined) try { save(file, JSON.stringify(wait), 0o600); } catch { gone = false; }
  });
  return gone;
}

// The receiver reads this record at each event, so the settings do not have to change.
export function mute({ id, mute: folders }, home = peloteHome()) {
  return folders.map(folder => {
    const file = recordFile(home, id, folder);
    save(file, JSON.stringify({ ...JSON.parse(read(file)), texts: false }), 0o600);
    return dropTexts(home, id, folder);
  }).every(Boolean);
}

// Takes Pelote out of one file. "record" is what connect noted, when it is still there.
// In doubt it changes nothing and says so: the record, which holds the earlier settings, then stays.
function clean(file, record, home) {
  try {
    sweep(file);
    const now = read(file);
    if (now === null) return record ? 'lost' : 'untouched';
    const back = record?.original ? Buffer.from(record.original, 'base64') : null;
    if (back?.equals(now)) return 'untouched';
    if (statSync(file).nlink > 1 && mentions(now.toString('utf8'))) return 'linked';
    const mode = statSync(file).mode & 0o777;
    if (record && digest(now) === record.written && (back || record.original === null && file === record.file)) {
      if (back) save(file, back, mode, now);
      else { unchanged(file, now); remove(file); if (record.made) removeEmpty(dirname(file)); }
      return 'restored';
    }
    const text = now.toString('utf8');
    if (!record && !mentions(text)) return 'untouched';
    const data = parseSettings(now);  // An empty or half-written file is not a file without Pelote.
    if (!mentions(text)) return 'untouched';
    const rest = withoutPelote(data, home), other = otherHome(rest, home);
    if (other && isDeepStrictEqual(rest, data)) return 'untouched';
    const next = format(rest, text);
    if (!other && mentions(next)) return 'failed';
    save(file, next, mode, now);
    return 'cleaned';
  } catch (error) {
    if (error instanceof Changed) return 'changed';
    return error.code ? 'locked' : 'failed';
  }
}

// Removes the receiver once no settings are recorded any more.
export function tidy(home = peloteHome()) {
  if (!existsSync(home) || connections(home).length) return;
  for (const name of readdirSync(home)) if (/^(settings|before|kept|hook|receive)[-.\w]*\.pelote-\d+$/.test(name)) sweep(join(home, name.replace(/\.pelote-\d+$/, '')));
  const waits = join(home, 'waits');
  for (const name of existsSync(waits) ? readdirSync(waits) : []) if (waitName.test(name)) remove(join(waits, name));
  removeEmpty(waits);
  const foreign = strangers(home);
  for (const name of Object.keys(written)) if (!foreign.includes(join(home, name))) remove(join(home, name));
  for (const name of readdirSync(home)) if (/^heard-(claude|codex)-[0-9a-f]{12}$/.test(name)) remove(join(home, name));
  removeEmpty(home);
}

const names = (file, folder) => { try { return read(file)?.toString('utf8').includes(` ${folder}`) ?? false; } catch { return false; } };

export function disconnect(home = peloteHome()) {
  const records = connections(home);
  // The settings in use may have moved since connect, or be all that is left of a lost Pelote folder.
  // An address that cannot be followed for one client must not keep the other one connected.
  const follow = path => { try { return canonical(path); } catch { return path; } };
  const current = Object.fromEntries(Object.entries(clients).map(([id, { dir, file }]) => [id, follow(join(resolve(dir()), file))]));
  const done = new Set(records.map(record => follow(record.file)));
  const results = records.map(record => {
    const { id, folder } = record;
    let file = follow(record.file);
    // Settings that moved still name the folder they came from. Any others belong to another profile.
    if (!existsSync(file) && !done.has(current[id]) && names(current[id], folder)) done.add(file = current[id]);
    const result = { name: clientNames[id], file, state: clean(file, record, home) };
    if (['restored', 'cleaned', 'untouched', 'lost'].includes(result.state)) {
      try {
        if (result.state === 'lost' && record.original) {
          const original = Buffer.from(record.original, 'base64');
          save(keptFile(home, id, original), original, 0o600);
          result.copy = keptFile(home, id, original);
        }
        forgetRecord(home, id, folder);
      } catch { result.left = true; }
    }
    else try {
      // Pelote stays in this file for now, but it keeps no text any more.
      if (record.texts) mute({ id, mute: [folder] }, home);
      if (record.original) {
        save(copyFile(home, id, folder), Buffer.from(record.original, 'base64'), 0o600);
        result.copy = copyFile(home, id, folder);
      }
    } catch { /* the Pelote folder cannot be written: go on with the next client */ }
    return result;
  });
  for (const [id, file] of Object.entries(current)) {
    if (done.has(file)) continue;
    const state = clean(file, undefined, home);
    if (state !== 'untouched') results.push({ name: clientNames[id], file, state });
  }
  results.push(...reportsElsewhere(home));
  // A record that cannot be read may hold the only copy of the earlier settings.
  for (const { id, name } of damaged(home)) results.push({ name: clientNames[id], file: join(home, name), state: 'damaged' });
  if (!results.some(result => result.left)) try { tidy(home); } catch { for (const result of results) result.left = true; }
  return results;
}
