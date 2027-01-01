// pelote next: to the session that waits, and only when it is surely the right one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { program } from './programs.mjs';
import { world } from './world.fixture.mjs';

const { choose, locate, panesOf, processesOf } = await import('./next.mjs').catch(() => ({}));

const born = 'Fri Jan 1 10:00:00 2027';
const wait = (pid, more) => ({ client: 'claude', name: 'Claude Code', kind: 'question', title: 'Atlas', project: 'Atlas', place: 'p', quiet: false, pid, started: born, at: '2027-01-01T10:05:00Z', key: 'k' + pid, ...more });
// Two panes, each with a shell (100, 200) and its client (101, 201). 999 runs in a terminal of its own.
const processes = () => new Map([
  [100, { parent: 50, started: born, tty: 'pts/1', front: false, name: 'sh' }], [101, { parent: 100, started: born, tty: 'pts/1', front: true, name: '/opt/bin/claude' }],
  [200, { parent: 50, started: born, tty: 'pts/2', front: false, name: 'sh' }], [201, { parent: 200, started: born, tty: 'pts/2', front: true, name: 'claude' }],
  [999, { parent: 1, started: born, tty: 'pts/9', front: true, name: 'claude' }]
]);
const panes = () => [{ id: '%1', tty: '/dev/pts/1', pid: 100, dead: false }, { id: '%2', tty: '/dev/pts/2', pid: 200, dead: false }];
const at = (row, change = () => {}, words) => { const p = processes(), t = panes(); change(p, t); return locate(row, p, t, () => words ?? ['claude']); };

test('a session is found by its process, its terminal and its pane together', () => {
  assert.equal(at(wait(101)).pane, '%1');
  assert.equal(at(wait(201)).pane, '%2');
  // tmux started the client itself: it is the first process of the pane.
  assert.equal(at(wait(100), p => { Object.assign(p.get(100), { front: true, name: 'claude' }); p.delete(101); }).pane, '%1');
});

test('a client that reports through a helper of its own is found by the client in front', () => {
  // Seen with Mistral Vibe: vibe is in front, and its child vibe-app-server never is.
  const vibe = (front, row) => at(wait(102, { client: 'vibe', name: 'Mistral Vibe', ...row }), p => {
    Object.assign(p.get(101), { front, name: 'vibe' });
    p.get(100).front = !front;
    p.set(102, { parent: 101, started: born, tty: 'pts/1', front: false, name: 'vibe-app-server' });
  });
  assert.equal(vibe(true).pane, '%1');
  assert.match(vibe(false).where, /%1, behind another program/, 'suspended: the shell is in front');
  // Written in Python, it may show that name only.
  assert.equal(at(wait(101, { client: 'vibe', process: 'python' }), p => { p.get(101).name = '/usr/bin/python3.12'; }).pane, '%1');
});

test('one doubt is enough to open nothing', () => {
  const no = (why, ...more) => { const found = at(...more); assert.equal(found.pane, undefined, why); assert.match(found.where, /\S/, why); return found.where; };
  no('it stopped', wait(101), p => p.delete(101));
  no('the number belongs to another program since', wait(101), p => { p.get(101).started = 'Fri Jan 1 10:06:00 2027'; });
  no('no start time was noted', wait(101, { started: undefined }));
  no('no process was noted', wait(null));
  no('ps does not work', wait(101), p => p.clear());
  no('the client has no terminal', wait(101), p => { p.get(101).tty = '?'; });
  no('the client has no terminal, as macOS writes it', wait(101), p => { p.get(101).tty = '??'; });
  assert.equal(at(wait(101, { client: 'opencode' }), p => { p.get(101).name = 'opencode'; }, ['opencode', '--prompt', 'serve', 'a', 'web', 'page']).pane, '%1', 'these words are in a prompt');
  assert.match(no('another program is in front of it', wait(101), p => { p.get(101).front = false; }), /%1.*another program/);
  assert.match(no('it runs outside tmux', wait(999)), /pts\/9/);
  no('the pane is dead', wait(101), (p, t) => { t[0].dead = true; });
  no('the terminal is the same, but the client was not started in this pane', wait(101), p => { p.get(101).parent = 1; });
  no('two panes give the same terminal', wait(101), (p, t) => { t[1].tty = '/dev/pts/1'; t[1].pid = 50; });
  no('a parent of itself', wait(101), p => { p.get(101).parent = 101; });
  for (const [client, ...words] of [['codex', '/usr/bin/codex', 'app-server'], ['opencode', 'opencode', 'serve', '--port', '4096']])
    no('one server answers several windows', wait(101, { client, name: client }), undefined, words);
  // ps gives nothing, an empty line, or the bare name between signs for a process whose words it may not read.
  for (const client of ['codex', 'opencode']) for (const words of [[], [''], [`(${client})`], [`[${client}]`]])
    no('it may be such a server: its words cannot be read', wait(101, { client, name: client }), p => { p.get(101).name = client; }, words);
  assert.equal(at(wait(101), undefined, []).pane, '%1', 'Claude Code has no such server: its words are not needed');
});

