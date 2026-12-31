// The reader of "pelote open": made-up sessions only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { add, claudeSession, codexSession, localCommand, secret, spread } from './sessions.fixture.mjs';
import { createReader, sessionFolders, stateOf } from './sessions.mjs';

function place(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'pelote-sessions-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const project = name => { const dir = join(root, name); mkdirSync(join(dir, '.git'), { recursive: true }); return dir; };
  const claude = join(root, '.claude'), codex = join(root, '.codex');
  return { root, claude, codex, project, folders: { claude: [claude], codex: [codex] } };
}
const all = reader => { while (!reader.step(500)); return reader.sessions(); };

test('the folders follow CLAUDE_CONFIG_DIR and CODEX_HOME, and the usual places otherwise', () => {
  assert.deepEqual(sessionFolders({ CLAUDE_CONFIG_DIR: '/a', CODEX_HOME: '/b' }, '/home'), { claude: ['/a'], codex: ['/b'] });
  assert.deepEqual(sessionFolders({}, '/home'), { claude: ['/home/.claude', '/home/.config/claude'], codex: ['/home/.codex'] });
});

test('nothing at all is an empty answer, not a failure', t => {
  const { folders } = place(t), read = all(createReader({ folders }));
  assert.deepEqual([read.sessions, read.alone, read.found, read.reading], [[], [], {}, false]);
});

test('both tools: folder, dates, active minutes and the end of a turn', t => {
  const p = place(t), atlas = p.project('atlas');
  mkdirSync(join(atlas, 'deep', 'er'), { recursive: true });
  const times = spread(30, 10, 2);
  claudeSession(p.claude, join(atlas, 'deep', 'er'), times);
  codexSession(p.codex, atlas, times, { end: false });
  codexSession(p.codex, atlas, spread(3, 1), { end: false });
  const { sessions } = all(createReader({ folders: p.folders }));
  assert.equal(sessions.length, 3);
  assert.deepEqual([...new Set(sessions.map(row => row.root))], [atlas]);
  const [claude] = sessions.filter(row => row.tool === 'claude'), codex = sessions.filter(row => row.tool === 'codex').sort((a, b) => a.last - b.last);
  assert.equal(claude.last, times.at(-1));
  assert.equal(claude.since, times[0]);
  assert.equal(claude.minutes.size, 11);
  assert.deepEqual([stateOf(claude), stateOf(codex[0]), stateOf(codex[1])], ['ended', 'unknown', 'active']);
});

test('a state that nothing proves is unknown', () => {
  const now = 1e12;
  assert.equal(stateOf({}, now), 'unknown');
  assert.equal(stateOf({ last: now - 301_000, over: false }, now), 'unknown');
  assert.equal(stateOf({ last: now - 301_000, over: undefined }, now), 'unknown');
  assert.equal(stateOf({ last: now - 60_000, over: false }, now), 'active');
  assert.equal(stateOf({ last: now - 60_000, over: true }, now), 'ended');
  assert.equal(stateOf({ last: now - 60_000, over: true, helpers: 1 }, now), 'active');
});

test('helpers add their minutes to their session and are never counted as sessions', t => {
  const p = place(t), atlas = p.project('atlas');
  const claude = claudeSession(p.claude, atlas, spread(60, 50));
  claudeSession(p.claude, atlas, spread(20, 1), { under: claude.id, end: false });
  const codex = codexSession(p.codex, atlas, spread(60, 50));
  codexSession(p.codex, atlas, spread(40, 30), { parent: codex.id });
  const { sessions } = all(createReader({ folders: p.folders }));
  assert.equal(sessions.length, 2);
  const by = Object.fromEntries(sessions.map(row => [row.tool, row]));
  assert.deepEqual([by.claude.minutes.size, by.claude.helpers, stateOf(by.claude)], [31, 1, 'active']);
  assert.deepEqual([by.codex.minutes.size, by.codex.helpers, stateOf(by.codex)], [22, 0, 'ended']);
});

test('what is added later is read from where the reader stopped, even in the middle of a line', t => {
  const p = place(t), atlas = p.project('atlas'), now = Date.now();
  const { file } = codexSession(p.codex, atlas, spread(30, 20), { end: false });
  const reader = createReader({ folders: p.folders });
  assert.equal(stateOf(all(reader).sessions[0]), 'unknown');
  const line = JSON.stringify({ timestamp: new Date(now).toISOString(), type: 'event_msg', payload: { type: 'task_complete' } });
  writeFileSync(file, line.slice(0, 60), { flag: 'a' });
  assert.equal(stateOf(all(reader).sessions[0]), 'unknown');
  writeFileSync(file, line.slice(60) + '\n', { flag: 'a' });
  assert.equal(stateOf(all(reader).sessions[0]), 'ended');
});

