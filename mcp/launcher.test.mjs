import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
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
