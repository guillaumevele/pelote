// The notifications of "pelote open". No test shows a real one: what sends them is always made up here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { newCalls, readWaits } from './live.mjs';
import { world } from './world.fixture.mjs';

const rest = ms => new Promise(done => setTimeout(done, ms));
const ask = (question, extra) => ({ tool_name: 'AskUserQuestion', tool_input: { questions: [{ question }] }, ...extra });

// The real "open", in a process of its own, with a notifier that only prints.
async function opened(t, w, { stdio = ['ignore', 'pipe', 'inherit'] } = {}) {
  const code = `import(${JSON.stringify(new URL('open.mjs', import.meta.url).href)}).then(({ open }) => open({ browser: false, port: 0, command: 'x', notify: (note, shown) => { console.log('NOTE ' + JSON.stringify(note)); shown(true); } }))`;
  const child = spawn(process.execPath, ['-e', code], { env: w.env, stdio });
  t.after(() => child.kill('SIGKILL'));
  let out = '';
  child.stdout.on('data', data => { out += data; });
  for (let i = 0; i < 200 && !/Ctrl C/.test(out); i++) await rest(50);
  return { child, get out() { return out; }, get notes() { return [...out.matchAll(/^NOTE (.*)$/gm)].map(([, note]) => JSON.parse(note)); } };
}

test('with no page open, a new wait that lasts sends one notification, without its text', async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes', '--show-questions').status, 0);
  w.fire('claude', 'PermissionRequest', ask('There before?', { session_id: 'old' }));
  const app = await opened(t, w);
  await rest(2500);
  w.fire('claude', 'PermissionRequest', ask('Private blue or green?'));
  w.fire('codex', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' } });  // It never says when this was given, so it waits longer.
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'sleep 3600' }, session_id: 's2' });  // No notification of Claude Code: given, and running.
  for (let i = 0; i < 200 && !app.notes.length; i++) await rest(100);
  await rest(4500);
  assert.deepEqual(app.notes, [{ project: 'Atlas', body: 'A question is waiting in Claude Code.' }]);
  assert.doesNotMatch(app.out, /Private|There before/);
});

test('notes that cannot be read for a moment make nothing new, and a start in the dark stays silent', async t => {
  const { watchWaits } = await import('./open.mjs');
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 1_000_000 });
  const row = key => ({ key, client: 'claude', kind: 'question', title: key });
  let now = { waits: [], hooks: { unreadable: true } }, sent = [];
  const stop = watchWaits({ send: note => sent.push(note.project), read: () => now });
  const pass = seconds => { for (let i = 0; i < seconds; i += 2) t.mock.timers.tick(2000); };
  now = { waits: [row('first')], hooks: {} };
  pass(20);
  assert.deepEqual(sent, []);
  now = { waits: [row('first'), row('second')], hooks: {} };
  pass(10);
  assert.deepEqual(sent, ['second']);
  const before = now;
  now = { waits: [], hooks: { unreadable: true } };
  pass(10);
  now = before;
  pass(20);
  assert.deepEqual(sent, ['second']);
  // One damaged note is a doubt: what was seen before is not new when it can be read again.
  now = { waits: [row('first')], hooks: { doubt: true } };
  pass(4);
  now = before;
  pass(20);
  assert.deepEqual(sent, ['second']);
  // Six seconds are enough, whenever the wait came.
  now = { waits: [...before.waits, row('short')], hooks: {} };
  t.mock.timers.tick(1000);
  for (let i = 0; i < 5; i++) t.mock.timers.tick(1000);
  assert.deepEqual(sent, ['second', 'short']);
  sent.pop();
  stop();
  now = { waits: [row('third')], hooks: {} };
  pass(20);
  assert.equal(sent.length, 1);
});

