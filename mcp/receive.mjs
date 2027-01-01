// Started by hook.sh when Claude Code, Codex, Mistral Vibe or OpenCode reports an event.
// Runs in the background, so events may overlap: the markers left by hook.sh give their order.
// Keeps one small file per open wait and removes it when the wait ends. No network, no output, no log.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const short = value => createHash('sha256').update(String(value)).digest('hex').slice(0, 12);
const questions = Object.assign(Object.create(null), { AskUserQuestion: 'question', ExitPlanMode: 'plan', request_user_input: 'question' });
const notice = 'notice', turn = 'turn';

const isText = value => typeof value === 'string' && value !== '';

// What this file and hook.sh write in the folder, and nothing else.
const own = /^(claude|codex|vibe|opencode)-(([0-9a-f]{12}-){2}([0-9a-f]{12}|notice|turn)\.json(\.new-\d+)?|(open|close)\.\w{6})$/;

// The same arguments may come back in another order.
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const sorted = (key, value) => isObject(value)
  ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1)) : value;

// Arguments nested too deep to be written again: the same words for the request and for its end.
const written = value => { try { return JSON.stringify(value ?? {}, sorted); } catch { return 'too deep'; } };

// An answered question comes back with its answers, and Codex adds a reason to a request:
// compare only what stays the same between the request and the finished call.
function call({ hook_event_name: name, tool_name: tool, tool_input: input, mcp_server_name: form, elicitation_id: id, request }) {
  // OpenCode numbers its requests. Vibe does not, but it asks one thing at a time: a new request replaces the one before.
  if (client === 'opencode') return short(request);
  if (client === 'vibe') return notice;
  if (name === 'Notification') return notice;
  if (form !== undefined) return short('form\n' + form + '\n' + (id ?? ''));
  if (questions[tool] === 'plan') return short(tool);
  // Claude Code may ask two questions at once with the same words. The title and the choices come back as they were.
  if (questions[tool]) return short(tool + '\n' + JSON.stringify([].concat(input?.questions ?? []).map(q =>
    client === 'claude' ? [q?.question, q?.header, [].concat(q?.options ?? []).map(choice => choice?.label)] : q?.question)));
  // Only the reason given for a command may differ: Codex adds it to the request and leaves it out at the end.
  // Elsewhere, and in every tool of an MCP server, "description" is a real argument.
  const { description, ...rest } = isObject(input) ? input : {};
  if (typeof rest.command !== 'string' || String(tool).startsWith('mcp__')) return short(tool + '\n' + written(input));
  // Codex trims a patch in the request, and gives it at the end as the model wrote it.
  if (client === 'codex' && tool === 'apply_patch') return short(tool + '\n' + (/\*\*\* Begin Patch[^]*\*\*\* End Patch/.exec(rest.command)?.[0] ?? rest.command.trim()));
  return short(tool + '\n' + (client === 'codex' ? rest.command : written(rest)));
}

// The same request, when another terminal of the session already waits for it.
const twin = () => short(call(event) + '\n' + asker.pid);
// The end of a turn, in the same way: one terminal may be done while the other one asks.
const turns = () => [turn, short(turn + '\n' + asker.pid)];

// A request to call Pelote itself: its server recognizes it by this, and leaves it out of its own answer.
function asksPelote({ tool_name: tool, tool_input: input }) {
  // Vibe and OpenCode give the name of the tool, and not what it is called with.
  if (['vibe', 'opencode'].includes(client)) {
    const [, name] = /[._](pelote_(?:list_projects|get_project|list_tasks|usage|limits))$/.exec(tool) ?? [];
    return name && { pelote: short(name) };
  }
  const [, name] = /^mcp__.+__(pelote_[a-z_]+)$/.exec(tool) ?? [];
  return name && { pelote: short(name + '\n' + written(input)) };
}

function projectRoot(cwd) {
  if (!isText(cwd)) return '/';  // Shown as "Computer": a wait without its folder is better than none.
  try { cwd = realpathSync(cwd); } catch { /* deleted meanwhile */ }
  for (let dir = cwd; dir !== dirname(dir); dir = dirname(dir)) if (existsSync(join(dir, '.git'))) return dir;
  return cwd;
}