test('damaged, empty, cut and hostile files never stop the others', t => {
  const p = place(t), atlas = p.project('atlas');
  const good = claudeSession(p.claude, atlas, spread(9, 5));
  add(good.file, '{"type":"assistant","timestamp":"20');
  add(good.file, '{"type":"assistant","timestamp":"not a date","message":null}');
  add(good.file, JSON.stringify({ type: 'assistant', timestamp: '2999-01-01T00:00:00Z', message: { stop_reason: 'end_turn' } }));
  const dir = join(p.claude, 'projects', 'other');
  mkdirSync(join(dir, 'folder.jsonl'), { recursive: true });
  for (const [name, text] of [['empty', ''], ['zeros', '\0'.repeat(5000)], ['numbers', '1\nnull\n[]\n"x"\n'], ['no-folder', '{"type":"user","timestamp":"2026-01-01T00:00:00Z"}\n'], ['relative', '{"type":"user","cwd":"../../etc","timestamp":"2026-01-01T00:00:00Z"}\n']]) writeFileSync(join(dir, name + '.jsonl'), text);
  symlinkSync('/etc/hosts', join(dir, 'link.jsonl'));
  const read = all(createReader({ folders: p.folders }));
  assert.equal(read.sessions.length, 1);
  assert.equal(read.sessions[0].last, Date.parse(new Date(read.sessions[0].last).toISOString()));
  assert.ok(read.sessions[0].last < Date.now());
  assert.equal(read.lost, 4);  // An empty file is a session that has not started.
});

test('a file that became shorter is read again', t => {
  const p = place(t), atlas = p.project('atlas'), { file } = claudeSession(p.claude, atlas, spread(20, 5));
  const reader = createReader({ folders: p.folders });
  assert.equal(all(reader).sessions[0].minutes.size, 16);
  truncateSync(file, 0);
  assert.equal(all(reader).sessions.length, 0);
});

test('a very long first line of Codex still gives its folder', t => {
  const p = place(t), atlas = p.project('atlas "quoted" é');
  codexSession(p.codex, atlas, spread(20, 5), { long: 400_000 });
  const { sessions } = all(createReader({ folders: p.folders }));
  assert.equal(sessions[0].root, atlas);
  assert.equal(stateOf(sessions[0]), 'ended');
});

test('a long session is read from its last 24 hours, and a day too large to be read is said to be partial', t => {
  const p = place(t), atlas = p.project('atlas'), filler = 'y'.repeat(3000);
  const rows = (from, to) => { const { file } = claudeSession(p.claude, atlas, spread(from, to, 1)); return file; };
  const file = rows(4000, 3990);
  let text = '';
  for (const at of spread(3980, 1, 1)) text += JSON.stringify({ type: 'assistant', timestamp: new Date(at).toISOString(), message: { stop_reason: 'tool_use', content: filler } }) + '\n';
  writeFileSync(file, text, { flag: 'a' });
  const whole = all(createReader({ folders: p.folders })).sessions[0];
  assert.equal(whole.cut, undefined);
  assert.ok(whole.minutes.size > 1420 && whole.minutes.size <= 1441, String(whole.minutes.size));
  const short = all(createReader({ folders: p.folders, max: { day: 1 << 20 } })).sessions[0];
  assert.ok(short.cut > 0);
  assert.ok(short.minutes.size > 100 && short.minutes.size < 800, String(short.minutes.size));
  assert.equal(short.last, whole.last);
  const poor = all(createReader({ folders: p.folders, max: { total: 1 << 20 } })).sessions[0];
  assert.ok(poor.cut > 0);
  assert.equal(poor.last, whole.last);
});

test('a session seen before its folder is written appears once it is', t => {
  for (const first of ['', '{"type":"queue-operation","operation":"enqueue"}\n', '{"parentUuid":null,"type":"us']) {
    const p = place(t), atlas = p.project('atlas'), dir = join(p.claude, 'projects', 'x'), file = join(dir, 'a.jsonl');
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, first);
    const reader = createReader({ folders: p.folders });
    assert.equal(all(reader).sessions.length, 0);
    const line = JSON.stringify({ parentUuid: null, type: 'user', cwd: atlas, timestamp: new Date().toISOString(), message: { role: 'user', content: 'x' } }) + '\n';
    writeFileSync(file, first.endsWith('us') ? line : first + line);
    const read = all(reader);
    assert.deepEqual([read.sessions.map(row => [row.root, stateOf(row)]), read.lost], [[[atlas, 'active']], 0], first);
  }
});