test('a note of "connect" that is damaged for a moment never makes its waits new again', async t => {
  const w = world(t), before = process.env.PELOTE_HOME;
  assert.equal(w.run('connect', '--yes').status, 0);
  process.env.PELOTE_HOME = w.state;
  t.after(() => { if (before === undefined) delete process.env.PELOTE_HOME; else process.env.PELOTE_HOME = before; });
  const { readHooks, watchWaits } = await import('./open.mjs');
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
  const sent = [], pass = seconds => { for (let i = 0; i < seconds; i++) t.mock.timers.tick(1000); };
  t.after(watchWaits({ send: note => sent.push(note.project) }));
  w.fire('claude', 'PermissionRequest', ask('Blue or green?'));
  assert.equal(readHooks().waits.length, 1);
  pass(8);
  assert.equal(sent.length, 1);
  const file = join(w.state, readdirSync(w.state).find(name => name.startsWith('settings-claude-'))), kept = readFileSync(file);
  writeFileSync(file, '{');
  pass(3);
  writeFileSync(file, kept);
  pass(12);
  assert.equal(sent.length, 1);
});

test('when Vibe asks for something else in the same session, that is a new wait', t => {
  const w = world(t, { vibe: 'vibe 3.2.9' });
  assert.equal(w.run('connect', '--yes', '--vibe').status, 0);
  const toml = readFileSync(w.file('vibe'), 'utf8');
  const open = JSON.parse(toml.split('\n').find(line => /^command = .* vibe open /.test(line)).slice('command = '.length));
  const approve = command => {
    const input = JSON.stringify({ session_id: 's1', cwd: w.project, hook_event_name: 'permission_request', tool_name: 'bash', tool_input: { command } });
    assert.equal(spawnSync('/bin/sh', ['-c', open], { env: w.env, input }).status, 0);
    w.settle();
    return readWaits(w.state);
  };
  const first = approve('ls'), second = approve('pwd');
  assert.deepEqual([first.length, second.length], [1, 1]);
  let { seen } = newCalls([], undefined, 0);
  ({ seen } = newCalls(first, seen, 1000));
  const rung = newCalls(first, seen, 32_000);
  assert.equal(rung.calls, 1);
  assert.equal(newCalls(second, newCalls(second, rung.seen, 33_000).seen, 64_000).calls, 1);
});

test('what came together makes one notification, and what is not sure is said', async () => {
  const { wording } = await import('./notify.mjs');
  const row = (title, client, kind) => ({ title, client, kind, text: 'Private', ...client === 'claude' && kind === 'approval' && { confirmed: true } });
  assert.deepEqual(wording([row('site', 'claude', 'question'), row('shop', 'codex', 'question'), row('shop', 'codex', 'turn')]),
    { project: 'site and shop', body: '3 requests came from Claude Code and Codex. Some may need nothing from you.' });
  assert.equal(wording([row('site', 'claude', 'question'), row('shop', 'claude', 'approval')]).body, '2 requests are waiting in Claude Code.');
  assert.match(wording([row('site', 'claude', 'question'), row('shop', 'vibe', 'approval')]).body, /^2 requests came from Claude Code and Mistral Vibe\. Some may/);
  assert.equal(wording(['a', 'b', 'c', 'd', 'e'].map(name => row(name, 'claude', 'plan'))).project, 'a, b and 3 more');
  // Claude Code confirmed it. Vibe and Codex never say that it was given: what is said stays true either way.
  assert.match(wording([row('site', 'claude', 'approval')]).body, /approval in Claude Code\.$/);
  for (const [client, name] of [['vibe', 'Mistral Vibe'], ['codex', 'Codex']]) assert.equal(wording([row('site', client, 'approval')]).body, `${name} asked for an approval 30 seconds ago.`);
  // A question read in a message is a guess.
  assert.equal(wording([row('site', 'codex', 'turn')]).body, 'Codex may have a question for you.');
  assert.match(wording([row('site', 'opencode', 'approval')]).body, /approval in OpenCode\.$/);
  assert.equal(wording([row('site', 'report', 'report')]).body, 'A script reported that it is waiting.');
  assert.equal(wording([row('site', 'report', 'report'), row('shop', 'report', 'report')]).body, '2 requests were reported by scripts.');
  // A damaged note never stops the server, and two long names stay two projects.
  for (const kind of ['__proto__', 'constructor', 'toString', undefined]) assert.match(wording([row('site', 'claude', kind)]).body, /waiting in Claude Code\.$/);
  const long = 'n'.repeat(45);
  assert.equal(wording([row(long + 'a', 'claude', 'plan'), row(long + 'b', 'claude', 'plan')]).project.match(/…/g).length, 2);
  for (const kind of ['question', 'plan', 'form', 'turn', 'report', 'approval']) assert.doesNotMatch(JSON.stringify(wording([row('x\u202e\n\u001b[31m' + 'y'.repeat(200), 'claude', kind)])), /Private|\\u|\\n|y{60}/);
});

