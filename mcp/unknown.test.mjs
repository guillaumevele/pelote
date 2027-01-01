// A tool that changed what it reports: the agent is never held up, and its silence never looks calm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readdirSync, readFileSync, realpathSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { listening, unreadable } from './live.mjs';
import { world } from './world.fixture.mjs';

// The commands that connect wrote for one event, as they are.
function commands(w, id, event) {
  const text = readFileSync(w.file(id), 'utf8');
  if (id !== 'vibe') return JSON.parse(text).hooks[event].flatMap(group => group.hooks.map(hook => hook.command));
  return text.split('[[hooks]]').filter(row => row.includes(`type = "${event}"`)).map(row => JSON.parse(row.match(/^command = (".*")$/m)[1]));
}
function raw(w, id, event, input) {
  for (const command of commands(w, id, event)) {
    const { status, stdout, stderr } = spawnSync('/bin/sh', ['-c', command], { env: w.env, input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8' });
    assert.deepEqual([status, stdout, stderr], [0, '', '']);
  }
  w.settle();
}
const alone = id => ({ claude: null, codex: null, [id]: { claude: '2.1.358', codex: 'codex-cli 0.180.0', vibe: 'vibe 3.2.9', opencode: '1.16.2' }[id] });
const short = w => w.run('waiting', '--short').stdout;
const unread = /^An event of Claude Code cannot be read, so a wait may be missing\. .*update Pelote first\. Run: .*connect --claude$/m;

test('an event that cannot be read is said, and a later event does not make it look calm', t => {
  const w = world(t, alone('claude'));
  w.run('connect', '--yes');
  const home = realpathSync(w.state);
  const good = { session_id: 's1', cwd: w.project, hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } };
  const step = { session_id: 's1', cwd: w.project, hook_event_name: 'UserPromptSubmit' };
  for (const [why, event, shown] of [
    ['cut in the middle', '{"session_id":"s1","cwd":', false], ['empty', '', false], ['null', 'null', false],
    ['no session', { ...good, session_id: undefined, sessionId: 's1' }, true], ['another shape of session', { ...good, session_id: { id: 's1' } }, true],
    ['no folder', { ...good, cwd: undefined }, true], ['another shape of folder', { ...good, cwd: { path: w.project } }, true],
    ['no tool', { ...good, tool_name: undefined }, true], ['no name', { ...good, hook_event_name: undefined, event: 'PermissionRequest' }, true]
  ]) {
    raw(w, 'claude', 'UserPromptSubmit', step);
    assert.equal(short(w), '', 'calm before: ' + why);
    raw(w, 'claude', 'PermissionRequest', event);
    // Shown as well as it can be: a wait without its folder is better than none.
    assert.equal(short(w).trim(), (shown ? '1 approval, ' : '') + 'Claude Code not heard', why);
    // The agent goes on: that event is well known.
    raw(w, 'claude', 'UserPromptSubmit', step);
    assert.match(short(w), /Claude Code not heard/, why);
    const { stdout } = w.run('waiting');
    assert.match(stdout, unread, why);
    assert.deepEqual([listening(home)[0].state, unreadable(home)], ['heard', true], why);
    // A wait that can be read, or a new receiver, ends the doubt.
    if (why === 'null') w.run('connect', '--yes');
    else raw(w, 'claude', 'PermissionRequest', good);
    assert.doesNotMatch(short(w), /not heard/, why);
    for (const name of readdirSync(join(w.state, 'waits'))) unlinkSync(join(w.state, 'waits', name));
    if (why === 'null') raw(w, 'claude', 'UserPromptSubmit', step);
  }
  raw(w, 'claude', 'PermissionRequest', '');
  assert.match(w.run('disconnect').stdout, /back as they were/);
  assert.ok(!existsSync(w.state));
});

test('an event that ends something, without its session, is said too', t => {
  for (const id of ['claude', 'codex', 'vibe']) {
    const w = world(t, alone(id)), event = id === 'vibe' ? 'pre_llm' : 'PostToolUse';
    w.run('connect', '--yes');
    raw(w, id, event, { session_id: 's1', cwd: w.project, hook_event_name: event, tool_name: 'x' });
    assert.equal(short(w), '', id);
    raw(w, id, event, { session: 's1', cwd: w.project, hook_event_name: event, tool_name: 'x' });
    assert.match(short(w), / not heard$/m, id);
  }
});

test('the last message of a turn in another shape does not pass for a finished turn', t => {
  const w = world(t, alone('codex'));
  w.run('connect', '--yes');
  const stop = { session_id: 's1', cwd: w.project, hook_event_name: 'Stop' };
  raw(w, 'codex', 'Stop', { ...stop, last_assistant_message: null });
  assert.equal(short(w), '');
  raw(w, 'codex', 'Stop', { ...stop, last_assistant_message: [{ type: 'text', text: 'Blue or green?' }] });
  assert.match(short(w), /Codex not heard/);
});

test('arguments of any shape are a wait like the others, and end with their call', t => {
  const w = world(t, alone('claude'));
  w.run('connect', '--yes');
  const deep = '['.repeat(20_000) + ']'.repeat(20_000);
  for (const [tool, input] of [['Bash', 'null'], ['Bash', '"ls"'], ['Bash', '[1]'], ['Bash', '{"command":{"run":"ls"}}'], ['AskUserQuestion', '{"questions":7}'], ['constructor', '{}'], ['Nested', deep],
    ['Large', JSON.stringify({ command: 'x'.repeat(5_000_000), next: { '"session_id"': 'other' } })]]) {
    const event = name => `{"session_id":"s1","cwd":${JSON.stringify(w.project)},"hook_event_name":"${name}","tool_name":"${tool}","tool_input":${input},"new_field":{"a":[null]}}`;
    raw(w, 'claude', 'PermissionRequest', event('PermissionRequest'));
    const [note] = readdirSync(join(w.state, 'waits')).map(name => JSON.parse(readFileSync(join(w.state, 'waits', name), 'utf8')));
    assert.equal(note?.kind, tool === 'AskUserQuestion' ? 'question' : 'approval', tool);
    raw(w, 'claude', 'PostToolUse', event('PostToolUse'));
    assert.equal(short(w), '', tool + ' ' + input.slice(0, 30));
  }
});

test('the plugin of OpenCode says an event that lost its session', async t => {
  const w = world(t, alone('opencode'));
  w.run('connect', '--yes');
  const { event } = await (await import(pathToFileURL(w.file('opencode')).href)).Pelote({ directory: w.project });
  const send = async (type, properties) => {
    assert.equal(event({ event: { type, properties } }), undefined);
    await new Promise(done => setTimeout(done, 1500));
    w.settle();
  };
  await send('session.created', {});
  assert.equal(short(w), '');
  await send('permission.asked', { id: 'p1', session: 'o1', permission: 'bash' });
  assert.match(short(w), /^1 approval, OpenCode not heard$/m);
});

test('an earlier wait that is noted late does not hide an event that could not be read since', t => {
  const w = world(t, alone('claude'));
  w.run('connect', '--yes');
  const good = { session_id: 's1', cwd: w.project, hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } };
  raw(w, 'claude', 'PermissionRequest', '{"session_id":"s2","cwd":');
  const [name] = readdirSync(w.state).filter(name => name.startsWith('unread-')), mark = join(w.state, name);
  // As if the receiver of another session had only now reached the disk, with an event from before.
  const later = new Date(Date.now() + 60_000);
  utimesSync(mark, later, later);
  raw(w, 'claude', 'PermissionRequest', good);
  assert.equal(short(w), '1 approval, Claude Code not heard\n');
  const earlier = new Date(Date.now() - 60_000);
  utimesSync(mark, earlier, earlier);
  raw(w, 'claude', 'PermissionRequest', good);
  assert.equal(short(w), '1 approval\n');
});