test('Codex answers through one server for all its windows: they are named, and never opened without being chosen', () => {
  // Seen with Codex 0.180: the process that reports has no terminal, and each window is another process.
  const codex = wait(300, { client: 'codex', name: 'Codex', kind: 'approval' }), p = processes(), words = pid => pid === 300 ? ['codex', 'app-server'] : ['codex'];
  p.set(300, { parent: 1, started: born, tty: '?', front: false, name: 'codex' });
  Object.assign(p.get(201), { name: 'codex' });
  const found = locate(codex, p, panes(), words);
  assert.deepEqual([found.pane, found.maybe], [undefined, ['%2']]);
  assert.match(found.where, /%2/);
  const go = (here, asked) => choose([codex, wait(101)], row => row === codex ? found : { pane: '%1' }, here, asked);
  assert.equal(go().pane, undefined);
  assert.equal(go('%7', '%2').pane, '%2', 'the person chose it');
  assert.equal(go('%2').pane, '%1', 'already in front of it');
  p.get(201).front = false;
  assert.equal(locate(codex, p, panes(), words).maybe, undefined);
});

const pick = (rows, here, asked) => choose(rows, row => ({ 101: { pane: '%1' }, 201: { pane: '%2' } })[row.pid] ?? { where: 'somewhere' }, here, asked);
test('the oldest first, then the one after the pane in front of you', () => {
  const rows = [wait(101), wait(201), wait(101, { key: 'second question' })];
  assert.equal(pick(rows).pane, '%1');
  assert.equal(pick(rows, '%7').pane, '%1');
  assert.equal(pick(rows, '%1').pane, '%2');
  assert.equal(pick(rows, '%2').pane, '%1');
  assert.deepEqual(pick([wait(101)], '%1'), { already: true });
});

test('a session that cannot be found is never passed over in silence', () => {
  const rows = [wait(999), wait(201)], { pane, sessions } = pick(rows);
  assert.equal(pane, undefined);
  assert.deepEqual(sessions.map(s => s.pane ?? s.where), ['somewhere', '%2']);
  // The person chooses.
  assert.equal(pick(rows, '%7', '%2').pane, '%2');
  assert.equal(pick(rows, '%7', '%5').pane, undefined, 'nobody waits there');
  assert.equal(pick([wait(201), wait(999)], '%2').pane, undefined, 'the next one is unsure');
});

