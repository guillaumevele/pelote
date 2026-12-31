import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readdirSync, readFileSync, renameSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { world } from './world.fixture.mjs';

test('same clock tick: a late Stop only clears the request that came before it', t => {
  const w = world(t, { claude: null });
  assert.equal(w.run('connect', '--yes').status, 0);
  const event = { tool_name: 'Bash', tool_input: { command: 'pwd' } };
  const open = () => w.live().projects.flatMap(p => p.agents).length;
  w.fire('codex', 'PermissionRequest', event);
  assert.equal(open(), 1);
  // Pause only the receivers. Both real shell hooks still return immediately.
  const gate = join(w.root, 'go');
  const wrapper = join(w.root, 'delayed-node');
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  const hook = join(w.state, 'hook.sh');
  writeFileSync(wrapper, `#!/bin/sh
for i in 1 2 3 4 5 6 7 8 9 10; do [ -f ${quote(gate)} ] && break; sleep 0.1; done
exec ${quote(process.execPath)} "$@"
`, { mode: 0o755 });
  writeFileSync(hook, readFileSync(hook, 'utf8').replace(/^node=.*$/m, () => 'node=' + quote(wrapper)));
  const waits = join(w.state, 'waits');
  const release = () => {
    const markers = readdirSync(waits).filter(name => /^codex-(open|close)\./.test(name));
    assert.equal(markers.length, 2);
    const at = Date.now() / 1000;
    for (const name of markers) utimesSync(join(waits, name), at, at);
    writeFileSync(gate, '');
    w.settle();
  };
  w.fire('codex', 'Stop', {}, false);
  w.fire('codex', 'PermissionRequest', event, false);
  release();
  assert.equal(open(), 1);
  w.fire('codex', 'Stop');
  assert.equal(open(), 0);

  unlinkSync(gate);
  w.fire('codex', 'PermissionRequest', event, false);
  w.fire('codex', 'Stop', {}, false);
  release();
  assert.equal(open(), 0);
});

test('Stop sees an opening published while the closing shell was starting', t => {
  const w = world(t, { claude: null });
  assert.equal(w.run('connect', '--yes').status, 0);
  const event = { tool_name: 'Bash', tool_input: { command: 'pwd' } };
  w.fire('codex', 'PermissionRequest', event);
  const hook = join(w.state, 'hook.sh');
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  const wrapper = join(w.root, 'delayed-open');
  writeFileSync(wrapper, `#!/bin/sh
if [ "$4" = open ]; then sleep 0.6; fi
exec ${quote(process.execPath)} "$@"
`, { mode: 0o755 });
  writeFileSync(hook, readFileSync(hook, 'utf8').replace(/^node=.*$/m, () => 'node=' + quote(wrapper)));
  const waits = join(w.state, 'waits');
  w.fire('codex', 'PermissionRequest', event, false);
  const marker = readdirSync(waits).find(name => name.startsWith('codex-open.'));
  // Recreate the hand-off between listing predecessors and creating the
  // closing marker. The opening exists by the time the close is published.
  renameSync(join(waits, marker), join(waits, 'publishing'));
  writeFileSync(join(w.root, 'bin', 'mktemp'), `#!/bin/sh
mv publishing ${quote(marker)} || exit 1
exec /usr/bin/mktemp "$@"
`, { mode: 0o755 });
  w.fire('codex', 'Stop');
  assert.equal(w.live().projects.length, 0);
});

test('a notification cannot wait for an opening that follows the end of its turn', t => {
  const w = world(t, { codex: null });
  assert.equal(w.run('connect', '--yes', '--claude').status, 0);
  const hook = join(w.state, 'hook.sh');
  const waits = join(w.state, 'waits');
  const gate = join(w.root, 'ready');
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  const wrapper = join(w.root, 'paused');
  writeFileSync(wrapper, `#!/bin/sh
for i in 1 2 3 4 5 6 7 8 9 10; do [ -f ${quote(gate)} ] && break; sleep 0.1; done
exec ${quote(process.execPath)} "$@"
`, { mode: 0o755 });
  writeFileSync(hook, readFileSync(hook, 'utf8').replace(/^node=.*$/m, () => 'node=' + quote(wrapper)));
  writeFileSync(join(w.root, 'bin', 'mktemp'), `#!/bin/sh
case "$1" in
  *close*) name=claude-close.mmmmmm;;
  # The end of a turn may add a line, so its marker is an opening too.
  *) for name in claude-open.zzzzzz claude-open.mmmmmm claude-open.aaaaaa; do [ -e "$name" ] || break; done;;
esac
: > "$name" && echo "$name"
`, { mode: 0o755 });
  w.fire('claude', 'Notification', { notification_type: 'permission_prompt' }, false);
  w.fire('claude', 'Stop', {}, false);
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion' }, false);
  const markers = readdirSync(waits);
  assert.equal(markers.length, 3);
  const at = Date.now() / 1000;
  for (const name of markers) utimesSync(join(waits, name), at, at);
  writeFileSync(gate, '');
  const start = Date.now();
  w.settle();
  assert.ok(Date.now() - start < 15_000, 'the receivers waited for a stale marker timeout');
  assert.match(w.run('waiting').stdout, /Answer a question in Claude Code/);
});
