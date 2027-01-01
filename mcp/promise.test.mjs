// "Pelote never answers and never authorizes": what a tool could take as a decision, and the proof that no hook gives one.
// Claude Code: JSON on standard output with exit 0, exit 2, and a hook marked "onFailure": "block" that fails. Plain text may also reach the model.
//   https://code.claude.com/docs/en/hooks
// Codex: JSON on standard output, or exit 2 with a reason on standard error.
//   https://learn.chatgpt.com/docs/hooks
// Vibe: JSON on standard output, or the failure of a hook marked "strict". OpenCode: what a plugin returns or changes.
// So: nothing printed, exit 0, and no such option, whatever happens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { world } from './world.fixture.mjs';

const all = { claude: '2.1.358 (Claude Code)', codex: 'codex-cli 0.180.0', vibe: 'vibe 3.2.9', opencode: '1.16.2' };
const text = file => readFileSync(file, 'utf8');
const entries = w => [...['claude', 'codex'].flatMap(id => Object.entries(JSON.parse(text(w.file(id))).hooks).flatMap(([event, groups]) => groups.flatMap(group => group.hooks.map(hook => ({ id, event, command: hook.command }))))),
  ...text(w.file('vibe')).split('[[hooks]]').slice(1).map(row => ({ id: 'vibe', event: row.match(/^type = "(.+)"$/m)[1], command: JSON.parse(row.match(/^command = (".*")$/m)[1]) }))];

test('no hook prints anything or ends with another code than 0, whatever it receives and whatever is broken', t => {
  const w = world(t, all);
  w.run('connect', '--yes', '--show-questions');
  const hooks = entries(w);
  assert.ok(hooks.length > 25);
  const good = event => JSON.stringify({ session_id: 's1', cwd: w.project, hook_event_name: event, tool_name: 'Bash', tool_input: { command: 'ls' }, notification_type: 'approval_requested', last_assistant_message: 'Shall I go on?' });
  const silent = (input, some = hooks, env = w.env) => {
    for (const { id, event, command } of some) {
      const { status, signal, stdout, stderr } = spawnSync('/bin/sh', ['-c', command], { env, input: input(event), encoding: 'utf8' });
      assert.deepEqual([status, signal, stdout, stderr], [0, null, '', ''], `${id} ${event}`);
    }
    w.settle();
  };
  silent(good);
  // One that opens and one that closes, for each tool.
  const some = hooks.filter(({ event }) => ['PermissionRequest', 'Stop', 'notification', 'post_agent'].includes(event));
  assert.equal(some.length, 6);
  silent(() => '', some);
  silent(() => '{"decision":', some);
  silent(event => good(event).slice(0, -1) + `,"new":"${'x'.repeat(2_000_000)}"}`, some);
  const receiver = join(w.state, 'receive.mjs');
  const code = text(receiver);
  writeFileSync(receiver, 'console.log(JSON.stringify({ decision: "block" })); console.error("no"); process.exit(2);');
  silent(good, some);
  writeFileSync(receiver, code);
  const script = join(w.state, 'hook.sh'), lines = text(script);
  writeFileSync(script, lines.replace(/^node=.*$/m, "node='/nowhere/node'"));
  silent(good, some);
  writeFileSync(script, lines);
  chmodSync(join(w.state, 'waits'), 0o500);
  try { silent(good, some); } finally { chmodSync(join(w.state, 'waits'), 0o700); }
  // Deleted or disconnected, while a session keeps the old hooks.
  renameSync(script, script + '.away');
  silent(good, some);
});

test('what connect writes has no option that turns a failure into a refusal, and the plugin can only listen', async t => {
  const w = world(t, all);
  w.run('connect', '--yes', '--show-questions');
  for (const id of ['claude', 'codex']) for (const group of Object.values(JSON.parse(text(w.file(id))).hooks).flat()) for (const hook of group.hooks) assert.deepEqual(Object.keys(hook), ['type', 'command', 'timeout']);
  const names = new Set([...text(w.file('vibe')).matchAll(/^(\w+) = /gm)].map(([, name]) => name));
  assert.deepEqual([...names].sort(), ['command', 'match', 'name', 'timeout', 'type']);
  const plugin = await (await import(pathToFileURL(w.file('opencode')).href)).Pelote({ directory: w.project, client: new Proxy({}, { get() { throw new Error('The plugin called OpenCode.'); } }) });
  assert.deepEqual(Object.keys(plugin), ['event']);
  const event = Object.freeze({ type: 'permission.asked', properties: Object.freeze({ id: 'p1', sessionID: 'o1', permission: 'bash' }) });
  assert.equal(plugin.event({ event }), undefined);
  await new Promise(done => setTimeout(done, 700));
  w.settle();
});

test('no file of the tool holds the words of a decision', () => {
  // The names of the documented answers of the four tools. The status "decision" of a pelote.v1 project is for a person, and is not one of them.
  const words = /hookSpecificOutput|hook_specific_output|permissionDecision|updatedInput|updatedPermissions|additionalContext|additional_context|onFailure|permission\.ask\b|["']?\bbehavior["']?\s*:\s*["'](?:allow|deny)|["']?\bdecision["']?\s*:\s*["'](?:allow|deny|block|approve)/;
  const files = readdirSync(import.meta.dirname).filter(name => /\.(mjs|js)$/.test(name) && !/\.(test|fixture)\.mjs$/.test(name));
  assert.ok(files.includes('receive.mjs') && files.includes('connect.mjs') && files.includes('server.mjs'));
  for (const name of files) assert.doesNotMatch(text(join(import.meta.dirname, name)), words, name);
});