test('with two windows of Codex, no wait is skipped and none hides another', () => {
  const maybe = ['%4', '%5'], codex = more => wait(300, { client: 'codex', name: 'Codex', ...more });
  const go = (rows, here) => choose(rows, row => row.pid === 300 ? { where: 'maybe tmux pane %4 or %5', maybe } : { pane: '%1' }, here);
  // The one that asks may be the other window.
  assert.equal(go([codex()], '%4').already, undefined);
  assert.equal(go([codex()], '%4').sessions.length, 1);
  assert.equal(go([codex(), wait(101)], '%4').pane, undefined, 'not over to the next one in silence');
  // Even one window only: the one that asks may be outside tmux.
  const one = choose([codex()], () => ({ where: 'maybe tmux pane %4', maybe: ['%4'] }), '%4');
  assert.deepEqual([one.already, one.sessions.length], [undefined, 1]);
  // One server, two projects: two lines. Two questions in one pane: one line.
  assert.equal(go([codex({ place: 'a' }), codex({ place: 'b', key: 'other' })], '%7').sessions.length, 2);
  assert.equal(go([codex(), wait(101), wait(101, { key: 'second question' })], '%7').sessions.length, 2);
});

test('what waits for nobody, or in no session, is left out', () => {
  for (const more of [{ quiet: true }, { kind: 'turn', asks: false }, { kind: 'list', client: 'list' }, { kind: 'report', client: 'report' }, { kind: 'ask', client: 'ask', pid: undefined }, { reviewed: true, kind: 'approval' }])
    assert.deepEqual(pick([wait(101, more)]), { sessions: [] });
  assert.equal(pick([wait(101, { kind: 'turn', asks: true })]).pane, '%1');
});

test('a choice of pelote ask, even older, never holds back the session that waits: only the page can answer it', () => {
  const ask = { client: 'ask', name: 'Choice', kind: 'ask', title: 'Atlas', project: 'Atlas', place: 'p', quiet: false, text: 'Which cover?', at: '2027-01-01T09:00:00Z', key: 'a' };
  assert.deepEqual(pick([ask, wait(101)]), { pane: '%1' });
  assert.deepEqual(pick([ask, wait(101), wait(201)], '%1'), { pane: '%2' });
  assert.deepEqual(pick([ask, wait(101)], '%1'), { already: true });
});

test('the answers of ps and tmux are read strictly', () => {
  const out = processesOf('  101   100 Fri Jan  1 10:00:00 2027 pts/1    Sl+ /My Tools/Claude\n  7     1 Fri Jan  1 10:00:00 2027 ??       Ss launchd\nnoise\n');
  assert.deepEqual([...out], [[101, { parent: 100, started: born, tty: 'pts/1', front: true, name: '/my tools/claude' }], [7, { parent: 1, started: born, tty: '??', front: false, name: 'launchd' }]]);
  assert.deepEqual(panesOf('%1 /dev/pts/1 100 0\n%2 /dev/pts/2 200 1\n%x /dev/pts/3 300 0\n; kill-server\n'), [{ id: '%1', tty: '/dev/pts/1', pid: 100, dead: false }, { id: '%2', tty: '/dev/pts/2', pid: 200, dead: true }]);
});

test('without any wait, next says the same as waiting, and a wrong word is named', t => {
  const w = world(t, { codex: null });
  assert.match(w.run('next').stdout, /^Pelote is not connected yet/);
  w.run('connect', '--yes');
  const { status, stdout } = w.run('next');
  assert.deepEqual([status, stdout], [1, w.run('waiting').stdout]);
  assert.equal(w.run('next', 'Atlas').stderr.split('\n')[0], 'After next, give a tmux pane such as %5, or nothing.');
  assert.match(w.run('--help').stdout, /\n {2}next /);
});

test('a choice alone is shown like in waiting, with the place to answer it', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  w.run('ask', 'Which cover?', '--text', 'Blue', '--text', 'Green');
  const { status, stdout } = w.run('next');
  assert.deepEqual([status, stdout], [1, w.run('waiting').stdout]);
  assert.match(stdout, /Choose on the page of "pelote open": Which cover\?/);
  // And never in the list of the places to go to.
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion', tool_use_id: 'a', tool_input: { questions: [{ question: 'Blue?' }] } });
  const both = w.run('next').stdout;
  assert.match(both, /^Nothing was opened/);
  assert.match(both, /Claude Code/);
  assert.doesNotMatch(both, /undefined|Choose on/);
});

