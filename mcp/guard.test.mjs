import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { world } from './world.fixture.mjs';

test('a stopped Vibe receiver cannot hold up the next synchronous close', t => {
  const w = world(t, { codex: null, claude: null, vibe: 'vibe 3.2.9' });
  assert.equal(w.run('connect', '--yes', '--vibe').status, 0);
  const event = (type, extra) => {
    const rule = readFileSync(w.file('vibe'), 'utf8').split('[[hooks]]').find(row => row.includes(`type = "${type}"`));
    const command = JSON.parse(rule.match(/^command = (".*")$/m)[1]);
    const input = JSON.stringify({ session_id: 'v1', cwd: w.project, hook_event_name: type, ...extra });
    const result = spawnSync('/bin/sh', ['-c', command], { env: w.env, input, encoding: 'utf8' });
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', '']);
  };
  event('notification', { notification_type: 'question_asked' });
  assert.equal(w.live().projects.length, 1);
  const other = join(w.state, 'waits', 'vibe-close.AbCdEf');
  writeFileSync(other, 'v1');
  const at = Date.now() / 1000 - 28;
  utimesSync(other, at, at);
  event('pre_llm');
  assert.equal(w.live().projects.length, 0);
  // Waiting for that other close would have run its expiry cleanup.
  assert.ok(existsSync(other));
});

for (const id of ['claude', 'codex']) test(`${id} settings keep numbers outside the safe range intact`, t => {
  const w = world(t);
  const file = w.file(id);
  mkdirSync(id === 'claude' ? w.env.CLAUDE_CONFIG_DIR : w.env.CODEX_HOME);
  for (const token of ['1e400', '-1E+400', '1e-400', '1.23e-321']) {
    const raw = `{"nested":[{"n":${token}}]}`;
    writeFileSync(file, raw);
    assert.equal(w.run('connect', '--yes', '--' + id).status, 1, token);
    assert.equal(readFileSync(file, 'utf8'), raw);
  }
  const ok = '{"n":1.5e-2,"note":"1e400"}';
  writeFileSync(file, ok);
  assert.equal(w.run('connect', '--yes', '--' + id).status, 0);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).n, 0.015);
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(file, 'utf8'), ok);
});
