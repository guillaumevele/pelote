// Adds Pelote's hooks to the settings of Claude Code, Codex, Mistral Vibe and OpenCode, and takes them out again.
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { accessSync, chmodSync, constants, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parseJSON } from './json.mjs';
import { dropNote } from './notify.mjs';
import { dropPresence } from './presence.mjs';
import { inProject, outside, program } from './programs.mjs';
import { askedHome, canonical, clientNames, connections, countHooks, damaged, elsewhere, folderVariable, hookFile, hooksIn, hooksOff, mentions, otherHome, ours, peloteHome, quote, reportsElsewhere, settingsFile, strayed } from './live.mjs';
import { damagedLine } from './toml.mjs';
import { older, versions } from './versions.mjs';

const closing = ['PostToolUse', 'UserPromptSubmit', 'Stop', 'SubagentStop', 'Interrupt', 'SessionEnd'];
const clients = {
  claude: {
    // A network request of a sandboxed command has no event of its own, only this notification.
    matchers: { Notification: '^permission_prompt$' },
    events: { PermissionRequest: 'open', Elicitation: 'open', Notification: 'open',
      ...Object.fromEntries([...closing, 'PostToolUseFailure', 'PostToolBatch', 'StopFailure', 'ElicitationResult'].map(e => [e, 'close'])) }
  },
  codex: {
    // A question of Codex is a tool call of its own, without a permission request.
    matchers: { PreToolUse: '^request_user_input$' },
    events: { PermissionRequest: 'open', PreToolUse: 'open', ...Object.fromEntries(closing.map(e => [e, 'close'])) }
  },
  vibe: {
    // It gives the kind of a wait, never its text.
    silent: true,
    matchers: { notification: 're:approval_requested|question_asked' },
    // Not post_tool: with two commands at once, the first may end while the second still asks.
    events: { notification: 'open', ...Object.fromEntries(['session_start', 'pre_agent', 'pre_llm', 'post_agent', 'session_end'].map(e => [e, 'close'])) }
  },
  opencode: {
    events: { 'permission.asked': 'open', 'question.asked': 'open',
      ...Object.fromEntries(['permission.replied', 'question.replied', 'question.rejected', 'session.idle'].map(e => [e, 'close'])) }
  }
};

const digest = data => createHash('sha256').update(data).digest('hex');
const read = file => { try { return readFileSync(file); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null; throw error; } };
const folderOf = file => digest(file).slice(0, 12);
const recordFile = (home, id, folder) => join(home, `settings-${id}-${folder}.json`);
const suffix = id => ({ vibe: 'toml', opencode: 'js' })[id] ?? 'json';
const copyFile = (home, id, folder) => join(home, `before-${id}-${folder}.${suffix(id)}`);
// What disconnect could not put back. Pelote never deletes it.
const keptFile = (home, id, data) => join(home, `kept-${id}-${folderOf(data)}.${suffix(id)}`);
const heardFile = (home, id, folder) => join(home, `heard-${id}-${folder}`);
// An event came and could not be noted, "shape" when its shape is unknown: said until a wait of this tool is noted again, or until the next connect.
const unreadFile = (home, id, folder) => join(home, `unread-${id}-${folder}`);
// Without the test, a deleted folder would give exit code 2 where sh is dash, and 2 blocks the client.
const command = (home, ...words) => `[ ! -f ${quote(hookFile(home))} ] || /bin/sh ${quote(hookFile(home))} ${words.join(' ')}`;

class Changed extends Error {
  constructor() { super('this file changed meanwhile. That change was kept'); }
}

// An entry of Pelote in hooks.toml that no longer ends where Pelote ended it.
class Edited extends Error {}
const byHand = 'an entry of Pelote in this file was changed by hand. Take out the entries whose name starts with "pelote-", each with every line up to the next [[hooks]]';

const remove = file => { try { unlinkSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; } };
const removeEmpty = dir => { try { rmdirSync(dir); } catch { /* used by something else */ } };

// The folders that connect made for this file, as long as nothing else came in. "made" is the first of them.
function removeMade(file, made) {
  if (!made) return;
  const dir = dirname(file);
  removeEmpty(dir);
  if (basename(dir) === 'plugins' && dir.startsWith(made + '/')) removeEmpty(dirname(dir));
}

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

