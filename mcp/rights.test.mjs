// A folder that cannot be read, and signs that a terminal would obey.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { world } from './world.fixture.mjs';

// The administrator can read everything, so nothing would be refused.
const skip = process.getuid?.() === 0 && 'run as root';

test('a Pelote folder that cannot be read is said in a sentence, and nothing is changed', { skip }, t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  chmodSync(w.state, 0o000);
  try {
    for (const args of [['connect', '--yes'], ['disconnect']]) {
      const { status, stderr } = w.run(...args);
      assert.equal(status, 1);
      assert.match(stderr, /^Pelote cannot read its folder, so nothing was changed: .*EACCES\)\.\nCorrect its rights/);
      assert.doesNotMatch(stderr, /node:|\n +at /);
    }
  } finally { chmodSync(w.state, 0o700); }
  assert.equal(w.run('disconnect').status, 0);
});

test('a folder around it that cannot be read stops every command in a sentence, and never looks calm', { skip }, t => {
  const w = world(t), closed = join(w.root, 'closed');
  mkdirSync(closed);
  w.env.PELOTE_HOME = join(closed, 'state');
  chmodSync(closed, 0o000);
  try {
    for (const args of [['waiting'], ['waiting', '--json'], ['connect', '--yes'], ['disconnect']]) {
      const { status, stderr } = w.run(...args);
      assert.equal(status, 1);
      assert.match(stderr, /^Pelote cannot read its folder/);
      assert.doesNotMatch(stderr, /node:|\n +at /);
    }
    assert.equal(w.run('waiting', '--short').stdout, 'Pelote: cannot read\n');
    assert.equal(w.run('demo').status, 0);
  } finally { chmodSync(closed, 0o700); }
});

test('no sign that a terminal obeys gets through --json, and the text stays the same once read', t => {
  const w = world(t), file = join(w.root, 'plan.json'), name = 'red \u009b31m \u202e end';
  writeFileSync(file, JSON.stringify({ schema: 'pelote.v1', source: 'local', at: '2026-03-10T12:15:00.000Z',
    projects: [{ id: 'plan', name, status: 'decision', phase: null, next: name, agents: [], tasks: [], usage: [], machines: [] }] }));
  const added = w.run('add', file);
  assert.equal(added.status, 0, added.stderr);
  const { stdout } = w.run('waiting', '--json');
  assert.doesNotMatch(stdout.trimEnd(), /[\p{Cc}\p{Cf}]/u);
  assert.match(JSON.parse(stdout).projects[0].next, /\u009b31m \u202e end/);
});

test('an import or a check that is refused prints no sign that a terminal obeys', t => {
  const w = world(t), clean = /[\p{Cc}\p{Cf}]/u;
  const issue = spawnSync(process.execPath, [join(import.meta.dirname, 'from-issues.mjs'), 'x', 'studio/\u009b31msite', 'active'], { env: w.env, encoding: 'utf8', input: '[]' });
  assert.equal(issue.status, 1);
  assert.doesNotMatch(issue.stderr.trimEnd(), clean);
  const file = join(w.root, 'bad.json');
  writeFileSync(file, '{"schema":"pelote.v1","\u009b31m":1,"\u009b31m":2}');
  const check = spawnSync(process.execPath, [join(import.meta.dirname, 'check.mjs'), file], { env: w.env, encoding: 'utf8' });
  assert.equal(check.status, 1);
  assert.match(check.stderr, /^Check failed\. Invalid snapshot/);
  assert.doesNotMatch(check.stderr.trimEnd(), clean);
});