test('a name is never a command, an option or a script', async t => {
  const { systemNotifier } = await import('./notify.mjs');
  const w = world(t), bin = join(w.root, 'desk'), seen = join(w.root, 'seen'), names = ['-e', '--help', '-h', '-i critical', '; rm -rf ~', '"; do shell script "id', '$(id)`id`', "it's", '<b>x</b>', 'Été 日本'];
  const calls = [], mac = systemNotifier({ platform: 'darwin', run: (...args) => { calls.push(args); args.at(-1)(null); } });
  let worked;
  for (const project of names) mac({ project, body: 'body' }, ok => { worked = ok; });
  assert.equal(worked, true);
  assert.deepEqual(new Set(calls.map(([file, args]) => JSON.stringify([file, args.slice(0, 3)]))).size, 1);
  assert.deepEqual(calls.map(([, args]) => args.slice(2)), names.map(name => ['--', name, 'body']));
  assert.equal(calls[0][0], '/usr/bin/osascript');
  // macOS itself reads them as plain words.
  if (process.platform === 'darwin') for (const name of names) {
    const { stdout } = spawnSync('/usr/bin/osascript', ['-e', 'on run argv\nreturn (item 1 of argv) & "|" & (item 2 of argv)\nend run', '--', name, 'body'], { encoding: 'utf8', env: {} });
    assert.equal(stdout, `${name}|body\n`);
  }
  assert.equal(systemNotifier({ platform: 'linux', path: bin }), undefined);
  mkdirSync(bin);
  writeFileSync(join(bin, 'notify-send'), `#!/bin/sh\nprintf '%s\\n' "$@" > '${seen.replaceAll("'", "'\\''")}'\n`, { mode: 0o755 });
  const linux = systemNotifier({ platform: 'linux', path: bin });
  for (const project of names) {
    assert.equal(await new Promise(done => linux({ project, body: 'body' }, done)), true);
    assert.deepEqual(readFileSync(seen, 'utf8').split('\n'), ['--app-name=Pelote', '--', 'Pelote · ' + project, 'body', '']);
  }
  writeFileSync(join(bin, 'notify-send'), '#!/bin/sh\nexit 1\n');
  assert.equal(await new Promise(done => linux({ project: 'x', body: 'y' }, done)), false);
});

