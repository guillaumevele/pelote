// The settings of other people: empty, protected, or written in a way that Pelote cannot edit. Each has its own sentence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { world } from './world.fixture.mjs';

const put = (file, data) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, data); };

test('an empty settings file is connected, and is empty again after disconnect', t => {
  for (const empty of ['', '\n']) {
    const w = world(t, { vibe: 'vibe 3.2.9' });
    for (const id of ['claude', 'codex', 'vibe']) put(w.file(id), empty);
    const { status, stdout } = w.run('connect', '--yes');
    assert.equal(status, 0, stdout);
    w.fire('claude', 'UserPromptSubmit');
    assert.match(w.run('waiting').stdout, /Last heard: Claude Code just now/);
    assert.equal(w.run('connect', '--yes', '--show-questions').status, 0);
    assert.equal(w.run('disconnect').status, 0);
    for (const id of ['claude', 'codex', 'vibe']) assert.equal(readFileSync(w.file(id), 'utf8'), empty);
  }
});

// The administrator can read everything, so nothing would be refused.
const skip = process.getuid?.() === 0 && 'run as root';

test('settings that Pelote cannot edit are refused with what to look for', t => {
  const w = world(t, { codex: null });
  for (const text of ['\ufeff{"model":"opus"}', '{ // note\n}', '{"model":"opus",}']) {
    put(w.file('claude'), text);
    const { status, stdout } = w.run('connect', '--yes');
    assert.equal(status, 1);
    assert.match(stdout, /not plain JSON[^\n]*a comment, a comma too many[^\n]*invisible mark at the start \(BOM\)[^\n]*Nothing was changed/);
    assert.equal(readFileSync(w.file('claude'), 'utf8'), text);
  }
});

test('settings that cannot be read are never called a mistake in the JSON', { skip }, t => {
  const w = world(t);
  put(w.file('claude'), '{"model":"opus"}');
  chmodSync(w.file('claude'), 0o000);  // What a command run with sudo may leave.
  mkdirSync(w.file('codex'), { recursive: true });
  const { stdout } = w.run('connect', '--yes');
  chmodSync(w.file('claude'), 0o600);
  assert.match(stdout, /Claude Code: not connected, this file cannot be read\. Correct its rights/);
  assert.match(stdout, /Codex: not connected, there is a folder in the place of this file/);
  assert.doesNotMatch(stdout, /not plain JSON/);
});

test('a full disk is said in words, and the settings stay whole', t => {
  const w = world(t);
  put(w.file('claude'), '{"model" : "opus"}');
  const full = part => 'data:text/javascript,' + encodeURIComponent(`import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    const write = fs.writeFileSync;
    fs.writeFileSync = (file, data, options) => {
      if (!String(file).includes(${JSON.stringify(part)})) return write(file, data, options);
      write(file, String(data).slice(0, 20), options);
      throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
    };
    syncBuiltinESMExports();`);
  for (const [part, said] of [['hook.sh', /Nothing was connected[^\n]*the disk is full/], ['settings.json', /Claude Code: not connected, the disk is full\. Run connect again/]]) {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--import', full(part), join(import.meta.dirname, 'pelote.mjs'), 'connect', '--yes'], { env: w.env, encoding: 'utf8' });
    assert.deepEqual([status, stderr], [1, '']);
    assert.match(stdout, said);
    assert.doesNotMatch(stdout, /ENOSPC/);
    assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"model" : "opus"}');
  }
});

test('settings that someone made read-only are left as they are, and can still be disconnected', { skip }, t => {
  const w = world(t, { codex: null }), file = w.file('claude');
  put(file, '{"model":"opus"}');
  chmodSync(file, 0o444);
  const { status, stdout } = w.run('connect', '--yes');
  assert.equal(status, 1);
  assert.match(stdout, /Claude Code: not connected, this file is read-only/);
  assert.equal(readFileSync(file, 'utf8'), '{"model":"opus"}');
  chmodSync(file, 0o600);
  assert.equal(w.run('connect', '--yes').status, 0);
  chmodSync(file, 0o444);
  assert.match(w.run('connect', '--yes').stdout, /already connected/);
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(file, 'utf8'), '{"model":"opus"}');
});