test('a wait that could not be noted, because its folder refused it, is said', { skip: process.getuid?.() === 0 && 'rights do not stop root' }, t => {
  const w = world(t, alone('claude')), waits = join(w.state, 'waits');
  w.run('connect', '--yes');
  const event = { session_id: 's1', cwd: w.project, hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } };
  raw(w, 'claude', 'PostToolUse', { ...event, hook_event_name: 'PostToolUse' });
  assert.equal(short(w), '');
  chmodSync(waits, 0o500);
  try { raw(w, 'claude', 'PermissionRequest', event); } finally { chmodSync(waits, 0o700); }
  assert.equal(short(w), 'Claude Code not heard\n');
  raw(w, 'claude', 'PermissionRequest', event);
  assert.equal(short(w), '1 approval\n');
});

test('a receiver that was stopped is not called a change of the tool', t => {
  const w = world(t, alone('claude'));
  w.run('connect', '--yes');
  const receiver = join(w.state, 'receive.mjs'), code = readFileSync(receiver, 'utf8');
  writeFileSync(receiver, 'process.kill(process.pid, "SIGKILL");');
  raw(w, 'claude', 'PermissionRequest', { session_id: 's1', cwd: w.project, hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } });
  writeFileSync(receiver, code);
  raw(w, 'claude', 'UserPromptSubmit', { session_id: 's1', cwd: w.project, hook_event_name: 'UserPromptSubmit' });
  const { stdout } = w.run('waiting');
  assert.match(stdout, /^An event of Claude Code was lost, so a wait may be missing\. .*Run: .*connect --claude$/m);
  assert.doesNotMatch(stdout, /cannot be read|may have changed/);
});

test('a request noted before the computer slept is still shown when it wakes', t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes', '--claude').status, 0);
  const folder = readdirSync(w.state).find(name => name.startsWith('settings-claude-')).slice(16, 28);
  const marker = 'claude-open.AAAAAA', file = join(w.state, 'waits', marker), then = new Date(Math.floor(Date.now() / 1000 - 3600) * 1000);  // A whole second: a file date may round the rest.
  writeFileSync(file, 's1\n\n');
  utimesSync(file, then, then);
  const { status, stderr } = spawnSync(process.execPath, [join(w.state, 'receive.mjs'), w.state, 'claude', 'open', marker, 'quiet', folder], { env: w.env, encoding: 'utf8',
    input: JSON.stringify({ session_id: 's1', cwd: w.project, hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } }) });
  assert.equal(status, 0, stderr);
  const waits = readdirSync(join(w.state, 'waits')).filter(name => name.endsWith('.json')).map(name => JSON.parse(readFileSync(join(w.state, 'waits', name), 'utf8')));
  assert.deepEqual(waits.map(({ kind, at }) => [kind, at]), [['approval', then.toISOString()]]);
});
