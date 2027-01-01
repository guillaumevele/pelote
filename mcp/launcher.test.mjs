import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { world } from './world.fixture.mjs';

test('commands from an absolute npm launcher keep the installation and profile in a new shell', t => {
  const w = world(t, { codex: null });
  const launcher = join(w.root, 'pelote');
  const bin = join(w.root, 'bin');
  symlinkSync(join(import.meta.dirname, 'pelote.mjs'), launcher);
  symlinkSync(process.execPath, join(bin, 'node'));
  const connected = spawnSync(process.execPath, [launcher, 'connect', '--yes', '--claude'],
    { cwd: w.root, env: w.env, encoding: 'utf8' });
  assert.equal(connected.status, 0, connected.stderr || connected.stdout);
  const [, waiting] = connected.stdout.match(/from any folder:\n +(.+ waiting)$/m);
  const [, disconnect] = connected.stdout.match(/until "(.+ disconnect)" puts them back/);
  assert.ok(existsSync(w.file('claude')));

  writeFileSync(join(bin, 'pelote'), '#!/bin/sh\nexit 42\n', { mode: 0o755 });
  // The original global symlink itself may also be reassigned.
  const second = join(w.root, 'other.mjs');
  writeFileSync(second, 'process.exitCode = 43;');
  renameSync(launcher, launcher + '.previous');
  symlinkSync(second, launcher);
  const env = { ...w.env, PATH: bin, PELOTE_HOME: join(w.root, 'other') };
  const follow = command => spawnSync('/bin/sh', ['-c', command], { cwd: w.project, env, encoding: 'utf8' });
  const result = follow(waiting);
  const undone = follow(disconnect);
  assert.deepEqual([result.status, undone.status], [0, 0], result.stderr || undone.stderr || connected.stdout);
  assert.match(result.stdout, /Connected: Claude Code/);
  assert.ok(!existsSync(w.file('claude')));
});

test('installed for good, Pelote gives short commands, and only while that name leads to this copy', t => {
  const w = world(t, { codex: null }), bin = join(w.root, 'bin'), launcher = join(bin, 'pelote');
  symlinkSync(join(import.meta.dirname, 'pelote.mjs'), launcher);
  delete w.env.PELOTE_HOME;
  const run = (...args) => spawnSync(process.execPath, [launcher, ...args], { cwd: w.project, env: w.env, encoding: 'utf8' }).stdout;
  assert.match(run('waiting'), /^Pelote is not connected yet\. Run: pelote connect$/m);
  // The same for a script: there is no "pelote.mjs" in the folder of the person.
  const json = () => { const { status, stdout, stderr } = spawnSync(process.execPath, [launcher, 'waiting', '--json'], { cwd: w.project, env: w.env, encoding: 'utf8' }); return [status, stdout, stderr.trim()]; };
  assert.deepEqual(json(), [1, '', 'Pelote is not connected yet. The user can run: pelote connect']);
  const connected = run('connect', '--yes', '--claude');
  assert.match(connected, /\n {2}pelote open\n/);
  assert.match(connected, /\n {2}pelote waiting\n/);
  assert.doesNotMatch(connected, /pelote\.mjs/);
  assert.match(connected, /until "pelote disconnect" puts them back/);
  // Another program of the same name comes first: the full address is back.
  const first = join(w.root, 'first');
  mkdirSync(first);
  writeFileSync(join(first, 'pelote'), '#!/bin/sh\nexit 42\n', { mode: 0o755 });
  w.env.PATH = first + ':' + w.env.PATH;
  assert.match(run('connect', '--yes', '--claude'), /pelote\.mjs' waiting$/m);
  // So is a Pelote folder chosen for this terminal only.
  w.env.PATH = w.env.PATH.slice(first.length + 1);
  w.env.PELOTE_HOME = join(w.root, 'work');
  assert.match(run('connect', '--yes', '--claude') + run('waiting'), /PELOTE_HOME=/);
});

test('fetched by npx, Pelote never sends anyone to the copy that npm may clear', t => {
  const w = world(t, { codex: null }), copy = join(w.root, '_npx', 'x', 'node_modules', 'pelote-cli');
  cpSync(join(import.meta.dirname, '../package.json'), join(copy, 'package.json'));
  cpSync(import.meta.dirname, join(copy, 'mcp'), { recursive: true, filter: file => !/node_modules|\.test\.mjs$/.test(file) });
  delete w.env.PELOTE_HOME;
  const run = (...args) => spawnSync(process.execPath, [join(copy, 'mcp', 'pelote.mjs'), ...args], { cwd: w.project, env: w.env, encoding: 'utf8' }).stdout;
  const all = run('waiting') + run('connect', '--yes', '--claude') + run('waiting');
  assert.doesNotMatch(all, /_npx/);
  assert.match(all, /\n {2}cd && npx pelote-cli@\d+\.\d+\.\d+ open\n/);
});