test('settings left to the administrator by an earlier sudo get the command that gives them back', { skip }, t => {
  const w = world(t, { codex: null }), file = w.file('claude');
  put(file, '{"model":"opus"}');
  chmodSync(file, 0o444);
  // Nobody can give a file away without being the administrator, so here only its owner is made up.
  const given = part => 'data:text/javascript,' + encodeURIComponent(`import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    const stat = fs.statSync;
    fs.statSync = (path, options) => { const found = stat(path, options); if (found && String(path).includes(${JSON.stringify(part)})) found.uid = process.getuid() + 1; return found; };
    syncBuiltinESMExports();`);
  const connect = part => spawnSync(process.execPath, ['--import', given(part), join(import.meta.dirname, 'pelote.mjs'), 'connect', '--yes'], { env: w.env, encoding: 'utf8' });
  const { status, stdout } = connect('settings.json');
  assert.equal(status, 1);
  assert.match(stdout, /Claude Code: not connected, this file belongs to another user[^\n]* sudo chown "\$\(id -un\)" '[^\n]*settings\.json'/);
  assert.doesNotMatch(stdout, /read-only|Make it writable/);
  // A file that connect made itself under sudo can be read by the administrator only.
  chmodSync(file, 0o000);
  assert.match(connect('settings.json').stdout, /this file belongs to another user[^\n]* sudo chown/);
  chmodSync(file, 0o444);
  // A file in a folder of the system, such as the store of Nix, was never the person's: never say to take it.
  const store = connect(dirname(file)).stdout;
  assert.match(store, /this file is read-only/);
  assert.doesNotMatch(store, /sudo|chown/);
});

test('with sudo in the home of a person, connect and disconnect change nothing', { skip }, t => {
  const w = world(t, { codex: null }), cli = join(import.meta.dirname, 'pelote.mjs');
  const root = (...args) => spawnSync(process.execPath, ['--import', 'data:text/javascript,process.getuid=()=>0', cli, ...args], { env: { ...w.env, SUDO_UID: '501' }, encoding: 'utf8' });
  put(w.file('claude'), '{"model":"opus"}');
  const refused = root('connect', '--yes');
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /^Nothing was changed\. Run this without sudo/);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"model":"opus"}');
  assert.ok(!existsSync(w.state));
  w.run('connect', '--yes');
  const connected = readFileSync(w.file('claude'), 'utf8');
  assert.equal(root('disconnect').status, 1);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), connected);
  // In a container, the administrator is at home: nothing was borrowed.
  delete w.env.SUDO_UID;
  assert.equal(spawnSync(process.execPath, ['--import', 'data:text/javascript,process.getuid=()=>0', cli, 'connect', '--yes'], { env: w.env, encoding: 'utf8' }).status, 0);
});

test('hooks.toml whose line ends were changed as a whole is still left, and can be connected again', t => {
  const mine = '# mine\r\n[[hooks]]\r\nname = "lint"\r\ntype = "post_tool"\r\ncommand = "true"\r\n';
  for (const before of [mine, '# mine\n']) {
    const w = world(t, { claude: null, codex: null, vibe: 'vibe 3.2.9' }), file = w.file('vibe');
    const windows = () => writeFileSync(file, readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n'));
    put(file, before);
    assert.equal(w.run('connect', '--yes').status, 0);
    windows();
    assert.equal(w.run('connect', '--yes').status, 0);
    assert.equal(readFileSync(file, 'utf8').split('hook.sh').length, 13, 'six entries, never doubled');
    windows();
    const { status, stdout } = w.run('disconnect');
    assert.equal(status, 0, stdout);
    assert.equal(readFileSync(file, 'utf8'), before.replace(/\r?\n/g, '\r\n'));
  }
});