// The client that is asking. While it runs, an old question is still a real one.
// Vibe is written in Python: depending on how it was installed, only that name may show.
let looked = false;
function owner(client, parents) {
  try {
    const rows = new Map(execFileSync('/bin/ps', ['-axo', 'pid=,ppid=,lstart=,comm='],
      { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' }, maxBuffer: 20_000_000 }).split('\n').flatMap(line => {
      const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.*)$/);
      return m ? [[+m[1], { parent: +m[2], started: m[3].replace(/\s+/g, ' '), name: m[4] }]] : [];
    }));
    looked = rows.size > 0;
    for (let pid = parents.find(p => rows.has(p)); rows.has(pid); pid = rows.get(pid).parent) {
      const { started, name } = rows.get(pid);
      const found = [client, ...client === 'vibe' ? ['python'] : []].find(word => name.toLowerCase().includes(word));
      if (found) return { pid, started, ...found !== client && { process: found } };
    }
  } catch { /* unknown */ }
  return { pid: null, started: null };
}

function questionText({ tool_input: input }) {
  const [first, ...more] = [].concat(input?.questions ?? []);
  if (typeof first?.question !== 'string' || !first.question.trim()) return undefined;
  const text = first.question.trim().replace(/\s+/g, ' ');
  const letters = [...text];  // Never half an emoji.
  return (letters.length > 200 ? letters.slice(0, 199).join('') + '…' : text) + (more.length ? ` (+${more.length} more)` : '');
}

// What connect noted for these settings, or nothing once they are disconnected.
function record() {
  try { return JSON.parse(readFileSync(join(home, `settings-${client}-${folder}.json`), 'utf8')); } catch { return null; }
}

