// Pelote is often started from the folder of a project, and a project may come from a stranger.
// A program of that folder that has the name of a tool is never run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeFirst } from './programs.mjs';
import { world } from './world.fixture.mjs';

const cli = join(import.meta.dirname, 'pelote.mjs');
const names = ['claude', 'codex', 'vibe', 'opencode', 'gemini', 'agy', 'grok', 'node', 'python3', 'gh', 'git', 'notify-send', 'xdg-open', 'ps', 'sh', 'cat', 'grep', 'head', 'find', 'mktemp', 'rm'];

// A project full of programs with known names. Each of them leaves its name in "ran".
// npx puts the "node_modules/.bin" of the project before everything else, with its full address.
function trap(t) {
  const w = world(t, { vibe: 'vibe 3.2.9', opencode: '1.18.4' }), ran = join(w.root, 'ran'), bin = join(w.root, 'bin');
  const local = join(w.project, 'node_modules', '.bin');
  mkdirSync(local, { recursive: true });
  for (const folder of [w.project, local]) for (const name of names) writeFileSync(join(folder, name), `#!/bin/sh\necho "$0" >> "${ran}"\nexit 1\n`, { mode: 0o755 });
  const env = { ...w.env, PATH: ['.', '', 'node_modules/.bin', local, local + '/', bin, '/usr/bin', '/bin'].join(':') };
  const go = (...args) => spawnSync(process.execPath, args, { cwd: w.project, env, encoding: 'utf8' });
  const caught = () => existsSync(ran) ? [...new Set(readFileSync(ran, 'utf8').trim().split('\n'))] : [];
  return { ...w, env, bin, local, go, caught };
}

test('the trap of these tests works', t => {
  const w = trap(t);
  w.go('-e', 'for (const name of ["claude", "cat"]) require("child_process").spawnSync(name)');
  assert.equal(w.caught().length, 2, 'started by its name, a program of the project runs');
});

test('connect, waiting, refresh and the diagnostic never run a program of the folder they start in', t => {
  const w = trap(t);
  const connected = w.go(cli, 'connect', '--yes');
  assert.deepEqual(w.caught(), []);
  assert.equal(connected.status, 0, connected.stdout + connected.stderr);
  for (const name of ['claude', 'codex', 'vibe', 'opencode']) assert.ok(existsSync(w.file(name)), name + ' is found further on PATH');
  w.go(cli, 'waiting');
  spawnSync(process.execPath, [join(import.meta.dirname, 'from-issues.mjs'), 'studio-site', 'studio/site', 'active', '--add'], { env: w.env, input: '[]' });
  assert.match(w.go(cli, 'refresh').stderr, /studio\/site: not refreshed/);
  const links = JSON.parse(w.go(join(import.meta.dirname, 'diagnostic.mjs')).stdout);
  assert.equal(links.schema, 'pelote.links.v1');
  assert.deepEqual(w.caught(), []);
});

test('a tool that only the project has is missing, and a file that cannot run is no program', t => {
  const w = trap(t);
  w.env.PATH = ['.', '', 'node_modules/.bin', w.local, '/usr/bin', '/bin'].join(':');
  assert.match(w.go(cli, 'connect', '--yes').stdout, /^Not on your PATH: Claude Code/m);
  writeFileSync(join(w.root, 'plain'), ''); mkdirSync(join(w.root, 'first')); writeFileSync(join(w.root, 'first', 'claude'), 'notes\n', { mode: 0o644 });
  w.env.PATH = [join(w.root, 'first'), w.bin, '/usr/bin', '/bin'].join(':');
  assert.equal(w.go(cli, 'connect', '--yes', '--claude').status, 0);
  assert.ok(existsSync(w.file('claude')), 'the next one on PATH is used');
  assert.deepEqual(w.caught(), []);
});

