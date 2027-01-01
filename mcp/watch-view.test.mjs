import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { world } from './world.fixture.mjs';

test('watch checks the client once per draw for the list, title and bell', t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes', '--claude').status, 0);
  const folder = readdirSync(w.state).find(name => name.startsWith('settings-claude-')).split('-')[2].slice(0, 12);
  // An incomplete note with no start time must not match an absent process.
  writeFileSync(join(w.state, 'waits', 'claude-test.json'), JSON.stringify({
    client: 'claude', folder, project: 'Atlas', kind: 'question', pid: 12345, at: new Date().toISOString()
  }));
  // Run the CLI in isolation. The client appears on the next draw, but
  // would disappear if checked again during that same draw.
  const code = `
    import child from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    import { pathToFileURL } from 'node:url';
    let draw, reads = 0, tick = 0;
    globalThis.setInterval = fn => { draw = fn; };
    Date.now = () => tick * 5000;
    process.stdout.isTTY = true;
    child.execFileSync = () => {
      const stamp = 'Thu Jan 1 00:00:01 1970 ? S ';
      const self = process.pid + ' ' + stamp + 'node';
      return ++reads === 1 && tick ? self + '\\n12345 ' + stamp + 'claude' : self;
    };
    syncBuiltinESMExports();
    await import(pathToFileURL(process.argv[1]));
    for (tick = 1; tick <= 2; tick++) {
      console.error(reads);
      reads = 0;
      draw();
    }
    console.error(reads);
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code,
    join(import.meta.dirname, 'pelote.mjs'), 'waiting', '--watch', '--bell'],
    { env: { ...w.env, NO_COLOR: '1' }, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stderr.trim().split(/\s+/), ['1', '1', '1']);
  assert.match(result.stdout, /No news.*Needs your answer\s+Atlas.*\(1\) Pelote.*\x07$/s);
});