test('the real command uses the one of the desktop, says it, and --no-notify turns it off', { skip: process.platform === 'darwin' && 'macOS would show a real notification' }, async t => {
  const w = world(t), bin = join(w.root, 'desk'), seen = join(w.root, 'seen'), cli = join(import.meta.dirname, 'pelote.mjs');
  const begun = [], begin = async (...args) => {
    const child = spawn(process.execPath, [cli, 'open', '--no-browser', '--port', '0', ...args], { env: { ...w.env, PATH: bin + ':' + w.env.PATH, SEEN: seen }, stdio: ['ignore', 'pipe', 'inherit'] });
    begun.push(child);
    t.after(() => child.kill('SIGKILL'));
    let out = '';
    child.stdout.on('data', data => { out += data; });
    for (let i = 0; i < 200 && !/otification/.test(out); i++) await rest(50);
    return out;
  };
  const tried = () => { const { status, stdout, stderr } = spawnSync(process.execPath, [cli, 'notify'], { env: { ...w.env, PATH: bin + ':' + w.env.PATH, SEEN: seen + '-try' }, encoding: 'utf8' }); return [status, stdout + stderr]; };
  if (!existsSync('/usr/bin/notify-send')) {
    assert.match(await begin(), /No notification will come/);
    assert.match(tried().join(), /^1,No notification can be shown/);
  }
  mkdirSync(bin);
  writeFileSync(join(bin, 'notify-send'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  assert.match(tried().join(), /^1,.*failed/);
  writeFileSync(join(bin, 'notify-send'), '#!/bin/sh\nprintf "%s\\n" "$@" >> "$SEEN"\n', { mode: 0o755 });
  assert.match(tried().join(), /^0,A made-up notification was sent/);
  assert.match(readFileSync(seen + '-try', 'utf8'), /only a test/);
  // Nothing promises the waits of an agent that is not connected.
  const early = await begin();
  assert.match(early, /Choices from "pelote ask" come here now\. To also see when an agent waits for you in its terminal, run: PELOTE_HOME=.*pelote\.mjs' connect\n/);
  assert.match(early, /A notification comes only for a choice of "pelote ask" or a report of a script/);
  assert.doesNotMatch(early, /when a new wait lasts/);
  assert.match(await begin('--no-notify'), /Choices from "pelote ask" come here now/);
  await Promise.all(begun.splice(0).map(child => new Promise(done => { child.once('exit', done); child.kill('SIGKILL'); })));  // Only one Pelote notifies.
  assert.equal(w.run('connect', '--yes', '--claude').status, 0);
  assert.match(await begin('--no-notify'), /Notifications are off/);
  const ready = await begin();
  assert.match(ready, /A notification comes when a new wait lasts/);
  assert.doesNotMatch(ready, /No agent is connected/);
  w.fire('claude', 'PermissionRequest', ask('Blue?'));
  for (let i = 0; i < 200 && !existsSync(seen); i++) await rest(100);
  await rest(3000);
  assert.deepEqual(readFileSync(seen, 'utf8').split('\n'), ['--app-name=Pelote', '--', 'Pelote · Atlas', 'A question is waiting in Claude Code.', '']);
});

test('started in the background, it outlives its terminal', async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  const app = await opened(t, w);
  // What a terminal sends to everything it started when it closes. "nohup" alone is not enough: Node.js listens again.
  app.child.kill('SIGHUP');
  await rest(500);
  assert.deepEqual([app.child.exitCode, app.child.signalCode], [null, null]);
  w.fire('claude', 'PermissionRequest', ask('Blue?'));
  for (let i = 0; i < 200 && !app.notes.length; i++) await rest(100);
  assert.equal(app.notes.length, 1);
  app.child.kill('SIGTERM');
  for (let i = 0; i < 100 && app.child.exitCode === null; i++) await rest(50);
  assert.equal(app.child.exitCode, 0);
  // Nothing of it is left: "disconnect" then takes the whole folder away.
  assert.equal(w.run('disconnect').status, 0);
  assert.ok(!existsSync(w.state));
});

test('one Pelote at a time notifies, the other one says so and takes over', async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  // Left by one that was killed: its number may belong to another program since.
  writeFileSync(join(w.state, 'notifier.json'), JSON.stringify({ pid: process.pid, started: 'Thu Jan 1 00:00:01 1970' }));
  const first = await opened(t, w);
  await rest(1500);
  const second = await opened(t, w);
  await rest(1500);
  assert.doesNotMatch(first.out, /Another Pelote/);
  assert.match(second.out, new RegExp(`Another Pelote already sends the notifications \\(process ${first.child.pid}\\)`));
  w.fire('claude', 'PermissionRequest', ask('Blue?'));
  for (let i = 0; i < 200 && !first.notes.length; i++) await rest(100);
  await rest(2500);
  assert.deepEqual([first.notes.length, second.notes.length], [1, 0]);
  // The first one dies without a word. What it said is not said again.
  first.child.kill('SIGKILL');
  await rest(2500);
  w.fire('claude', 'PermissionRequest', ask('Red?', { session_id: 's2' }));
  for (let i = 0; i < 200 && !second.notes.length; i++) await rest(100);
  await rest(2500);
  assert.equal(second.notes.length, 1);
  assert.match(second.out, /This one sends the notifications now/);
});

// After an update, the "open" of before may still run: it notifies nothing for a choice, and its page does not show it.
test('an "open" of an earlier version gives its place to the new one, and both the page to close and the agent are told', async t => {
  const w = world(t), file = join(w.state, 'notifier.json');
  assert.equal(w.run('connect', '--yes').status, 0);
  const before = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  t.after(() => before.kill('SIGKILL'));
  const started = spawnSync('/bin/ps', ['-o', 'lstart=', '-p', String(before.pid)], { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' } }).stdout.trim().replace(/\s+/g, ' ');
  // As 1.4.0 writes it.
  writeFileSync(file, JSON.stringify({ pid: before.pid, started }));
  const choose = () => w.run('ask', 'Which cover?', '--text', 'Blue', '--text', 'Green');
  assert.match(choose().stderr, new RegExp(`earlier version.*process ${before.pid}.*start "pelote open" again`, 's'));
  const now = await opened(t, w);
  await rest(1500);
  assert.match(now.out, new RegExp(`earlier version.*process ${before.pid}.*Close it`, 's'));
  assert.doesNotMatch(now.out, /Another Pelote already/);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).pid, now.child.pid);
  const { status, stderr } = choose();
  assert.equal(status, 0);
  assert.doesNotMatch(stderr, /earlier version/);
  for (let i = 0; i < 100 && !now.notes.length; i++) await rest(100);
  assert.deepEqual(now.notes.map(({ body }) => body), ['A choice is waiting for you on the page of Pelote.']);
  // It takes its own note away, whatever the version that wrote it.
  now.child.kill('SIGINT');
  for (let i = 0; i < 50 && now.child.exitCode === null; i++) await rest(100);
  assert.ok(!existsSync(file));
});

test('a Pelote folder that cannot be read for a moment does not stop "open"', { skip: process.getuid?.() === 0 && 'the administrator reads everything' }, async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  const one = await opened(t, w);
  await rest(1500);
  chmodSync(w.state, 0o000);
  await rest(2500);
  chmodSync(w.state, 0o700);
  assert.deepEqual([one.child.exitCode, one.child.signalCode], [null, null]);
  w.fire('claude', 'PermissionRequest', ask('Blue?'));
  for (let i = 0; i < 200 && !one.notes.length; i++) await rest(100);
  assert.equal(one.notes.length, 1);
});