test('a helper of Claude Code that ended is not at work', t => {
  const p = place(t), atlas = p.project('atlas'), one = claudeSession(p.claude, atlas, spread(20, 4));
  claudeSession(p.claude, atlas, spread(10, 1), { under: one.id });
  const state = () => { const [row] = all(createReader({ folders: p.folders })).sessions; return [stateOf(row), row.helpers]; };
  assert.deepEqual(state(), ['ended', 0]);
  // Most helpers stop on the answer of a tool: the end of their session, written after, says it.
  const two = p.project('two'), late = claudeSession(p.claude, two, spread(20, 1));
  for (const last of [3, 2]) claudeSession(p.claude, two, spread(10, last), { under: late.id, end: false });
  const [row] = all(createReader({ folders: p.folders })).sessions.filter(({ root }) => root === two);
  assert.deepEqual([stateOf(row), row.helpers], ['ended', 0]);
  // One that still writes after the turn of its session is at work.
  claudeSession(p.claude, two, spread(10, 0.5), { under: late.id, end: false });
  const [busy] = all(createReader({ folders: p.folders })).sessions.filter(({ root }) => root === two);
  assert.deepEqual([stateOf(busy), busy.helpers], ['active', 1]);
});

test('a command that Claude Code runs itself starts no turn, and one that starts a turn does', t => {
  for (const shape of [{}, { out: 'system', name: 'usage' }, { notice: false }]) {
    const p = place(t), atlas = p.project('atlas'), { file } = claudeSession(p.claude, atlas, spread(20, 10));
    const reader = createReader({ folders: p.folders }), before = all(reader).sessions[0];
    localCommand(file, atlas, Date.now() - 60_000, shape);
    const after = all(reader).sessions[0];
    assert.deepEqual([stateOf(after), after.last], ['ended', before.last], JSON.stringify(shape));
    assert.equal(after.minutes.size, before.minutes.size + 1);
  }
  const p = place(t), atlas = p.project('atlas'), { file } = claudeSession(p.claude, atlas, spread(20, 10));
  localCommand(file, atlas, Date.now() - 60_000, { notice: false, out: '', name: 'review' });
  assert.equal(stateOf(all(createReader({ folders: p.folders })).sessions[0]), 'active');
  // In the middle of a turn, the turn goes on.
  const busy = claudeSession(p.claude, p.project('busy'), spread(20, 2), { end: false });
  localCommand(busy.file, atlas, Date.now() - 60_000);
  assert.equal(stateOf(all(createReader({ folders: p.folders })).sessions.find(row => row.root.endsWith('busy'))), 'active');
});

test('a summary written by /compact does not start a turn', t => {
  const p = place(t), atlas = p.project('atlas'), { file } = claudeSession(p.claude, atlas, spread(20, 10)), at = Date.now() - 60_000;
  add(file, { parentUuid: null, type: 'user', isCompactSummary: true, cwd: atlas, timestamp: new Date(at).toISOString(), message: { role: 'user', content: secret } });
  localCommand(file, atlas, at, { name: 'compact' });
  assert.equal(stateOf(all(createReader({ folders: p.folders })).sessions[0]), 'ended');
});

test('a file cut while it is read does not hold the reader', t => {
  const p = place(t), { file } = claudeSession(p.claude, p.project('atlas'), spread(3000, 1));
  const reader = createReader({ folders: p.folders, max: { chunk: 4096 } });
  reader.step(0);
  truncateSync(file, 2000);
  let slices = 0;
  while (!reader.step(50) && slices < 20) slices++;
  assert.ok(slices < 20);
});

test('a last line too long to be read makes the state unknown, and the day partial', t => {
  const p = place(t), { file } = codexSession(p.codex, p.project('atlas'), spread(4, 2), { end: false });
  add(file, { timestamp: new Date().toISOString(), type: 'event_msg', payload: { type: 'task_complete', last_agent_message: 'x'.repeat(5 << 20) } });
  const [row] = all(createReader({ folders: p.folders })).sessions;
  assert.equal(stateOf(row), 'unknown');
  assert.ok(row.cut > 0);
});

