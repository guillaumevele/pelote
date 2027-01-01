// What a hook costs the agent, and what it must never do to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { world } from './world.fixture.mjs';

test('many ended sessions do not slow every step of the agent', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  w.fire('claude', 'Stop', { last_assistant_message: 'Shall I go on?' });
  const notes = () => readdirSync(join(w.state, 'waits')).filter(name => name.endsWith('-turn.json'));
  const [note] = notes(), text = readFileSync(join(w.state, 'waits', note), 'utf8');
  for (let i = 0; i < 30; i++) {
    const other = i.toString(16).padStart(12, '0');
    writeFileSync(join(w.state, 'waits', `claude-${other}-${other}-turn.json`), text.replace('"session":"s1"', `"session":"other ${i}"`));
  }
  // Counts the searches: a time in milliseconds depends on the computer. Written in the script itself, whatever PATH it uses.
  const count = join(w.root, 'count'), counter = join(w.root, 'counter'), hook = join(w.state, 'hook.sh');
  const quoted = path => `'${path.replaceAll("'", "'\\''")}'`;
  writeFileSync(counter, `#!/bin/sh\necho one >>${quoted(count)}\nexec grep "$@"\n`, { mode: 0o755 });
  writeFileSync(hook, readFileSync(hook, 'utf8').replaceAll(' grep -', () => ` ${quoted(counter)} -`));
  const searches = () => { const n = existsSync(count) ? readFileSync(count, 'utf8').split('\n').length - 1 : 0; writeFileSync(count, ''); return n; };
  w.fire('claude', 'PostToolUse', { session_id: 'yet another' });
  assert.ok(searches() <= 1, 'one search for all the ended turns');
  assert.equal(notes().length, 31);
  // The session that goes on still ends its own note, and no other.
  w.fire('claude', 'UserPromptSubmit');
  assert.equal(searches(), 1);
  assert.ok(!notes().includes(note) && notes().length === 30);
});

test('the script of the hooks can be read by the person, whoever ran connect', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  // Left by "sudo pelote connect" with the rights 700, it would end every hook with the code 2 on Debian and Ubuntu, and 2 blocks the tool.
  assert.equal(statSync(join(w.state, 'hook.sh')).mode & 0o044, 0o044);
  assert.equal(statSync(w.state).mode & 0o077, 0, 'the folder around it stays private');
});