test('a question at the end of a turn, written with other spaces, is a place to go to until the person replies', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  const command = event => JSON.parse(readFileSync(w.file('claude'), 'utf8')).hooks[event][0].hooks[0].command;
  const send = (event, more) => { spawnSync('/bin/sh', ['-c', command(event)], { env: w.env, input: JSON.stringify({ session_id: 's1', cwd: w.project, hook_event_name: event, ...more }, null, 3).replaceAll('": ', '"  :\t') }); w.settle(); };
  send('Stop', { stop_hook_active: false, last_assistant_message: 'Done. Shall I also write the tests?' });
  const { stdout } = w.run('next');
  assert.match(stdout, /^Nothing was opened/);
  assert.match(stdout, /Atlas {2}Reply to a question in the chat of Claude Code/);
  send('UserPromptSubmit', { prompt: 'Yes' });
  assert.equal(w.run('next').stdout, w.run('waiting').stdout);
  assert.doesNotMatch(w.run('next').stdout, /Reply/);
});

// A fake tmux writes down what it was asked: nothing but these words may ever reach the real one.
test('outside tmux nothing moves, and the place to look is said', t => {
  const w = world(t, { codex: null }), log = join(w.root, 'asked');
  writeFileSync(join(w.root, 'bin/tmux'), `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log.replaceAll("'", "'\\''")}'\n`);
  chmodSync(join(w.root, 'bin/tmux'), 0o755);
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion', tool_use_id: 'a', tool_input: { questions: [{ question: 'Blue?' }] } });
  const { status, stdout } = w.run('next');
  assert.equal(status, 1);
  assert.match(stdout, /^Nothing was opened/);
  assert.match(stdout, /Atlas/);
  assert.deepEqual([...new Set(readFileSync(log, 'utf8').trim().split('\n').map(line => line.split(' ')[0]))], ['list-panes']);
});