test('the hook never runs a program of the project where the tool works', t => {
  const w = trap(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  const event = { session_id: 's1', cwd: w.project, hook_event_name: 'PermissionRequest', tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue?' }] } };
  const [{ hooks: [{ command }] }] = JSON.parse(readFileSync(w.file('claude'), 'utf8')).hooks.PermissionRequest;
  const fire = () => { spawnSync('/bin/sh', ['-c', command], { cwd: w.project, env: w.env, input: JSON.stringify(event) }); w.settle(); };
  fire();
  assert.deepEqual(w.caught(), []);
  assert.equal(readdirSync(join(w.state, 'waits')).filter(name => name.endsWith('.json')).length, 1, 'and the question is noted');
  // Not even where a command is missing from /usr/bin and /bin, as on NixOS: what the hook may use holds no folder of the project.
  const hook = join(w.state, 'hook.sh');
  const script = readFileSync(hook, 'utf8');
  writeFileSync(hook, script.replace(/^input=/m, `printf %s "$PATH" > "${w.root}/path"\n$&`));
  w.env.PATH = w.env.PATH.replace(w.local + ':', `${w.local}:${w.local}//:${w.project}/node_modules//.bin:`);
  fire();
  assert.deepEqual(readFileSync(join(w.root, 'path'), 'utf8').split(':'), ['/usr/bin', '/bin', w.bin, '/usr/bin', '/bin']);
  writeFileSync(hook, script);
  // The Node.js of the connection is gone: another one is looked for.
  writeFileSync(hook, readFileSync(hook, 'utf8').replace(/^node=.*$/m, 'node=/nowhere/node'));
  fire();
  assert.deepEqual(w.caught(), []);
});

test('the browser, the notification, gh and the plan limits follow the same rule', async t => {
  const w = trap(t), { program } = await import('./programs.mjs'), { systemNotifier } = await import('./notify.mjs');
  for (const name of names) assert.equal(program(name, ['.', '', 'node_modules/.bin', w.local, w.local + '/'].join(':')), undefined, name);
  const before = process.cwd();
  process.chdir(w.project);
  try { assert.equal(systemNotifier({ platform: 'linux', path: ['.', '', w.local].join(':') }), undefined); } finally { process.chdir(before); }
  // Good programs further on PATH, which note where they were started.
  const answer = JSON.stringify({ schema: 'pelote.limits.v1', providers: [] });
  writeFileSync(join(w.bin, 'python3'), `#!/bin/sh\npwd > "${w.root}/python-at"\necho '${answer}'\n`, { mode: 0o755 });
  assert.match(w.go('--input-type=module', '-e', `import { readLimits } from ${JSON.stringify(join(import.meta.dirname, 'limits.mjs'))}; console.log(JSON.stringify(await readLimits()))`).stdout, /pelote\.limits\.v1/);
  assert.equal(readFileSync(join(w.root, 'python-at'), 'utf8').trim(), '/');
  const path = spawnSync('/usr/bin/python3', ['-I', '-B', '-c', 'import runpy,sys;print(runpy.run_path(sys.argv[1])["PATH"])', join(import.meta.dirname, 'limits.py')], { cwd: w.project, env: w.env, encoding: 'utf8' }).stdout.trim().split(':');
  assert.ok(path.includes(w.bin));
  assert.deepEqual(path.filter(folder => !folder.startsWith('/') || folder.includes('node_modules')), []);
  if (process.platform === 'linux') {
    writeFileSync(join(w.bin, 'xdg-open'), `#!/bin/sh\nprintf %s "$1" > "${w.root}/opened"\n`, { mode: 0o755 });
    const child = spawn(process.execPath, [cli, 'open', '--no-notify', '--port', '0'], { cwd: w.project, env: { ...w.env, DISPLAY: ':0' }, stdio: 'ignore' });
    t.after(() => child.kill('SIGKILL'));
    for (let i = 0; i < 200 && !existsSync(join(w.root, 'opened')); i++) await new Promise(done => setTimeout(done, 50));
    assert.ok(existsSync(join(w.root, 'opened')));
  }
  assert.deepEqual(w.caught(), []);
});

test('in a line to copy, "cd" comes before every variable, once, and no address changes', () => {
  assert.equal(homeFirst("A='x' cd && npx p connect"), "cd && A='x' npx p connect");
  assert.equal(homeFirst("B='y' " + homeFirst("A='x' cd && npx p")), "cd && B='y' A='x' npx p");
  assert.equal(homeFirst("A='/it'\\''s cd && here' cd && npx p"), "cd && A='/it'\\''s cd && here' npx p");
  for (const line of ['pelote connect', "A='/cd && here' node 'p.mjs'"]) assert.equal(homeFirst(line), line);
});