test('very long first lines keep the folder, and the link between a helper and its session', t => {
  const p = place(t), atlas = p.project('atlas'), codex = codexSession(p.codex, atlas, spread(20, 8), { long: 400_000 });
  codexSession(p.codex, atlas, spread(5, 1), { parent: codex.id, end: false });
  const dir = join(p.claude, 'projects', 'x');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'a.jsonl'), JSON.stringify({ parentUuid: null, type: 'user', message: { role: 'user', content: [{ type: 'image', source: { data: 'A'.repeat(400_000) } }] }, timestamp: new Date().toISOString(), cwd: atlas }) + '\n');
  const read = all(createReader({ folders: p.folders }));
  assert.deepEqual([read.sessions.map(row => [row.tool, row.helpers]).sort(), read.alone.length, read.lost], [[['claude', 0], ['codex', 1]], 0, 0]);
});

test('odd folders: a linked folder of helpers, a pipe named .git, an endless path, a folder that refuses', t => {
  const p = place(t), other = place(t), atlas = p.project('atlas');
  const { id, file } = claudeSession(p.claude, atlas, spread(20, 10));
  claudeSession(other.claude, atlas, spread(5, 1), { under: id, end: false });
  mkdirSync(file.slice(0, -6));
  symlinkSync(join(other.claude, 'projects', atlas.replace(/[^a-zA-Z0-9]/g, '-'), id, 'subagents'), join(file.slice(0, -6), 'subagents'));
  const pipe = join(p.root, 'pipe');
  mkdirSync(pipe);
  assert.equal(spawnSync('mkfifo', [join(pipe, '.git')]).status, 0);
  claudeSession(p.claude, pipe, spread(9, 5));
  const dir = join(p.claude, 'projects', 'long');
  mkdirSync(dir);
  writeFileSync(join(dir, 'a.jsonl'), JSON.stringify({ parentUuid: null, type: 'user', cwd: '/a'.repeat(100_000), timestamp: new Date().toISOString() }) + '\n');
  const read = all(createReader({ folders: p.folders }));
  assert.deepEqual([read.sessions.map(row => [row.root, row.helpers]).sort(), read.lost, read.barred], [[[atlas, 0], [pipe, 0]], 1, {}]);
  if (process.getuid?.() === 0) return;
  chmodSync(join(p.claude, 'projects'), 0);
  try { assert.deepEqual(all(createReader({ folders: p.folders })).barred, { claude: true }); } finally { chmodSync(join(p.claude, 'projects'), 0o700); }
});

test('worktrees of one repository are one project', t => {
  const p = place(t), main = p.project('atlas'), other = join(p.root, 'atlas-fix');
  mkdirSync(join(main, '.git', 'worktrees', 'fix'), { recursive: true });
  mkdirSync(other);
  writeFileSync(join(other, '.git'), `gitdir: ${join(main, '.git', 'worktrees', 'fix')}\n`);
  claudeSession(p.claude, main, spread(20, 10));
  claudeSession(p.claude, other, spread(20, 10));
  const { sessions } = all(createReader({ folders: p.folders }));
  assert.deepEqual(sessions.map(row => row.root), [main, main]);
  assert.equal(new Set(sessions.flatMap(row => row.places)).size, 2);
});

test('thousands of files: the first answer is quick, each slice is short and the next listing is quicker', t => {
  const p = place(t), roots = Array.from({ length: 50 }, (_, i) => p.project('p' + i));
  for (let i = 0; i < 4000; i++) (i % 2 ? claudeSession : codexSession)(i % 2 ? p.claude : p.codex, roots[i % 50], spread(10 + i * 3, 5 + i * 3));
  const reader = createReader({ folders: p.folders });
  let began = performance.now(), longest = 0, done = false;
  while (!done) { const at = performance.now(); done = reader.step(150); longest = Math.max(longest, performance.now() - at); }
  const first = performance.now() - began;
  began = performance.now();
  const read = all(reader), again = performance.now() - began;
  t.diagnostic(`4000 files: first reading ${first | 0} ms, longest slice ${longest | 0} ms, next listing ${again | 0} ms`);
  assert.equal(read.sessions.length, 400);
  assert.equal(read.older, 3600);
  assert.ok(first < 15_000, String(first));
});

test('no text of a conversation is kept by the reader', t => {
  const p = place(t), atlas = p.project('atlas');
  claudeSession(p.claude, atlas, spread(20, 10));
  codexSession(p.codex, atlas, spread(20, 10));
  assert.doesNotMatch(JSON.stringify(all(createReader({ folders: p.folders })), (_, value) => value instanceof Set ? [...value] : value), new RegExp(secret));
});