test('with a Pelote folder that cannot be read, "open" starts and never says that it could not', { skip: process.getuid?.() === 0 && 'the administrator reads everything' }, async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  chmodSync(w.state, 0o000);
  const child = spawn(process.execPath, [join(import.meta.dirname, 'pelote.mjs'), 'open', '--no-browser', '--no-notify', '--port', '0'], { env: w.env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { out += data; });
  for (let i = 0; i < 100 && !/Notifications are off/.test(out); i++) await rest(50);
  await rest(1000);
  const { exitCode } = child;
  child.kill('SIGKILL');
  chmodSync(w.state, 0o700);  // Now: the folder of this test could not be removed otherwise.
  assert.match(out, /Pelote is open/);
  assert.doesNotMatch(out, /could not|EACCES/);
  assert.equal(exitCode, null);
});

test('a file of the person that has the name of a note of Pelote is never replaced nor erased', async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  const file = join(w.state, 'notifier.json'), mine = '{"sound": "my own settings"}';
  writeFileSync(file, mine);
  const one = await opened(t, w);
  await rest(1500);
  one.child.kill('SIGINT');
  for (let i = 0; i < 50 && one.child.exitCode === null; i++) await rest(100);
  assert.equal(readFileSync(file, 'utf8'), mine);
  w.run('disconnect');
  assert.equal(readFileSync(file, 'utf8'), mine);
});

// A full disk, or a stop in the middle: two Pelote would both notify for ever.
test('a note of Pelote that was cut in the middle is replaced', async t => {
  const { onlyOne } = await import('./notify.mjs');
  const w = world(t), file = join(w.state, 'notifier.json');
  assert.equal(w.run('connect', '--yes').status, 0);
  for (const cut of ['{"pid":8', '{"pid":8,"started":"Fri Jan', '{"pid":8,"started":"Fri Jan 1","lev']) {
    writeFileSync(file, cut);
    assert.equal(onlyOne(w.state).other(), undefined);
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).pid, process.pid, cut);
  }
  const mine = '{"pid":8,"mine":true}';
  writeFileSync(file, mine);
  onlyOne(w.state).other();
  assert.equal(readFileSync(file, 'utf8'), mine);
});

test('before "connect", "open" writes nothing at all', async t => {
  const w = world(t);
  await opened(t, w);
  await rest(1500);
  assert.ok(!existsSync(w.state));
});
