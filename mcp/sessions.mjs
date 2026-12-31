// Finds the sessions that Claude Code and Codex already keep on this computer. Only reads, and only a bounded part.
// It keeps dates and folders. The text of a conversation goes through memory while a line is parsed, and is never kept.
import { createHash } from 'node:crypto';
import { closeSync, existsSync, lstatSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

export const limits = {
  files: 20_000,         // Names looked at in one listing.
  sessions: 400,         // The latest ones are opened, the others are only counted.
  helpers: 1000,         // Files of helpers, the agents that a session starts itself.
  head: 256 << 10,       // Where the folder of a session is found.
  tail: 256 << 10,       // Enough to know how an older session ended.
  day: 64 << 20,         // For one file, to rebuild its last 24 hours.
  total: 2 * 1024 ** 3,  // For all of them, at the first reading.
  line: 4 << 20,
  chunk: 1 << 20
};
export const slot = 600, slots = 144;     // Ten minutes, for 24 hours.
const recent = 300_000;                   // A sign of life older than this proves nothing.

export const hash = value => createHash('sha256').update(String(value)).digest('hex').slice(0, 12);

// The same project as receive.mjs, so that a wait and a session meet. That file runs when it is imported.
export function projectRoot(cwd) {
  try { cwd = realpathSync(cwd); } catch { /* deleted meanwhile */ }
  for (let dir = cwd; dir !== dirname(dir); dir = dirname(dir)) if (existsSync(join(dir, '.git'))) return dir;
  return cwd;
}

// Several worktrees of one repository are one project for a person.
export function mainRoot(root) {
  try {
    const file = join(root, '.git'), stat = statSync(file);
    if (!stat.isFile() || stat.size > 4096) return root;  // Reading a pipe would never end.
    const [, main] = readFileSync(file, 'utf8').match(/^gitdir: (.+)[/\\]\.git[/\\]worktrees[/\\][^/\\]+\s*$/) ?? [];
    if (main) return realpathSync(resolve(root, main));
  } catch { /* a folder, or no repository */ }
  return root;
}

export function sessionFolders(env = process.env, home = homedir()) {
  const claude = env.CLAUDE_CONFIG_DIR ? [resolve(env.CLAUDE_CONFIG_DIR)] : [join(home, '.claude'), join(env.XDG_CONFIG_HOME || join(home, '.config'), 'claude')];
  return { claude, codex: [resolve(env.CODEX_HOME || join(home, '.codex'))] };
}

const names = (dir, refused) => { try { return readdirSync(dir, { withFileTypes: true }); } catch (error) { if (!['ENOENT', 'ENOTDIR'].includes(error.code)) refused?.(); return []; } };
const isFolder = path => { try { return lstatSync(path).isDirectory(); } catch { return false; } };
const usable = cwd => typeof cwd === 'string' && cwd.startsWith('/') && cwd.length <= 4096;
const time = value => { const at = typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(at) ? at : undefined; };

// What one line says: a date, and whether the turn is over. Undefined when the line says nothing.
// "notice", "typed" and "aside" are for the commands that Claude Code runs itself, like /model: no turn starts.
const parsers = {
  claude(row) {
    if (row.type !== 'user' && row.type !== 'assistant') return;
    const at = time(row.timestamp);
    if (at === undefined) return;
    if (row.isMeta) return opening(row)?.startsWith('<local-command-caveat>') ? { at, notice: true } : undefined;
    if (row.type === 'assistant') return { at, over: ['end_turn', 'stop_sequence', 'max_tokens', 'refusal'].includes(row.message?.stop_reason) };
    if (row.isCompactSummary) return { at, aside: true };
    const first = opening(row) ?? '';
    if (/^<(?:local-command|bash)-std/.test(first)) return { at, aside: true, answer: true };
    // Claude Code writes the last sentence itself when the person presses Escape.
    return { at, typed: /^<(?:command-|bash-input>)/.test(first), over: first.startsWith('[Request interrupted by user') };
  },
  codex(row) {
    const kind = row.payload?.type;
    if (!['event_msg', 'response_item'].includes(row.type) || kind === 'thread_settings_applied') return;
    const at = time(row.timestamp);
    if (at === undefined) return;
    if (['task_complete', 'turn_complete', 'turn_aborted'].includes(kind)) return { at, over: true };
    // The count of tokens may be written after the end of a turn.
    return { at, over: kind === 'token_count' ? undefined : false };
  }
};
function opening({ message }) {
  const content = message?.content, first = Array.isArray(content) ? content[0]?.text : content;
  return typeof first === 'string' ? first : undefined;
}
// Some lines are huge and hold no date of use: they are left out before they are parsed.
const useful = { claude: /^\{"(?:parentUuid|type":"(?:user|assistant)|uuid|sessionId|isSidechain|message|timestamp)/, codex: /"type":"(?:event_msg|response_item)"/ };

const heads = {
  claude(row) {
    if (typeof row.cwd !== 'string' || !row.cwd) return;
    return { cwd: row.cwd, since: time(row.timestamp) };
  },
  codex(row) {
    if (row.type !== 'session_meta' || typeof row.payload?.cwd !== 'string') return;
    const { cwd, id, session_id: session, source } = row.payload;
    const helper = Boolean(source && typeof source === 'object' && source.subagent);
    return { cwd, since: time(row.payload.timestamp) ?? time(row.timestamp), thread: String(id ?? ''), parent: helper ? String(session ?? '') : undefined, helper };
  }
};

function readAt(fd, buffer, from, length) {
  let done = 0;
  while (done < length) {
    const n = readSync(fd, buffer, done, length - done, from + done);
    if (!n) break;
    done += n;
  }
  return done;
}

const parse = text => { try { const row = JSON.parse(text); return row && typeof row === 'object' ? row : undefined; } catch { return undefined; } };

function* lines(buffer, length) {
  let from = 0;
  for (let end; (end = buffer.indexOf(10, from)) >= 0 && end < length; from = end + 1) yield [from, end];
  return from;
}

export function createReader({ folders = sessionFolders(), now = Date.now, max = {} } = {}) {
  const cap = { ...limits, ...max };
  const files = new Map();  // One entry per file, kept from one reading to the next.
  const roots = new Map();
  let queue = [], spent = 0, older = 0, crowded = false, unlisted = false, listed = 0, cost = 0, found = {}, barred = {};

  const since = () => (Math.floor(now() / 1000 / slot) - slots + 1) * slot * 1000;

  function place(cwd) {
    let row = roots.get(cwd);
    if (!row) {
      const root = projectRoot(cwd), main = mainRoot(root);
      roots.set(cwd, row = { root: main, places: [...new Set([hash(root), hash(main)])] });
    }
    return row;
  }

  // Names and dates only. Links are not followed.
  function list() {
    const began = performance.now(), rows = [];
    let left = cap.files;
    crowded = unlisted = false;
    roots.clear();  // A folder may become a repository.
    found = {};
    barred = {};
    const add = (tool, home, file, helperOf) => {
      if (left-- <= 0) { unlisted = crowded = true; return; }
      try {
        const { size, mtimeMs, ino } = statSync(file);
        rows.push({ tool, home, file, size, mtime: mtimeMs, ino, helperOf });
      } catch { /* gone meanwhile */ }
    };
    const refused = tool => () => { barred[tool] = true; };
    const seen = new Set();
    const homes = tool => folders[tool].filter(folder => {
      try { folder = realpathSync(folder); } catch { return false; }
      return !seen.has(folder) && seen.add(folder);
    });
    for (const home of homes('claude')) {
      found.claude = true;
      for (const project of names(join(home, 'projects'), refused('claude'))) {
        if (!project.isDirectory()) continue;
        const dir = join(home, 'projects', project.name);
        for (const file of names(dir, refused('claude'))) if (file.isFile() && file.name.endsWith('.jsonl')) add('claude', home, join(dir, file.name));
      }
    }
    const walk = (tool, dir, depth, each) => {
      if (left <= 0) { unlisted = crowded = true; return; }
      // The latest first: Codex names its folders by date.
      for (const entry of names(dir, refused(tool)).sort((a, b) => a.name < b.name ? 1 : -1)) {
        if (entry.isDirectory() && depth > 0) walk(tool, join(dir, entry.name), depth - 1, each);
        else if (entry.isFile() && entry.name.endsWith('.jsonl')) each(join(dir, entry.name));
      }
    };
    for (const home of homes('codex')) {
      found.codex = true;
      walk('codex', join(home, 'sessions'), 3, file => add('codex', home, file));
    }
    // A session waits for its helpers, and stays silent while they work.
    const main = rows.filter(row => row.tool === 'claude' && row.mtime > now() - 2 * 86_400_000);
    for (const { file, home } of main) {
      const dir = join(file.slice(0, -'.jsonl'.length), 'subagents');
      if (isFolder(dir)) walk('claude', dir, 3, path => add('claude', home, path, file));
    }
    rows.sort((a, b) => b.mtime - a.mtime);

    let sessions = 0, helpers = 0;
    older = 0;
    const kept = new Set();
    for (const row of rows) {
      const today = row.mtime >= since();
      if (row.helperOf && !today) continue;
      if (row.helperOf ? ++helpers > cap.helpers : ++sessions > cap.sessions) {
        if (today) crowded = true;
        if (!row.helperOf) older++;
        continue;
      }
      kept.add(row.file);
      const known = files.get(row.file);
      if (known && known.ino === row.ino && known.size <= row.size) {
        // Its folder may come with the lines that were added.
        if (known.size < row.size && known.head && !known.head.cwd) known.head = undefined;
        known.size = row.size;
        known.mtime = row.mtime;
        continue;
      }
      files.set(row.file, { ...row, key: hash(row.file), minutes: new Set(), next: undefined, last: undefined, over: undefined, broken: false, cut: undefined });
    }
    for (const file of files.keys()) if (!kept.has(file)) files.delete(file);
    queue = [...files.values()].filter(row => !row.head || row.next !== row.size).sort((a, b) => b.mtime - a.mtime);
    listed = now();
    cost = performance.now() - began;
  }

  function readHead(row, fd, most = cap.head) {
    const buffer = Buffer.allocUnsafe(Math.min(most, row.size)), n = readAt(fd, buffer, 0, buffer.length);
    let first;
    for (const [from, end] of lines(buffer, n)) {
      const data = parse(buffer.toString('utf8', from, end)), head = data && heads[row.tool](data);
      first ??= data && time(data.timestamp);
      if (head) { row.head = { ...head, since: first ?? head.since }; return; }
    }
    // The first line of Codex may be longer than what is read here: its folder comes early in it.
    const text = buffer.toString('utf8', 0, n), cwd = row.tool === 'codex' && text.startsWith('{') && /"type":"session_meta"/.test(text) && text.match(/"cwd":("(?:[^"\\]|\\.)*")/)?.[1];
    if (cwd) row.head = { cwd: parse(`{"cwd":${cwd}}`)?.cwd, thread: text.match(/"id":"([^"]+)"/)?.[1] ?? '', since: time(text.match(/^\{"timestamp":"([^"]+)"/)?.[1]), helper: /"source":\{"subagent"/.test(text), parent: text.match(/"session_id":"([^"]+)"/)?.[1] };
    // The first message of Claude Code may hold a picture.
    if (!row.head && row.tool === 'claude' && most < cap.line && n < row.size) return readHead(row, fd, cap.line);
    row.head ??= { lost: row.size > 0 };
  }

  // The first date after a position, or nothing when a very long line hides it.
  function dateAt(row, fd, from) {
    const buffer = Buffer.allocUnsafe(Math.min(cap.tail, row.size - from)), n = readAt(fd, buffer, from, buffer.length);
    let skipped = false;
    for (const [start, end] of lines(buffer, n)) {
      if (!skipped) { skipped = true; continue; }  // Cut in the middle.
      const said = parsers[row.tool](parse(buffer.toString('utf8', start, end)) ?? {});
      if (said) return said.at;
    }
  }

  // Where the last 24 hours start in a long file.
  function start(row, fd) {
    if (row.mtime < since()) return Math.max(0, row.size - cap.tail);
    for (let back = cap.chunk; back < cap.day; back *= 4) {
      if (back >= row.size) return 0;
      if (dateAt(row, fd, row.size - back) < since()) return row.size - back;
    }
    return Math.max(0, row.size - cap.day);
  }

  // Reads what was added since the last time. Returns false when the time given is over.
  function readRows(row, fd, until) {
    if (row.next === undefined) {
      row.next = start(row, fd);
      row.skip = row.next > 0;
      row.first = row.next > 0 && row.mtime >= since();
    }
    let size = cap.chunk;
    while (row.next < row.size) {
      if (performance.now() > until) return false;
      if (spent > cap.total && !row.fresh && !row.short) {
        row.short = true;
        if (row.size - row.next > cap.tail) { row.next = row.size - cap.tail; row.skip = true; row.first = false; row.cut = now(); }
      }
      const length = Math.min(size, row.size - row.next), buffer = Buffer.allocUnsafe(length), n = readAt(fd, buffer, row.next, length);
      if (!row.fresh) spent += n;
      let used = 0;
      for (const [from, end] of lines(buffer, n)) {
        used = end + 1;
        if (row.skip) { row.skip = false; continue; }
        if (!useful[row.tool].test(buffer.latin1Slice(from, Math.min(end, from + 200)))) continue;
        const data = parse(buffer.toString('utf8', from, end));
        if (!data) { row.broken = true; continue; }
        const said = parsers[row.tool](data);
        if (!said || said.at > now() + 60_000) continue;
        if (said.notice) { row.notice = true; continue; }
        const local = said.typed && row.notice;
        row.notice = false;
        if (row.first) { row.first = false; if (said.at > since()) row.cut = Math.max(row.cut ?? 0, said.at); }
        if (said.at >= since()) row.minutes.add(Math.floor(said.at / 60_000));
        // Older versions write no notice: only the answer tells that the command started no turn.
        if (said.answer && row.before) Object.assign(row, row.before);
        row.before = said.typed && !local ? { last: row.last, over: row.over } : undefined;
        if (said.aside || local) { row.last ??= said.at; continue; }
        if (row.last === undefined || said.at >= row.last) row.last = said.at;
        // The end of a helper is the end of its own file, never of its session.
        if (said.over !== undefined && (row.helperOf || !data.isSidechain)) row.over = said.over;
      }
      if (used) { row.next += used; size = cap.chunk; continue; }
      if (!n) break;                              // It became shorter meanwhile: the next listing sees it.
      if (row.next + n >= row.size) break;        // A line still being written.
      if (size < cap.line) { size = cap.line; continue; }
      row.next += n;                              // Too long to be read: what it says is not known.
      row.skip = true;
      if (!useful[row.tool].test(buffer.latin1Slice(0, 200))) continue;
      row.over = undefined;
      row.cut = Math.max(row.cut ?? 0, row.mtime);
    }
    row.fresh = true;
    // Asked again only when the file grows.
    row.seen = row.size;
    return true;
  }

  // One slice of work. True once everything that is needed was read.
  function step(ms = 200) {
    const until = performance.now() + ms;
    if (!queue.length) list();
    while (queue.length) {
      const row = queue[0];
      if (!(row.seen === row.size && row.head)) {
        let fd;
        try {
          fd = openSync(row.file, 'r');
          if (!row.head) readHead(row, fd);
          if (!readRows(row, fd, until)) return false;
        } catch { row.head ??= { lost: true }; row.broken = true; row.seen = row.size; } finally { if (fd !== undefined) closeSync(fd); }
      }
      queue.shift();
      if (performance.now() > until) return !queue.length;
    }
    return true;
  }

  // How long to rest before the next listing: a slow disk is asked less often.
  const due = () => now() - listed > Math.max(3000, cost * 20);

  function sessions() {
    const from = since(), all = [...files.values()], byThread = new Map(), out = new Map();
    const prune = row => { for (const minute of row.minutes) if (minute * 60_000 < from) row.minutes.delete(minute); return row.minutes; };
    let lost = 0;
    const make = row => {
      const { root, places } = place(row.head.cwd);
      return { key: row.key, tool: row.tool, home: row.home, root, places, since: row.head.since, last: row.last, own: row.last, over: row.over, minutes: new Set(prune(row)), cut: row.cut, helpers: 0, reading: row.seen === undefined };
    };
    for (const row of all) {
      if (row.helperOf || !row.head || row.head.helper) continue;
      if (!usable(row.head.cwd)) { if (row.size) lost++; continue; }
      const session = make(row);
      out.set(row.file, session);
      if (row.head.thread) byThread.set(row.head.thread, session);
    }
    const alone = [];
    for (const row of all) {
      if (!row.helperOf && !row.head?.helper) continue;
      const parent = row.helperOf ? out.get(row.helperOf) : byThread.get(row.head.parent);
      if (!parent) { if (usable(row.head?.cwd)) alone.push({ ...make(row), alone: true }); continue; }
      for (const minute of prune(row)) parent.minutes.add(minute);
      if (row.cut) parent.cut = Math.max(parent.cut ?? 0, row.cut);
      if (row.last !== undefined && !(parent.last >= row.last)) parent.last = row.last;
      // It writes now, whatever its session said last. Many helpers never write their end: that of the session says it.
      if (row.over === false && now() - row.last < recent && !(parent.over === true && parent.own >= row.last)) parent.helpers++;
    }
    return { at: now(), since: from, sessions: [...out.values()], alone, older, crowded, unlisted, lost, found: { ...found }, barred: { ...barred }, reading: queue.length > 0 || !listed };
  }

  return { step, due, sessions };
}

// Only what the file proves. "unknown" is a real answer: a silent session may be working, blocked or closed.
export function stateOf({ last, over, helpers }, now = Date.now()) {
  if (helpers) return 'active';
  if (last === undefined) return 'unknown';
  if (over === true) return 'ended';
  return over === false && now - last < recent ? 'active' : 'unknown';
}