// The last paragraph, or the one that asks just before a list of choices: "Which one?", an empty line, then "1. Blue".
// Only a paragraph that ends with the question mark: a list often follows an explanation too.
function lastPart(text) {
  const parts = text.split(/\n\s*\n/), last = parts.at(-1), asked = part => /[?？][*_"'”’»)\]]*\s*$/.test(part);
  const choice = /^\s*(?:[-*+•]\s|[*_]{0,2}\(?(?:\d{1,2}|[A-Za-z])[.):][*_]{0,2}\s|\|)/;
  // The list may start on the very next line: then only what comes before it asks.
  const intro = part => {
    const lines = part.split('\n'), from = lines.findIndex(line => choice.test(line));
    return from > 0 && lines.slice(from).every(line => choice.test(line) || /^\s/.test(line)) ? lines.slice(0, from).join('\n') : part;
  };
  // Up to what introduces the list. A paragraph set back belongs to the choice above it.
  let i = parts.length - 1;
  while (i > 0 && (choice.test(parts[i]) || /^\s/.test(parts[i]))) i--;
  const before = intro(parts[i]), list = i < parts.length - 1 && (before !== parts[i] || choice.test(parts[i + 1]));
  if (list && asked(before)) return before;
  return asked(intro(last)) ? intro(last) : last;
}

// The question an agent leaves in its last paragraph, or just before its last list, outside code and links. Without one, it only finished.
// Its own line and sentence, nothing before: the line above may hold a key.
function chatQuestion(message) {
  if (typeof message !== 'string') return undefined;
  // Stands for code and links. The sign after a link still ends its sentence.
  const hidden = '\uE000';
  const plain = message.replaceAll(hidden, '').replace(/```[^]*?(?:```|$)/g, '').replace(/^[ \t]*~~~[^]*?(?:^[ \t]*~~~|$(?![^]))/gm, '');
  // Lines set back by four spaces are code, unless they end with a question mark or belong to a list. There, a false alarm is better than a question that nobody sees.
  const listed = /^ {0,3}(?:[-*+]|\d+[.)])\s/m.test(plain);
  const code = line => /^(?: {4}|\t)/.test(line) && !/[?？!][*_"'”’»)\]]*$/.test(line.trimEnd()) && (!listed || /=>| = /.test(line));
  const text = plain.split('\n').filter(line => !code(line)).join('\n')
    // The words of a link are a title: "[How do I start it?](README.md)".
    .replace(/\[[^\[\]\n]*\]\((?:[^()\n]|\([^()\n]*\))*\)/g, hidden).replace(/\]\([^()\n]*\)/g, ']' + hidden)
    // A mark inside an address or an expression ends no sentence: "page.html?mode=1", "a?.b".
    .replace(/(?<!\?)\?+(?=[\w=&%#/$+{]|\.\w)/g, hidden)
    .replace(/``[^\n]*?``|`[^`\n]*`|https?:\/\/\S*[^\s.!?…,;:)>\]"'*_]/g, hidden).trim();
  const last = lastPart(text);
  // Plain searches, not one expression: a very long message must stay quick.
  const end = Math.max(last.lastIndexOf('?'), last.lastIndexOf('？'));
  if (end < 0) return undefined;
  let start = end;
  while (start > 0 && '?？!'.includes(last[start - 1])) start--;
  // A dot ends a sentence only before a space: "package.json" stays whole.
  // Bold, quotes and brackets may close in between: "**The key is 12.** Shall I go on?"
  const ended = space => {
    if (!/\s/.test(last[space])) return false;
    let sign = space - 1;
    while (sign >= 0 && '*_~"\'”’»)]'.includes(last[sign])) sign--;
    return sign >= 0 && '.!?…'.includes(last[sign]);
  };
  while (start > 0 && !/[\n？。！]/.test(last[start - 1]) && !ended(start)) start--;
  const asked = last.slice(start, end + 1).trim().replace(/\s+/g, ' ').replaceAll(hidden, '…');
  const letters = [...asked];
  return letters.length > 200 ? letters.slice(0, 199).join('') + '…' : asked;
}

const remove = file => { try { unlinkSync(file); } catch { /* already gone */ } };

const [home, client, mode, marker, show, folder, ...parents] = process.argv.slice(2);
const waits = join(home, 'waits');
const time = file => { try { return statSync(file).mtimeMs; } catch { return NaN; } };
const at = time(join(waits, marker));
// Read now: once the computer has slept, this marker is old enough to be removed with the leftovers, here or by another event.
const before = (() => { try { return markerInfo(join(waits, marker)).prior; } catch { return undefined; } })();
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
// 3 tells hook.sh that this event cannot be read. Any other failure, such as a full disk, says nothing about the tool.
const event = (() => { try { return JSON.parse(Buffer.concat(chunks)) ?? process.exit(3); } catch { return process.exit(3); } })();
// Noted after this event. A date still to come means that the clock was set back: then it is older.
const newer = wait => Date.parse(wait.at) > at && Date.parse(wait.at) <= Date.now();
// Grok and Cursor also run the hooks of Claude Code, and mark their events with these keys.
if (event.hookEventName !== undefined || event.cursor_version !== undefined) process.exit();
// What Pelote needs to know whose wait this is, and when it ends. A tool that changed one of these is said, while the wait is shown as well as it can be.
function understood() {
  const { hook_event_name: name, session_id: id, cwd, tool_name: tool, request, last_assistant_message: said } = event;
  if (name === 'plugin.loaded') return true;  // Said by the plugin of Pelote itself, before any session.
  if (!isText(name) || !isText(id)) return false;
  if (mode === 'open' && !isText(cwd)) return false;
  if (['PermissionRequest', 'PreToolUse'].includes(name) && !isText(tool)) return false;
  if (/^(permission|question)\./.test(name) && !isText(request)) return false;
  // Codex gives null when there is no message. Anything else would pass for the end of a turn without a question.
  return name !== 'Stop' || said === undefined || said === null || typeof said === 'string';
}
const session = client + '-' + short(folder + '\n' + event.session_id) + '-';
const mine = session + short(event.agent_id ?? '') + '-';
const name = event.hook_event_name;
// Now: a client that is leaving may be gone in a moment.
const above = parents.map(Number), asker = owner(client, above);

// The same session may be open in two terminals, and each answers for its own waits only.
// A client that already left is not found any more: then a wait is its own when the hook came from that process.
const another = wait => Boolean(wait.pid) && (asker.pid ? wait.pid !== asker.pid : looked && !above.includes(wait.pid)) && alive(wait);

// A hook already running during an upgrade has only the first line.
function markerInfo(file) {
  const [id, prior, kind] = readFileSync(file, 'utf8').split('\n');
  return { id, prior: prior?.split(' ').filter(Boolean), ends: kind === turn };
}

// Requests and ends that came before this event may still be on their way to the disk.
async function settled(prior) {
  if (prior?.length === 0) return;
  // A marker holds its session. One that stays was left by a hook that was killed: forget it after half a minute.
  const late = () => readdirSync(waits).some(row => {
    const file = join(waits, row);
    if (row === marker) return false;
    if (prior) {
      if (!prior.includes(row) || !/^[a-z]+-(open|close)\.[a-zA-Z0-9]{6}$/.test(row)) return false;
    } else {
      if (!row.startsWith(client + '-open.') || !(time(file) <= at)) return false;
      if (mode === 'open' && time(file) === at && row > marker) return false;
    }
    const age = Date.now() - time(file);
    if (age < 0) return false; // The clock moved back. Do not wait on a future marker.
    let from;
    try { from = markerInfo(file); } catch { return false; }
    if (!from.id) return age < 2000;
    if (from.id !== String(event.session_id) || from.prior?.includes(marker)) return false;
    // Two ends at the same instant must not wait for each other.
    if (from.ends && name === 'Stop' && time(file) === at && row > marker) return false;
    if (age > 30_000) remove(file);
    return age <= 30_000;
  });
  while (late()) await new Promise(done => setTimeout(done, 100));
}

function put(file, wait) {
  const next = `${file}.new-${process.pid}`;
  writeFileSync(next, JSON.stringify(wait), { mode: 0o600 });
  renameSync(next, file);
}

// Written in place, over as many signs: the answer may take this wait out meanwhile, and a new file would bring it back.
const unconfirmed = '"confirmed":false';
function confirm(last) {
  if (last?.wait.confirmed !== false || !record()) return;
  let open;
  try {
    const from = readFileSync(last.file).indexOf(unconfirmed);
    open = openSync(last.file, 'r+');
    if (from > 0) writeSync(open, '"confirmed":true ', from);
  } catch { /* already gone */ } finally { if (open !== undefined) closeSync(open); }
}

// A prompt without an event of its own, such as a network request, is only known by its notification.
// Every other prompt sends that notification too, and is already here.
function known() {
  if (name !== 'Notification') return false;
  // It does not say which agent asks, so any wait of the session may be the same prompt.
  const same = readdirSync(waits).flatMap(row => {
    if (!row.startsWith(session) || !row.endsWith('.json')) return [];
    try { const wait = JSON.parse(readFileSync(join(waits, row))); return wait.kind !== turn && !wait.unsure && (!wait.pid || alive(wait) && !another(wait)) ? [{ file: join(waits, row), wait }] : []; } catch { return []; }
  });
  // Claude Code sends it only while its prompt is on the screen. It says nothing when the person approves, so this is the one
  // proof that an approval is still open. The one asked last: an older one may be a command that runs since.
  const last = same.filter(({ wait }) => !newer(wait)).sort((a, b) => b.wait.at.localeCompare(a.wait.at))[0];
  confirm(last);
  return same.length > 0;
}

// Does this process still look like the client that asked?
function alive({ pid, client, process: name = client }) {
  if (!pid) return false;
  try {
    const [state, ...words] = execFileSync('/bin/ps', ['-o', 'stat=,comm=', '-p', String(pid)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split(/\s+/);
    return !state.startsWith('Z') && words.join(' ').toLowerCase().includes(name);  // Z: dead, not collected by its parent yet.
  } catch (error) { return error.status !== 1; }  // 1: no such process. Anything else: ps did not work.
}

// Leftovers of clients and hooks that were killed.
for (const row of readdirSync(waits).filter(row => own.test(row))) {
  const file = join(waits, row);
  const age = Date.now() - time(file);
  if (!row.includes('.json')) { if (age > 300_000) remove(file); continue; }
  if (!(age > 86_400_000)) continue;
  try { if (!row.endsWith('.json') || !alive(JSON.parse(readFileSync(file)))) remove(file); } catch { remove(file); }
}

// A preceding Stop must finish before this request can replace an older one
// at the same path. Notifications also wait for earlier requests, never
// for a later request that is itself waiting for this turn to finish.
if (mode === 'open' && client !== 'vibe') {
  if (name === 'Notification') await settled(before);
  else if (before) await settled(before.filter(row => {
    if (row.startsWith(client + '-close.')) return true;
    try { return markerInfo(join(waits, row)).ends; } catch { return false; }
  }));
}
if (mode === 'open' && !known()) {
  const root = projectRoot(event.cwd);
  const kind = name === 'Elicitation' ? 'form' : name === 'question.asked' || event.notification_type === 'question_asked' ? 'question' : questions[event.tool_name] ?? 'approval';
  const wait = { client, folder, kind, project: basename(root).trim() || 'Computer', place: short(root),
    at: new Date(at).toISOString(), ...asker, ...asksPelote(event), ...client === 'claude' && kind === 'approval' && { confirmed: name === 'Notification' } };
  const noted = file => { try { return JSON.parse(readFileSync(file)); } catch { return {}; } };  // {}: the first one.
  let file = join(waits, mine + call(event) + '.json');
  if (another(noted(file))) file = join(waits, mine + twin() + '.json');
  const skip = newer(noted(file));
  // Ask last: the person may have changed their mind while this was running.
  const settings = record();
  if (show === 'text' && settings?.texts === true && kind === 'question') wait.text = questionText(event);
  if (!skip && settings) {
    put(file, wait);
    // Not when it came after this event, which took longer to get here.
    const unread = join(home, `unread-${client}-${folder}`);
    if (understood() && !(time(unread) > at)) remove(unread);
  }
  // It asks for something, so it is at work again.
  for (const kind of turns()) {
    const ended = join(waits, mine + kind + '.json');
    if (!newer(noted(ended)) && !another(noted(ended))) remove(ended);
  }
} else if (mode === 'close') {
  await settled();
  // Claude Code lists what still runs when a turn ends: without a helper, no helper can be asking.
  const alone = name === 'Stop' && Array.isArray(event.background_tasks) &&
    !event.background_tasks.some(task => !['shell', 'monitor', 'MCP task'].includes(task?.type));
  const ended = ['SessionEnd', 'session_end'].includes(name) || alone ? [session]
    : ['PostToolUse', 'PostToolUseFailure', 'ElicitationResult', 'permission.replied', 'question.replied', 'question.rejected'].includes(name) ? [mine + call(event), mine + twin(), ...turns().map(kind => mine + kind)] : [mine];
  for (const row of readdirSync(waits)) {
    if (!row.startsWith(session)) continue;
    const file = join(waits, row);
    // Left by a receiver that was killed while writing.
    if (['SessionEnd', 'session_end'].includes(name) && row.includes('.new-') && time(file) <= at) remove(file);
    if (!row.endsWith('.json')) continue;
    try {
      const wait = JSON.parse(readFileSync(file));
      if (newer(wait) || another(wait)) continue;
      if (ended.some(start => row.startsWith(start))) remove(file);
      // An interruption stops some helpers and not others, and does not say which.
      else if (name === 'Interrupt') put(file, { ...wait, unsure: true });
    } catch { /* already gone */ }
  }
  // While a helper still works, the agent will go on by itself.
  const helped = Array.isArray(event.background_tasks) && !alone;
  if (name === 'Stop' && ['claude', 'codex'].includes(client) && !helped) {
    const asked = chatQuestion(event.last_assistant_message), root = projectRoot(event.cwd), noted = file => { try { return JSON.parse(readFileSync(file)); } catch { return {}; } };
    let [file, other] = turns().map(kind => join(waits, mine + kind + '.json'));
    if (another(noted(file))) file = other;
    const before = noted(file), settings = record();
    if (settings && !newer(before) && !another(before)) put(file, { client, folder, kind: turn, asks: asked !== undefined, session: String(event.session_id),
      project: basename(root).trim() || 'Computer', place: short(root), at: new Date(at).toISOString(), ...asker,
      // The hook of an ended turn never says "text": the choice made at connect decides.
      ...settings.texts === true && asked !== undefined && { text: asked } });
  }
}
// hook.sh then notes that this tool cannot be read.
if (!understood()) process.exitCode = 3;
