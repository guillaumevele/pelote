// What LIMITS.md promises to another program that watches the folder of the waits: one file for each, with a name that holds until the wait ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { world } from './world.fixture.mjs';

const mark = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
const shell = (command, session_id) => ({ session_id, tool_name: 'Bash', tool_input: { command } });
const waiting = w => readdirSync(join(w.state, 'waits')).filter(name => name.endsWith('.json') && !name.endsWith('-turn.json')).sort();
const only = (now, before) => { const added = now.filter(name => !before.includes(name)); assert.equal(added.length, 1); return added[0]; };

for (const client of ['claude', 'codex']) for (const [where, second] of [['two sessions', 's2'], ['one session', 's1']]) {
  test(`${client}: with two requests open in ${where}, the file that goes away says which one ended`, t => {
    const w = world(t);
    w.run('connect', '--yes');
    w.fire(client, 'PermissionRequest', shell('make one', 's1'));
    const one = only(waiting(w), []);
    w.fire(client, 'PermissionRequest', shell('make two', second));
    const two = only(waiting(w), [one]);
    // The name: the tool, then fingerprints of the session, of the helper and of the request.
    for (const [name, id] of [[one, 's1'], [two, second]]) {
      const text = readFileSync(join(w.state, 'waits', name), 'utf8'), note = JSON.parse(text), [tool, session, helper, request] = name.slice(0, -5).split('-');
      assert.deepEqual([tool, note.client, note.kind], [client, client, 'approval']);
      assert.equal(session, mark(note.folder + '\n' + id));
      assert.equal(helper, mark(''));
      assert.match(request, /^[0-9a-f]{12}$/);
      assert.doesNotMatch(text, /make (one|two)/);
    }
    assert.notEqual(one.split('-')[3], two.split('-')[3]);
    // The second one ends first: the other file keeps its name.
    w.fire(client, 'PostToolUse', shell('make two', second));
    assert.deepEqual(waiting(w), [one]);
    w.fire(client, 'PostToolUse', shell('make one', 's1'));
    assert.deepEqual(waiting(w), []);
  });
}

test('the same request again, after the first one ended, has the same name: only the date tells them apart', t => {
  const w = world(t), read = name => JSON.parse(readFileSync(join(w.state, 'waits', name), 'utf8')).at;
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', shell('make one', 's1'));
  const [first] = waiting(w), at = read(first);
  w.fire('claude', 'PostToolUse', shell('make one', 's1'));
  w.fire('claude', 'PermissionRequest', shell('make one', 's1'));
  assert.deepEqual(waiting(w), [first]);
  assert.notEqual(read(first), at);
});