function version(binary) {
  try {
    return execFileSync(binary, ['--version'], { ...outside(), encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'ignore'] })
      .match(/\d+\.\d+\.\d+/)?.[0];
  } catch { return undefined; }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Refuses what a rewrite would silently change: bytes that are not UTF-8, and numbers longer than JavaScript keeps.
function parseSettings(bytes) {
  const raw = bytes.toString('utf8');
  if (!Buffer.from(raw).equals(bytes)) throw new Error();
  const numbers = raw.replace(/"(?:[^"\\]|\\.)*"/gs, '').match(/\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g) ?? [];
  for (const token of numbers) {
    const [digits, power = ''] = token.split(/[eE]/);
    if (digits.replace('.', '').length > 15 || power.replace(/\D/g, '').length > 15) throw new Error();
    // JSON.stringify turns overflow into null. At the other extreme a
    // nonzero value can turn into zero or lose significant digits.
    const n = Number(token);
    if (!Number.isFinite(n) || (n < 2 ** -1022 && /[1-9]/.test(digits))) throw new Error();
  }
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

// How the file of each client is read, changed and written. "write" gives null when nothing is left to keep.
const plainJSON = {
  what: 'plain JSON', blank: '{}', read: parseSettings, view: data => data, without: withoutPelote, with: withPelote,
  write: (data, like) => Buffer.from(format(data, like))
};
const lines = {
  blank: '', write: text => text.trim() ? Buffer.from(text) : null,
  read(bytes) {
    const text = bytes.toString('utf8');
    if (!Buffer.from(text).equals(bytes)) throw new Error();
    return text;
  }
};
const isMine = (command, home) => ours({ command }) && !elsewhere({ command }, home);
const formats = {
  claude: plainJSON, codex: plainJSON,
  vibe: {
    ...lines, what: 'a list of [[hooks]]', view: text => hooksIn('vibe', text),
    read(bytes) {
      const text = lines.read(bytes);
      // Written in any other way, "hooks" cannot get an entry at the end of the file.
      if (/^[ \t]*(?:\[[ \t]*)?["']?hooks["']?[ \t]*[.=\]]/m.test(text)) throw new Error();
      return text;
    },
    // Only the entries of Pelote go, also when others were added between them.
    // Git or an editor may have given the whole file other line ends since.
    // A line that someone added to one of them would fall into the hook above: then nothing is taken out.
    without(text, home) {
      const holds = part => hooksIn('vibe', part).hooks.all[0].hooks.some(({ command }) => isMine(command, home));
      const rest = text.replace(/^\[\[hooks\]\]\r?\n(?:(?:name|type|match|command|timeout) = (?:"(?:[^"\\\n]|\\.)*"|'[^'\n]*'|[\d.]+)[ \t]*(?:#.*)?\r?\n)+(?:\r?\n)?/gm, (entry, start) => {
        if (!holds(entry)) return entry;
        const next = text.slice(start + entry.length).split('\n').map(line => line.trim()).find(line => line && !line.startsWith('#')) ?? '[';
        if (!next.startsWith('[') || /^\[\[?\s*["']?hooks["']?\s*\./.test(next)) throw new Edited();
        return '';
      });
      if (holds(rest)) throw new Edited();
      return rest === text ? text : rest.replace(/(?<=^|\n)(?:\r?\n)?# Added by "pelote connect"\..*\r?\n/, '').replace(/^# End of what "pelote connect" added\.\r?\n/m, '');
    },
    with(text, home, id, folder) {
      const entries = Object.entries(clients.vibe.events).map(([event, mode]) => {
        const match = clients.vibe.matchers[event];
        return `[[hooks]]\nname = "pelote-${event}"\ntype = "${event}"\n${match ? `match = ${JSON.stringify(match)}\n` : ''}command = ${JSON.stringify(command(home, id, mode, folder))}\ntimeout = 10.0\n`;
      });
      return `${text}${text && !text.endsWith('\n') ? '\n' : ''}${text ? '\n' : ''}# Added by "pelote connect". "pelote disconnect" takes it out.\n${entries.join('\n')}# End of what "pelote connect" added.\n`;
    }
  },
  opencode: {
    ...lines, what: 'the plugin that Pelote writes: it was not written by Pelote, or was changed since', view: text => hooksIn('opencode', text),
    read(bytes) {
      const text = lines.read(bytes);
      if (text && !text.startsWith(pluginHead)) throw new Error();
      return text;
    },
    without: (text, home) => hooksIn('opencode', text).hooks.all[0].hooks.some(({ command }) => isMine(command, home)) ? '' : text,
    with: (text, home, id, folder, showQuestions) => plugin(
      command(home, id, 'open', folder, ...showQuestions ? ['text'] : []), command(home, id, 'close', folder), showQuestions)
  }
};

const pluginHead = '// Written by "pelote connect". "pelote disconnect" deletes this file.\n';
const plugin = (open, close, texts) => `${pluginHead}// Tells Pelote that OpenCode waits for you, and when you answered. Never what it wants to do${texts ? '' : ', nor the text of a question'}.
import { spawn } from 'node:child_process';${texts ? `
import { realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';` : ''}

const commands = {
  open: ${JSON.stringify(open)},
  close: ${JSON.stringify(close)}
};
const events = ${JSON.stringify(clients.opencode.events)};${texts ? `
// OpenCode loads this plugin too when OPENCODE_CONFIG_DIR leads to another folder. That one may report to another Pelote:
// there, the text of a question is for its own plugin.
const real = path => { try { return realpathSync(path); } catch { return path; } };
const chosen = process.env.OPENCODE_CONFIG_DIR;
const texts = !chosen || real(join(resolve(chosen), 'plugins', 'pelote.js')) === real(fileURLToPath(import.meta.url));` : ''}

export const Pelote = async ({ directory }) => {
  // One at a time, in order. OpenCode never waits for this, and a failure stays here.
  let last = Promise.resolve();
  const send = (mode, note) => {
    last = last.then(() => new Promise(done => {
      const child = spawn('/bin/sh', ['-c', commands[mode]], { stdio: ['pipe', 'ignore', 'ignore'] });
      child.on('error', done).on('close', done);
      child.stdin.on('error', () => {});
      child.stdin.end(JSON.stringify(note));
    })).catch(() => {});
  };
  send('close', { session_id: '', hook_event_name: 'plugin.loaded' });  // Pelote knows from now on that it is heard.
  return {
    event({ event }) {
      const { type, properties: about } = event ?? {}, mode = Object.hasOwn(events, type) && events[type];
      if (!mode) return;
      // Without a session it is sent too: Pelote then says that it cannot read this tool.
      send(mode, { session_id: about?.sessionID, hook_event_name: type, cwd: directory, request: about?.requestID ?? about?.id, tool_name: about?.permission${texts ? `,
        tool_input: texts && { questions: [].concat(about?.questions ?? []).map(asked => ({ question: asked?.question })) }` : ''} });
    }
  };
};
`;

// The tools that this terminal would start, next to the last version tried. Runs each with --version, and changes nothing.
export const toolVersions = () => Object.entries(versions).map(([id, { least, tried }]) => {
  const binary = program(id), found = binary && version(binary);
  return { id, version: found ?? null, tried, state: !binary ? 'missing' : !found ? 'unknown' : older(found, least) ? 'too-old' : older(tried, found) ? 'newer' : 'known' };
});

// Said when a file is not plain JSON: nobody finds an invisible mark without being told.
export const lookFor = 'Look for a comment, a comma too many, a repeated key, a number of more than 15 digits, an invisible mark at the start (BOM) or a missing end';
// What the system refused, in words. "verb" is what Pelote tried to do with the file.
const rights = verb => `this file cannot be ${verb}. Correct its rights, or those of its folder`;
export const cannot = ({ code, message }, verb) => ({
  EACCES: rights(verb), EPERM: rights(verb), EROFS: `this file cannot be ${verb}: its disk is read-only`, EISDIR: 'there is a folder in the place of this file',
  ENOSPC: 'the disk is full', EDQUOT: 'the disk space that you may use is full'
})[code] ?? (code ? `this file cannot be ${verb} (${code})` : message);

// What a command run with sudo may leave: a file of the administrator in a folder of the person.
// What a system keeps elsewhere, such as the store of Nix, was never theirs.
function taken(file) {
  try {
    const mine = path => !process.getuid || statSync(path).uid === process.getuid();
    if (!mine(file) && mine(dirname(file))) return `this file belongs to another user of this computer, as a command run with sudo may leave it. If it should be yours, run: sudo chown "$(id -un)" ${quote(file)}`;
  } catch { /* said by the error that led here */ }
}

// What connect would do for one client. Writes nothing.
function plan(id, home, asked) {
  const file = formats[id], showQuestions = asked && !clients[id].silent;
  const { least, tried } = versions[id];
  const step = { id, name: clientNames[id], file: settingsFile(id), texts: showQuestions };
  const binary = program(id);
  if (!binary) return { ...step, state: 'missing' };
  const found = version(binary);
  if (!found) return { ...step, state: 'refused', why: 'its version could not be read' };
  if (older(found, least)) return { ...step, state: 'refused', why: `version ${found} is too old, ${least} or later is needed` };
  if (older(tried, found)) step.newer = { found, tried };
  try {
    let entry = null;
    try { entry = lstatSync(step.file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (entry?.isSymbolicLink() && !existsSync(step.file)) return { ...step, state: 'refused', why: 'this is a link to a file that does not exist' };
    step.target = canonical(step.file);  // Follow a link to a dotfiles folder, never replace it.
    step.before = read(step.target);
    if (step.before && statSync(step.target).nlink > 1) return { ...step, state: 'refused', why: 'this file has a second name (a hard link) that would stop following it' };
    // An empty file holds no setting: it is extended like a missing one, and disconnect empties it again.
    const bytes = step.before?.toString('utf8').trim() ? step.before : Buffer.from(file.blank), text = bytes.toString('utf8');
    const data = file.read(bytes);
    const other = otherHome(file.view(data), home);
    if (other) return { ...step, state: 'refused', why: `it already reports to another Pelote folder, ${other}. Run disconnect there first` };
    const clean = file.without(data, home);
    // A command of Pelote that was changed by hand would stay beside the new one, and run too.
    if (id === 'vibe' && mentions(clean)) return { ...step, state: 'refused', why: `${byHand}, then run connect again` };
    // Only here: disconnect still finds its own lines in a damaged file.
    const bad = id === 'vibe' && damagedLine(text);
    if (bad) return { ...step, state: 'refused', why: `line ${bad} of this file is damaged, so ${step.name} may not read it. Nothing was changed. Correct it, then run connect again` };
    const known = connections(home).filter(row => row.id === id);
    const record = known.find(row => row.file === step.target);
    // A new name for each connection: hooks that were moved away and missed by disconnect never speak for a later one.
    // A note that cannot be read is written again under the name that these settings still give.
    // The same when the hooks are gone from here: they may live on in a folder that was renamed.
    if (record && !mentions(text)) step.drop = record;
    step.folder = (step.drop ? undefined : record?.folder) ?? damaged(home).find(row => row.id === id && text.includes(` ${row.folder}`))?.folder ?? randomBytes(6).toString('hex');
    // Pelote does not guess which settings are which once an address changed. Disconnect takes everything out first.
    if (record && (!step.before || strayed(record)) ||
        known.some(row => row !== record && (row.asked === step.file || text.includes(` ${row.folder}`)))) {
      return { ...step, state: 'refused', why: `these settings moved since connect, or are a copy of connected ones. Keep ${folderVariable[id]} as it is now. Run disconnect, then connect again in each settings folder` };
    }
    const wanted = file.with(clean, home, id, step.folder, showQuestions);
    const same = isDeepStrictEqual(data, wanted);
    const kept = record ? record.texts === true : mentions(text) ? /[0-9a-f]{12} text"/.test(text) : showQuestions;
    step.switched = kept !== showQuestions;
    step.off = hooksOff(id, step.file, data);
    if (same && record && !step.switched) return { ...step, state: 'already' };
    // The new version takes the place of the file, so a protection that the person chose would not stop it. Disconnect still gives back what it took.
    if (step.before) try { accessSync(step.target, constants.W_OK); } catch { return { ...step, state: 'refused', why: taken(step.target) ?? 'this file is read-only, so Pelote leaves it as it is. Make it writable, then run connect again' }; }
    step.after = file.write(wanted, text);
    // Entries left by a lost Pelote folder are not part of the original.
    // What an earlier connect kept is the original, as long as nobody changed the file since.
    step.made = record?.made ?? false;
    if (record?.original !== undefined && digest(step.before) === record.written) {
      step.original = record.original === null ? null : Buffer.from(record.original, 'base64');
    } else step.original = isDeepStrictEqual(data, clean) ? step.before : file.write(clean, text);
    return { ...step, state: 'add', again: !isDeepStrictEqual(data, clean) };
  } catch (error) {
    return { ...step, state: 'refused', why: error.code ? ['EACCES', 'EPERM'].includes(error.code) && taken(step.target) || cannot(error, 'read') : error instanceof Edited ? `${byHand}, then run connect again` : id === 'opencode' ? 'this file was not written by Pelote. Nothing was changed' : `this file is not ${file.what} that Pelote can edit safely${file === plainJSON ? `. ${lookFor}` : ''}. Nothing was changed` };
  }
}

export const planAll = ({ home = peloteHome(), showQuestions = false, only = [] } = {}) => Object.keys(clients).filter(id => !only.length || only.includes(id)).map(id => {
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
// The hooks of an earlier connect stay when the file cannot be updated.
export function stillThere({ id, file }, home = peloteHome()) {
  try {
    const target = canonical(file), row = connections(home).find(row => row.id === id && row.file === target);
    return Boolean(row) && countHooks(hooksIn(id, readFileSync(target, 'utf8')), home, id, row.folder) > 0;
  } catch { return false; }
}
export const whyEdited = byHand;
export const whatFile = id => formats[id].what;
export const givesNoText = id => clients[id].silent === true;
export const eventsOf = id => Object.keys(clients[id].events);

// Only what Pelote wrote is replaced or removed. The folder may hold other things.
const written = {
  'hook.sh': text => text.startsWith('#!/bin/sh\n# Written by "pelote connect".'),
  'receive.mjs': text => text.startsWith('// Started by hook.sh when Claude Code')
};
const waitName = /^(claude|codex|vibe|opencode)-(([0-9a-f]{12}-){2}([0-9a-f]{12}|notice|turn)\.json(\.new-\d+)?|(open|close)\.\w{6})$/;
export const strangers = (home = peloteHome()) => Object.keys(written).map(name => join(home, name))
  .filter(file => { const data = read(file); return data !== null && !written[basename(file)](data.toString('utf8')); });

// Prefer the name on PATH: the real file moves at each Node.js update.
export function lastingNode() {
  const onpath = program('node');
  // Not the folder that fnm makes for one terminal: it goes away with it.
  return onpath && !onpath.includes('fnm_multishells') && !inProject(onpath) && realpathSync(onpath) === realpathSync(process.execPath) ? onpath : process.execPath;
}

export function installReceiver(home = peloteHome()) {
  mkdirSync(join(home, 'waits'), { recursive: true, mode: 0o700 });
  const node = lastingNode();
  // A copy, so that Pelote's own folder can move.
  save(join(home, 'receive.mjs'), readFileSync(shipped), 0o600);
  // Readable by all, as it holds no secret: where sh is dash, a script that cannot be read ends with 2 too.
  save(hookFile(home), hookScript(home, quote(node)), 0o755);
}

// An update of Pelote changes nothing in what the tools run, until connect runs again. The settings to connect first, or nothing.
export function fromAnotherVersion(home = peloteHome()) {
  const rows = connections(home);
  // The plugin of OpenCode is a file of its own for each folder: connecting another tool would not renew it.
  const plugin = rows.find(({ id, file, folder }) => {
    try {
      const text = id === 'opencode' && read(file)?.toString('utf8');
      return text && mentions(text) && ![true, false].some(texts => formats[id].with('', home, id, folder, texts) === text);
    } catch { return false; }
  });
  if (plugin) return plugin;
  try {
    const script = read(hookFile(home))?.toString('utf8'), receiver = read(join(home, 'receive.mjs'));
    const node = script?.match(/^node=('.*')$/m)?.[1];
    if (script && receiver && (!node || !receiver.equals(readFileSync(shipped)) || script !== hookScript(home, node))) return rows[0];
  } catch { /* said by the other checks */ }
}

const shipped = new URL('./receive.mjs', import.meta.url);
const hookScript = (home, node) => `#!/bin/sh
# Written by "pelote connect". Usage: hook.sh claude|codex|vibe|opencode open|close settings-folder [text], with the event on standard input.
# It never stops the client: no output, always exit 0, and the work goes on in the background.
# "close" does nothing while no wait is open and none has been left for a day. The marker file keeps the time and the order of the events.
LC_ALL=C; export LC_ALL  # Bytes: much quicker on a large event.
# The tool works in a project that may come from a stranger: no program of that project runs here, even if PATH begins with its folder.
folders=
IFS=:; set -f
for folder in $PATH; do case $folder in */node_modules/*) ;; /*) folders=$folders:$folder ;; esac; done
unset IFS; set +f
PATH=/usr/bin:/bin$folders
trap 'exit 0' EXIT  # Where sh is dash, a failure would end with 2, and 2 blocks the client.
home=${quote(home)}
receiver=$home/receive.mjs
node=${node}
input=$(cat)
unset NODE_OPTIONS
[ -f "$home/settings-$1-$3.json" ] || exit 0  # Disconnected: a session still open may keep the old hooks.
[ -z "$GROK_HOOK_EVENT" ] || exit 0  # Grok also runs the hooks of Claude Code.
[ -x "$node" ] || node=$(PATH=/dev/null$folders; command -v node) || { rm -f "$home/heard-$1-$3"; exit 0; }  # An empty folder would mean this one.
cd "$home/waits" 2>/dev/null && [ -w . ] && [ -f "$receiver" ] || { rm -f "$home/heard-$1-$3"; ( : >"$home/unread-$1-$3" ) 2>/dev/null; exit 0; }
# Only now, when an event can be noted, does this client count as heard. The date tells when.
# Events of Grok and Cursor carry these keys: the receiver looks closer and leaves them out.
# An event without a session is no event that Pelote knows: this tool may have changed. Its silence must not look calm.
case $input in
  *'"hookEventName"'*|*'"cursor_version"'*) ;;
  *'"session_id"'*) ( : >"$home/heard-$1-$3" ) 2>/dev/null ;;
  *) ( printf shape >"$home/unread-$1-$3" ) 2>/dev/null ;;
esac
session=$(printf '%.2000s' "$input")
case $session in *'"session_id"'*) ;; *) session=$(printf '%s' "$input" | grep -oE '"session_id" *: *"[^"]*"' | head -n 1) ;; esac  # Rare: it comes late.
session=\${session#*'"session_id"'}
session=\${session#*'"'}
session=\${session%%'"'*}
# The end of a turn is noted too: the agent may have asked something in plain text, or be done.
turn=
case $1 in claude|codex) case $input in
  *'"hook_event_name":"Stop"'*|*'"hook_event_name": "Stop"'*) turn=turn ;;
  *'"hook_event_name":"'*|*'"hook_event_name": "'*) ;;
  *) case $(printf '%s' "$input" | tr -d ' \\t\\r\\n') in *'"hook_event_name":"Stop"'*) turn=turn ;; esac ;;  # Rare: other spaces.
esac ;; esac
if [ "$2" = close ] && [ -z "$turn" ]; then
  # An ended turn concerns its own session only: do not start Node.js for every step of the others.
  # One search for all of them: one for each would slow every step of the agent once many sessions have ended.
  ended=
  for wait in "$1"-*.json "$1"-open.*; do
    case $wait in *-turn.json) ended=ended wait=; continue ;; esac
    [ -e "$wait" ] && break
  done
  if [ ! -e "$wait" ] && [ -n "$ended" ] && grep -qsF "\\"session\\":\\"$session\\"" "$1"-*-turn.json; then wait=.; fi
  # What the other client left is removed after a day, even if that client never runs again.
  if [ ! -e "$wait" ]; then
    for wait in *.json*; do [ -e "$wait" ] && break; done
    [ -e "$wait" ] && [ -n "$(find . -name '*.json*' -mmin +1440 2>/dev/null)" ] || exit 0
  fi
fi
# A later opening can have exactly the same timestamp as an earlier end.
# Record what each opening has seen before it publishes its own marker.
# Vibe runs the receiver synchronously.
pending=
if [ "$2" = open ] && [ "$1" != vibe ]; then
  for prior in "$1"-open.?????? "$1"-close.??????; do
    [ -f "$prior" ] && pending="$pending $prior"
  done
fi
# The end of a turn may add a line, so the events that follow wait for it as they do for a request.
if [ -n "$turn" ]; then kind=open; else kind=$2; fi
marker=$(mktemp "$1-$kind.XXXXXX" 2>/dev/null) || { rm -f "$home/heard-$1-$3"; exit 0; }  # A full disk: do not pass for heard.
printf '%s\\n%s\\n%s' "$session" "$pending" "$turn" >"$marker"
above=$(/bin/ps -o ppid= -p "$PPID" 2>/dev/null)
note() {
  trap '' HUP INT
  printf '%s' "$input" | "$node" "$receiver" "$home" "$client" "$mode" "$marker" "$texts" "$folder" "$PPID" $above || {
    [ $? = 3 ] && why=shape || why=
    rm -f "$home/heard-$client-$folder"
    [ ! -f "$home/settings-$client-$folder.json" ] || ( printf '%s' "$why" >"$home/unread-$client-$folder" )
  }
  rm -f "$marker"
}
client=$1 mode=$2 folder=$3 texts=\${4:-quiet}
# Vibe kills what a hook leaves in the background, so there the hook ends with the work: a blink, and only while a wait is open.
if [ "$client" = vibe ]; then note </dev/null >/dev/null 2>&1; else ( note ) </dev/null >/dev/null 2>&1 & fi
exit 0
`;

// This receiver is new: what the earlier one could not read says nothing about it.
export const forgetUnread = ({ id, folder }, home = peloteHome()) => remove(unreadFile(home, id, folder));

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
  for (const file of [recordFile, copyFile, heardFile, unreadFile]) remove(file(home, id, folder));
  waitsOf(home, id, folder, remove);
}

export function apply(step, { home = peloteHome() } = {}) {
  const showQuestions = step.texts;
  unchanged(step.target, step.before);
  // The same file, and still one that Pelote may write: a link can be moved, and a file protected, while the question is on the screen.
  if (canonical(step.file) !== step.target || step.before && (statSync(step.target).nlink > 1 || !(statSync(step.target).mode & 0o200))) throw new Changed();
  const dir = dirname(step.target);
  const first = mkdirSync(dir, { recursive: true, mode: 0o700 }), made = step.made || (first ?? false);
  const mode = step.before ? statSync(step.target).mode & 0o777 : 0o600;
  const file = recordFile(home, step.id, step.folder);
  const earlier = read(file);
  // The original is safe on disk before the settings change.
  const note = JSON.stringify({ id: step.id, file: step.target, asked: step.file, made, texts: showQuestions, hooks: countHooks(hooksIn(step.id, step.after.toString('utf8')), home, step.id, step.folder),
    original: step.original?.toString('base64') ?? null, written: digest(step.after) });
  save(file, note, 0o600);
  try { save(step.target, step.after, mode, step.before); } catch (error) {
    // Another connect wrote the very same settings meanwhile: its note must stay.
    if (error instanceof Changed && read(step.target)?.equals(step.after)) return showQuestions || dropTexts(home, step.id, step.folder);
    // The same, under the name that the other one gave to this folder.
    if (error instanceof Changed && connections(home).some(row => row.id === step.id && row.file === step.target && row.folder !== step.folder && row.texts === showQuestions && names(step.target, row.folder))) {
      forgetRecord(home, step.id, step.folder);
      return true;
    }
    if (earlier) save(file, earlier, 0o600);
    else remove(file);
    if (earlier && !showQuestions) mute({ id: step.id, mute: [step.folder] }, home);
    throw error;
  }
  if (step.drop) {
    // It may be the only copy of settings whose folder was renamed.
    const original = typeof step.drop.original === 'string' ? Buffer.from(step.drop.original, 'base64') : null;
    if (original && !original.equals(step.before)) save(step.copy = keptFile(home, step.id, original), original, 0o600);
    forgetRecord(home, step.id, step.drop.folder);
  }
  // Two connects at the same instant: one note for one file, the one that the file names.
  for (const row of connections(home)) if (row.id === step.id && row.file === step.target && !names(step.target, row.folder)) forgetRecord(home, row.id, row.folder);
  // The other one may have taken this note out, before the file named it. Without a note, these hooks would report to nobody.
  if (!existsSync(file) && names(step.target, step.folder)) save(file, note, 0o600);
  remove(heardFile(home, step.id, step.folder));  // Said by earlier hooks. The new ones may have to be trusted again.
  remove(unreadFile(home, step.id, step.folder));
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
function clean(id, file, record, home) {
  const format = formats[id];
  try {
    sweep(file);
    const now = read(file);
    if (now === null) return record ? 'lost' : 'untouched';
    const back = typeof record?.original === 'string' ? Buffer.from(record.original, 'base64') : null;
    if (back?.equals(now)) return 'untouched';
    if (statSync(file).nlink > 1 && mentions(now.toString('utf8'))) return 'linked';
    const mode = statSync(file).mode & 0o777;
    if (record && digest(now) === record.written && (back || record.original === null && file === record.file)) {
      if (back) save(file, back, mode, now);
      else { unchanged(file, now); remove(file); removeMade(file, record.made); }
      return 'restored';
    }
    const text = now.toString('utf8');
    if (!record && !mentions(text)) return 'untouched';
    const data = format.read(now);  // An empty or half-written file is not a file without Pelote.
    // Another file may have taken the place of the connected one, which still has its hooks: keep what it was.
    if (!mentions(text)) return record ? 'replaced' : 'untouched';
    const rest = format.without(data, home), other = otherHome(format.view(rest), home);
    if (other && isDeepStrictEqual(rest, data)) return 'untouched';
    const next = format.write(rest, text);
    if (!other && next && mentions(next.toString('utf8'))) return id === 'vibe' ? 'edited' : 'failed';
    if (next) save(file, next, mode, now);
    else { unchanged(file, now); remove(file); removeMade(file, record?.made); }
    return 'cleaned';
  } catch (error) {
    if (error instanceof Changed) return 'changed';
    if (error instanceof Edited) return 'edited';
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
  dropNote(home);
  dropPresence(home);
  for (const name of readdirSync(home)) if (/^(heard|unread)-(claude|codex|vibe|opencode)-[0-9a-f]{12}$/.test(name)) remove(join(home, name));
  // The folder behind a link was chosen by the user, and the link would lead nowhere without it.
  if (!lstatSync(askedHome(), { throwIfNoEntry: false })?.isSymbolicLink()) removeEmpty(home);
}

const names = (file, folder) => { try { return read(file)?.toString('utf8').includes(` ${folder}`) ?? false; } catch { return false; } };

export function disconnect(home = peloteHome()) {
  const records = connections(home);
  // The settings in use may have moved since connect, or be all that is left of a lost Pelote folder.
  // An address that cannot be followed for one client must not keep the other one connected.
  const follow = path => { try { return canonical(path); } catch { return path; } };
  const current = Object.fromEntries(Object.keys(clients).map(id => [id, follow(settingsFile(id))]));
  const done = new Set(records.map(record => follow(record.file)));
  const results = records.map(record => {
    const { id, folder } = record;
    let file = follow(record.file);
    // Settings that moved still name the folder they came from. Any others belong to another profile.
    if (!existsSync(file) && !done.has(current[id]) && names(current[id], folder)) done.add(file = current[id]);
    const result = { id, name: clientNames[id], file, state: clean(id, file, record, home) };
    if (['restored', 'cleaned', 'untouched', 'lost', 'replaced'].includes(result.state)) {
      try {
        if (['lost', 'replaced'].includes(result.state) && record.original) {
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
    const state = clean(id, file, undefined, home);
    if (state !== 'untouched') results.push({ id, name: clientNames[id], file, state });
  }
  results.push(...reportsElsewhere(home));
  // A record that cannot be read may hold the only copy of the earlier settings.
  for (const { id, name } of damaged(home)) results.push({ id, name: clientNames[id], file: join(home, name), state: 'damaged' });
  if (!results.some(result => result.left)) try { tidy(home); } catch { for (const result of results) result.left = true; }
  return results;
}