// The real one, when this computer has it: its own server, its own folder, and a client inside that reports like Claude Code does.
const tmux = program('tmux');
test('in a real tmux, next goes to the pane that waits and types nothing', { skip: !tmux && 'tmux is not installed' }, async t => {
  // First, because the folder with the two sockets goes away after the test: without them, tmux cannot be asked to stop.
  let stop = () => {};
  t.after(() => stop());
  const w = world(t, { codex: null }), socket = join(w.root, 's');
  // Homebrew puts tmux outside the few folders of the made-up world.
  const env = { ...w.env, PATH: w.env.PATH + delimiter + dirname(tmux), TERM: 'xterm-256color', LC_ALL: 'C.UTF-8', SHELL: '/bin/sh', TMUX_TMPDIR: w.root };
  const on = name => (...args) => spawnSync(tmux, ['-f', '/dev/null', '-S', name, ...args], { env, encoding: 'utf8', cwd: w.root });
  const inner = on(socket), outer = on(join(w.root, 'o')), say = (...args) => inner(...args).stdout.trim();
  stop = () => { inner('kill-server'); outer('kill-server'); };
  w.run('connect', '--yes');
  const { command } = JSON.parse(readFileSync(w.file('claude'), 'utf8')).hooks.PermissionRequest[0].hooks[0];
  // Names that tmux, a shell or a terminal would obey if they ever reached them.
  const trap = join(w.root, 'trapped'), names = ['first', `#(touch ${trap.split('/').at(-1)})`, `$(touch trapped); kill-server`];
  // A shell under the name of the client: for a script, macOS gives the name of its shell, and Linux the name of the script.
  const client = join(w.root, 'inside/claude'), script = join(w.root, 'client'), typed = join(w.root, 'typed');
  mkdirSync(join(w.root, 'inside')); symlinkSync('/bin/sh', client);
  writeFileSync(join(w.root, 'hook'), command);
  writeFileSync(script, `/bin/sh "$1/../hook" < "$2"\n[ -z "$3" ] || sleep 60\nwhile IFS= read -r line; do printf '%s\\n' "$line" >> "$1/../typed"; done\n`);
  const start = (name, i) => {
    const folder = join(w.root, name), input = join(w.root, `input${i}`);
    mkdirSync(join(folder, '.git'), { recursive: true });
    writeFileSync(input, JSON.stringify({ session_id: 's' + i, cwd: folder, hook_event_name: 'PermissionRequest', tool_name: 'AskUserQuestion', tool_use_id: 'q' + i, tool_input: { questions: [{ question: 'Blue?' }] } }));
    return [client, script, join(w.root, 'bin'), input];
  };
  const until = async (what, ok) => { for (let i = 0; i < 60; i++) { if (ok()) return; await new Promise(done => setTimeout(done, 50)); } assert.fail(`${what}\n${w.run('waiting').stdout}\n${say('list-panes', '-a')}`); };
  // A choice on the page, older than every pane that waits: it counts, and is never a place to go to.
  assert.equal(w.run('ask', 'Which cover?', '--text', 'Blue', '--text', 'Green').status, 0);
  const count = n => () => w.run('waiting', '--short').stdout.startsWith(`${n + 1} answers`);
  inner('new-session', '-d', '-s', 'work', '-x', '100', '-y', '30', '/bin/sh');
  const shell = say('display-message', '-p', '-t', 'work', '#{pane_id}'), pane = [];
  // One in another window, one in a split of a second session.
  pane.push(say('new-window', '-d', '-t', 'work', '-P', '-F', '#{pane_id}', ...start(names[0], 0)));
  await until('the first wait', count(1));
  inner('new-session', '-d', '-s', 'other', '/bin/sh');
  pane.push(say('split-window', '-d', '-t', 'other', '-P', '-F', '#{pane_id}', ...start(names[1], 1)));
  await until('the second wait', count(2));
  outer('new-session', '-d', '-x', '100', '-y', '30', `env -u TMUX '${tmux}' -f /dev/null -S '${socket.replaceAll("'", "'\\''")}' attach -t work`);
  await until('a person in front of it', () => say('list-clients') !== '');
  const seen = () => say('list-clients', '-F', '#{pane_id}');
  // Pelote is started inside a pane, like a person or a key of tmux does.
  const single = text => `'${text.replaceAll("'", "'\\''")}'`, out = join(w.root, 'out');
  const next = (...args) => {
    inner('run-shell', '-t', shell, `${[process.execPath, join(import.meta.dirname, 'pelote.mjs'), 'next', ...args].map(single).join(' ')} > ${single(out)} 2>&1; true`);
    return readFileSync(out, 'utf8');
  };
  assert.equal(seen(), shell);
  next(); assert.equal(seen(), pane[0]);
  next(); assert.equal(seen(), pane[1]);
  next(); assert.equal(seen(), pane[0]);
  next(pane[1]); assert.equal(seen(), pane[1]);
  assert.match(next(shell), /^Nothing was opened/);
  assert.equal(seen(), pane[1]);
  // The first one is closed while it waits: its line goes, and the pane too.
  inner('kill-pane', '-t', pane[0]);
  next(); assert.equal(seen(), pane[1], 'nowhere else to go');
  // A third one, whose client is no longer in front of its pane.
  pane.push(say('new-window', '-d', '-t', 'work', '-P', '-F', '#{pane_id}', '/bin/sh', '-c', 'set -m; "$0" "$@" & exec sleep 60', ...start(names[2], 2), 'away'));
  await until('the third wait', count(2));
  const said = next();
  assert.match(said, /^Nothing was opened/);
  assert.ok(said.includes(pane[1]) && said.includes('another program'), said);
  // Copied in a terminal that does not know this folder, the line still reads the same waits.
  assert.ok(said.split('\n').some(line => line.trim().startsWith(`PELOTE_HOME=${single(realpathSync(w.state))} `) && line.endsWith(` next ${pane[1]}`)), said);
  assert.equal(seen(), pane[1]);
  assert.equal(existsSync(trap) || names.some(name => existsSync(join(w.root, name, 'trapped'))), false, 'a name was obeyed');
  assert.equal(existsSync(typed), false, 'something was typed');
});
