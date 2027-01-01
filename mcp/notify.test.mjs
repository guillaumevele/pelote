// The notifications of "pelote open". No test shows a real one: what sends them is always made up here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { newCalls, readWaits } from './live.mjs';
import { world } from './world.fixture.mjs';

const rest = ms => new Promise(done => setTimeout(done, ms));
const ask = (question, extra) => ({ tool_name: 'AskUserQuestion', tool_input: { questions: [{ question }] }, ...extra });

// The real "open", in a process of its own, with a notifier that only prints.
async function opened(t, w) {
  const code = `import(${JSON.stringify(new URL('open.mjs', import.meta.url).href)}).then(({ open }) => open({ browser: false, port: 0, command: 'x', notify: (note, shown) => { console.log('NOTE ' + JSON.stringify(note)); shown(true); } }))`;
  const child = spawn(process.execPath, ['-e', code], { env: w.env, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => child.kill('SIGKILL'));
  let out = '';
  child.stdout.on('data', data => { out += data; });
  for (let i = 0; i < 200 && !/Ctrl C/.test(out); i++) await rest(50);
  return { get out() { return out; }, get notes() { return [...out.matchAll(/^NOTE (.*)$/gm)].map(([, note]) => JSON.parse(note)); } };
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
  assert.deepEqual(app.notes, [{ title: 'Pelote · Atlas', body: 'A question is waiting in Claude Code.' }]);
  assert.doesNotMatch(app.out, /Private|There before/);
});

test('notes that cannot be read for a moment make nothing new, and a start in the dark stays silent', async t => {
  const { watchWaits } = await import('./open.mjs');
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 1_000_000 });
  const row = key => ({ key, client: 'claude', kind: 'question', title: key });
  let now = { waits: [], hooks: { unreadable: true } }, sent = [];
  const stop = watchWaits({ send: note => sent.push(note.title), read: () => now });
  const pass = seconds => { for (let i = 0; i < seconds; i += 2) t.mock.timers.tick(2000); };
  now = { waits: [row('first')], hooks: {} };
  pass(20);
  assert.deepEqual(sent, []);
  now = { waits: [row('first'), row('second')], hooks: {} };
  pass(10);
  assert.deepEqual(sent, ['Pelote · second']);
  const before = now;
  now = { waits: [], hooks: { unreadable: true } };
  pass(10);
  now = before;
  pass(20);
  assert.deepEqual(sent, ['Pelote · second']);
  // One damaged note is a doubt: what was seen before is not new when it can be read again.
  now = { waits: [row('first')], hooks: { doubt: true } };
  pass(4);
  now = before;
  pass(20);
  assert.deepEqual(sent, ['Pelote · second']);
  // Six seconds are enough, whenever the wait came.
  now = { waits: [...before.waits, row('short')], hooks: {} };
  t.mock.timers.tick(1000);
  for (let i = 0; i < 5; i++) t.mock.timers.tick(1000);
  assert.deepEqual(sent, ['Pelote · second', 'Pelote · short']);
  sent.pop();
  stop();
  now = { waits: [row('third')], hooks: {} };
  pass(20);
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
    { title: 'Pelote · site and shop', body: '3 requests came from Claude Code and Codex. Some may need nothing from you.' });
  assert.equal(wording([row('site', 'claude', 'question'), row('shop', 'claude', 'approval')]).body, '2 requests are waiting in Claude Code.');
  assert.match(wording([row('site', 'claude', 'question'), row('shop', 'vibe', 'approval')]).body, /^2 requests came from Claude Code and Mistral Vibe\. Some may/);
  assert.equal(wording(['a', 'b', 'c', 'd', 'e'].map(name => row(name, 'claude', 'plan'))).title, 'Pelote · a, b and 3 more');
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
  assert.equal(wording([row(long + 'a', 'claude', 'plan'), row(long + 'b', 'claude', 'plan')]).title.match(/…/g).length, 2);
  for (const kind of ['question', 'plan', 'form', 'turn', 'report', 'approval']) assert.doesNotMatch(JSON.stringify(wording([row('x\u202e\n\u001b[31m' + 'y'.repeat(200), 'claude', kind)])), /Private|\\u|\\n|y{60}/);
});

test('a name is never a command, an option or a script', async t => {
  const { systemNotifier } = await import('./notify.mjs');
  const w = world(t), bin = join(w.root, 'desk'), seen = join(w.root, 'seen'), names = ['-e', '--help', '"; do shell script "id', '$(id)`id`', "it's", '<b>x</b>', 'Été 日本'];
  const calls = [], mac = systemNotifier({ platform: 'darwin', run: (...args) => { calls.push(args); args.at(-1)(null); } });
  let worked;
  for (const title of names) mac({ title, body: 'body' }, ok => { worked = ok; });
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
  for (const title of names) {
    assert.equal(await new Promise(done => linux({ title, body: 'body' }, done)), true);
    assert.deepEqual(readFileSync(seen, 'utf8').split('\n'), ['--app-name=Pelote', '--', title, 'body', '']);
  }
  writeFileSync(join(bin, 'notify-send'), '#!/bin/sh\nexit 1\n');
  assert.equal(await new Promise(done => linux({ title: 'x', body: 'y' }, done)), false);
});

test('the real command uses the one of the desktop, says it, and --no-notify turns it off', { skip: process.platform === 'darwin' && 'macOS would show a real notification' }, async t => {
  const w = world(t), bin = join(w.root, 'desk'), seen = join(w.root, 'seen'), cli = join(import.meta.dirname, 'pelote.mjs');
  const begin = async (...args) => {
    const child = spawn(process.execPath, [cli, 'open', '--no-browser', '--port', '0', ...args], { env: { ...w.env, PATH: bin + ':' + w.env.PATH, SEEN: seen }, stdio: ['ignore', 'pipe', 'inherit'] });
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
  assert.equal(w.run('connect', '--yes', '--claude').status, 0);
  assert.match(await begin('--no-notify'), /Notifications are off/);
  assert.match(await begin(), /A notification comes/);
  w.fire('claude', 'PermissionRequest', ask('Blue?'));
  for (let i = 0; i < 200 && !existsSync(seen); i++) await rest(100);
  await rest(3000);
  assert.deepEqual(readFileSync(seen, 'utf8').split('\n'), ['--app-name=Pelote', '--', 'Pelote · Atlas', 'A question is waiting in Claude Code.', '']);
});
