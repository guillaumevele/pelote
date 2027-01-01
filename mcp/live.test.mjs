import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createPeloteServer } from './server.mjs';
import { world } from './world.fixture.mjs';
import { decodeSnapshot } from './contract.mjs';
import { doubt, fit, newCalls, readWaits, isDone } from './live.mjs';

const secret = 'EXEMPLE_CONFIDENTIEL_FICTIF';

async function projects(w, t, filters = {}) {
  const [near, far] = InMemoryTransport.createLinkedPair();
  const server = createPeloteServer({ load: w.live });
  const client = new Client({ name: 'test-live', version: '1.0.0' });
  await server.connect(far);
  await client.connect(near);
  const result = await client.callTool({ name: 'pelote_list_projects', arguments: filters });
  await client.close();
  assert.ok(!result.isError);
  assert.equal(result.structuredContent.source, 'local');
  return result.structuredContent.projects;
}

const question = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: secret + ' ?', header: 'H', options: [] }] } };
const command = { tool_name: 'Bash', tool_input: { command: 'echo ' + secret, description: 'why' } };

// The note of an ended turn is not a wait.
const ended = name => name.endsWith('-turn.json');

test('a question from Claude Code becomes a decision, then leaves once answered', async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  assert.deepEqual(await projects(w, t), []);
  w.fire('claude', 'PermissionRequest', question);
  const [row] = await projects(w, t, { status: 'decision' });
  assert.equal(row.name, 'Atlas');
  assert.match(row.next, /Claude Code/);
  // The answered call carries the answers: its input is no longer the one of the request.
  w.fire('claude', 'PostToolUse', { ...question, tool_input: { ...question.tool_input, answers: { a: 'b' } } });
  assert.deepEqual(await projects(w, t), []);
});

test('an approval is not a decision, and no command or question is stored', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('codex', 'PermissionRequest', command);
  w.fire('claude', 'PermissionRequest', question);
  const data = w.live();
  decodeSnapshot(data);
  assert.equal(data.projects.length, 1);
  assert.equal(data.projects[0].agents.length, 2);
  for (const name of readdirSync(join(w.state, 'waits'))) {
    const file = join(w.state, 'waits', name);
    assert.ok(!readFileSync(file, 'utf8').includes(secret));
    assert.ok(!readFileSync(file, 'utf8').includes(w.root));
    assert.equal(lstatSync(file).mode & 0o077, 0);
  }
  w.fire('claude', 'Stop');
  const [row] = await projects(w, t);
  assert.equal(row.status, 'active');
  assert.match(row.next, /Approve or refuse/);
  // Codex adds a reason to the request that the finished call does not have.
  w.fire('codex', 'PostToolUse', { tool_name: 'Bash', tool_input: { command: command.tool_input.command } });
  assert.deepEqual(await projects(w, t), []);
});

test('a question from Codex is a tool call of its own', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  const ask = { tool_name: 'request_user_input', tool_input: { questions: [{ id: 'q', question: secret }] } };
  w.fire('codex', 'PreToolUse', command);
  assert.deepEqual(await projects(w, t), []);
  w.fire('codex', 'PreToolUse', ask);
  const [row] = await projects(w, t, { status: 'decision' });
  assert.equal(row.next, 'Answer a question in Codex.');
  w.fire('codex', 'PostToolUse', ask);
  assert.deepEqual(await projects(w, t), []);
});

test('the server without options moves from the sample to your agents once connected', async t => {
  const w = world(t);
  const client = new Client({ name: 'test-live', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath,
    args: [join(import.meta.dirname, 'server.mjs')], env: w.env }));
  const source = async () => (await client.callTool({ name: 'pelote_list_projects', arguments: {} })).structuredContent.source;
  try {
    assert.equal(await source(), 'demo');
    w.run('connect', '--yes');
    assert.equal(await source(), 'local');
    chmodSync(w.state, 0o000);
    let answer;
    try { answer = await client.callTool({ name: 'pelote_list_projects', arguments: {} }); } finally { chmodSync(w.state, 0o700); }
    const { isError, content: [{ text }] } = answer;
    assert.equal(isError, true);
    assert.match(text, /cannot read its notes[^\n]*node pelote.mjs waiting/);
    w.run('disconnect');
    assert.equal(await source(), 'demo');
  } finally { await client.close(); }
});

test('the text of a question is shown only when asked for', t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', question);
  w.fire('codex', 'PermissionRequest', { ...command, session_id: 's2' });
  assert.match(w.live().projects[0].next, new RegExp(secret));
  assert.ok(!JSON.stringify(w.live()).includes('echo'));
});

test('another call, session or agent does not close a wait; refusals and endings do', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const open = () => w.live().projects.flatMap(p => p.agents).length;
  w.fire('claude', 'PermissionRequest', command);
  w.fire('claude', 'PostToolUse', { tool_name: 'Read', tool_input: { file_path: 'a' } });
  w.fire('claude', 'Stop', { session_id: 'other' });
  assert.equal(open(), 1);
  w.fire('claude', 'PermissionRequest', { ...command, agent_id: 'helper' });
  assert.equal(open(), 2);
  // A refusal has no event of its own: the end of the batch closes it.
  w.fire('claude', 'PostToolBatch');
  assert.equal(open(), 1);
  w.fire('claude', 'Stop');
  assert.equal(open(), 1);
  w.fire('claude', 'SubagentStop', { agent_id: 'helper' });
  assert.equal(open(), 0);
  for (const event of ['Interrupt', 'UserPromptSubmit', 'SessionEnd']) {
    w.fire('claude', 'PermissionRequest', command);
    w.fire('codex', 'PermissionRequest', command);
    assert.equal(open(), 2);
    w.fire('claude', event);
    w.fire('codex', event);
    assert.equal(open(), 0, event);
  }
});

test('a slow computer never delays the client, and events keep their order', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const hook = join(w.state, 'hook.sh');
  const slow = join(w.root, 'slow-node');
  writeFileSync(slow, `#!/bin/sh\nsleep 1\nexec '${process.execPath}' "$@"\n`, { mode: 0o755 });
  writeFileSync(hook, readFileSync(hook, 'utf8').replace(/^node=.*$/m, `node='${slow.replaceAll("'", "'\\''")}'`));
  const open = () => w.live().projects.flatMap(p => p.agents).length;
  const start = Date.now();
  w.fire('codex', 'PermissionRequest', command, false);
  assert.ok(Date.now() - start < 1000, 'the hook waited for the receiver');
  // Answered before the request was even written down.
  w.fire('codex', 'PostToolUse', command, false);
  w.settle();
  assert.equal(open(), 0);
  // The end of a turn, then a new request: the late end must not hide it.
  w.fire('codex', 'PermissionRequest', command);
  w.fire('codex', 'Stop', {}, false);
  w.fire('codex', 'PermissionRequest', command, false);
  w.settle();
  assert.equal(open(), 1);
});

test('a wait never closed says "no news", a live client keeps it waiting for as long as it takes', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', question);
  const file = join(w.state, 'waits', readdirSync(join(w.state, 'waits'))[0]);
  const wait = JSON.parse(readFileSync(file, 'utf8'));
  const status = change => {
    writeFileSync(file, JSON.stringify({ ...wait, ...change }));
    return w.live().projects[0]?.status;
  };
  const old = new Date(Date.now() - 5 * 3_600_000).toISOString();
  const started = execFileSync('/bin/ps', ['-o', 'lstart=', '-p', String(process.pid)],
    { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' } }).trim().replace(/\s+/g, ' ');
  assert.equal(status({ pid: null }), 'decision');
  assert.equal(status({ pid: null, at: old }), 'idle');
  assert.match(w.live().projects[0].phase, /No news since/);
  assert.equal(status({ pid: process.pid, started, at: old }), 'decision');
  // The same number given to another process is not the same client.
  assert.equal(status({ pid: process.pid, started: 'other' }), 'idle');
  writeFileSync(file, '{');
  assert.deepEqual(w.live().projects, []);
});

test('terminal hints distinguish two verified clients in one project without changing quiet', t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes', '--claude').status, 0);
  w.fire('claude', 'PermissionRequest', question);
  const waits = join(w.state, 'waits');
  const file = join(waits, readdirSync(waits)[0]);
  const started = 'Thu Jan 1 00:00:01 1970';
  const first = { ...JSON.parse(readFileSync(file, 'utf8')), pid: process.pid + 1, started, process: 'claude' };
  const second = { ...first, pid: process.pid + 2, at: new Date(Date.parse(first.at) + 1).toISOString() };
  const ps = join(w.root, 'ps');
  const read = (tty = 'ttys001', start = started, name = 'claude') => {
    writeFileSync(ps, `#!/bin/sh
echo '${process.pid} ${started} ? R node'
echo '${first.pid} ${started} pts/3 S+ claude'
echo '${second.pid} ${start} ${tty} S+ ${name}'
`, { mode: 0o755 });
    return readWaits(w.state, ps).map(row => [row.terminal, row.quiet]);
  };
  writeFileSync(file, JSON.stringify(first));
  // The other session may still be open even when only one needs an answer.
  assert.deepEqual(read(), [['pts/3', false]]);
  writeFileSync(file, JSON.stringify({ ...first, terminal: 'pts/99' }));
  assert.deepEqual(read(), [['pts/3', false]]);
  assert.deepEqual(readWaits(w.state, join(w.root, 'no-ps')).map(row => row.terminal), [undefined]);
  writeFileSync(file, JSON.stringify(first));
  const hidden = [[undefined, false], [undefined, false]];
  const other = join(waits, 'second.json');
  writeFileSync(other, JSON.stringify({ ...second, place: '123456789abc' }));
  assert.deepEqual(read('pts/3'), [['pts/3', false], ['pts/3', false]]);
  writeFileSync(other, JSON.stringify({ ...second, pid: first.pid }));
  assert.deepEqual(read(), [['pts/3', false], ['pts/3', false]]);
  writeFileSync(other, JSON.stringify(second));
  assert.deepEqual(read(), [['pts/3', false], ['ttys001', false]]);
  for (const tty of ['?', '??', 'pts/3', 'made-up']) assert.deepEqual(read(tty), hidden, tty);
  assert.deepEqual(read('ttys001', 'Thu Jan 1 00:00:02 1970'), hidden);
  assert.deepEqual(read('ttys001', started, 'other'), hidden);
  assert.deepEqual(read('ttys001', 'Thu Jan 1 00:00:02 1970', 'other'), [['pts/3', false], [undefined, true]]);
  writeFileSync(join(waits, 'third.json'), JSON.stringify({ ...first, at: new Date(Date.parse(first.at) + 2).toISOString() }));
  assert.deepEqual(read(), [['pts/3', false], ['ttys001', false], ['pts/3', false]]);
});

test('indistinguishable waits warn once and the warning clears with the second wait', t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  w.fire('claude', 'PermissionRequest', question);
  const dir = join(w.state, 'waits');
  const first = join(dir, readdirSync(dir)[0]);
  const record = { ...JSON.parse(readFileSync(first, 'utf8')), pid: null, started: null };
  writeFileSync(first, JSON.stringify(record));
  const warning = /Some waits look alike/g;
  assert.doesNotMatch(w.run('waiting').stdout, warning);
  const next = join(dir, 'other.json');
  writeFileSync(next, JSON.stringify({ ...record, place: 'a-different-folder' }));
  assert.doesNotMatch(w.run('waiting').stdout, warning);
  writeFileSync(next, JSON.stringify(record));
  assert.equal(w.run('waiting').stdout.match(warning)?.length, 1);
  assert.doesNotMatch(w.run('waiting', '--json').stdout, warning);
  // One process may serve several requests.
  const started = execFileSync('/bin/ps', ['-o', 'lstart=', '-p', String(process.pid)],
    { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' } }).trim().split(/\s+/).join(' ');
  for (const path of [first, next]) writeFileSync(path, JSON.stringify({ ...record, pid: process.pid, started }));
  assert.equal(w.run('waiting').stdout.match(warning)?.length, 1);
  unlinkSync(next);
  assert.doesNotMatch(w.run('waiting').stdout, warning);
});

test('the terminal view separates answers from approvals and says who was never heard', t => {
  const w = world(t);
  assert.match(w.run('waiting').stdout, /pelote\.mjs connect/);
  w.run('connect', '--yes');
  assert.match(w.run('waiting').stdout, /Codex[^\n]*\/hooks/);
  w.fire('claude', 'PermissionRequest', question);
  w.fire('codex', 'PermissionRequest', command);
  const { stdout } = w.run('waiting');
  assert.match(stdout, /Needs your answer[\s\S]*Atlas[\s\S]*Needs an approval[\s\S]*Codex/);
  assert.ok(!stdout.includes('/hooks'));
  assert.equal(decodeSnapshot(w.run('waiting', '--json').stdout.trim()).projects.length, 1);
});

test('an interrupted helper leaves no false request behind', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const status = () => w.live().projects[0]?.status;
  for (const name of ['claude', 'codex']) {
    w.fire(name, 'PermissionRequest', { ...command, agent_id: 'helper' });
    assert.equal(status(), 'active');
    // It may have been stopped with the turn, or still be asking in the background: do not claim either.
    w.fire(name, 'Interrupt');
    assert.equal(status(), 'idle');
    assert.match(w.live().projects[0].next, /^Check /);
    w.fire(name, 'SessionEnd');
    assert.equal(status(), undefined);
  }
  w.fire('claude', 'PermissionRequest', { ...command, agent_id: 'helper' });
  w.fire('claude', 'Stop', { background_tasks: [{ id: '1', type: 'subagent', status: 'running' }] });
  assert.equal(status(), 'active');
  w.fire('claude', 'Stop', { background_tasks: [{ id: '2', type: 'shell', status: 'running' }] });
  assert.equal(status(), undefined);
});

test('a call that ends with its arguments in another order is the same call', t => {
  const w = world(t);
  w.run('connect', '--yes');
  for (const client of ['claude', 'codex']) {
    w.fire(client, 'PermissionRequest', { tool_name: 'mcp__x__y', tool_input: { a: 1, b: { c: 2, d: [{ e: 3, f: 4 }] } } });
    assert.equal(w.run('waiting', '--short').stdout.includes('1 approval'), true);
    w.fire(client, 'PostToolUse', { tool_name: 'mcp__x__y', tool_input: { b: { d: [{ f: 4, e: 3 }], c: 2 }, a: 1 } });
    assert.equal(w.run('waiting', '--short').stdout.includes('approval'), false);
  }
});

test('a project waits since its oldest open wait, not since the question that came last', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', command);
  const before = w.live().projects[0].phase;
  w.fire('codex', 'PreToolUse', { tool_name: 'request_user_input', tool_input: { questions: [{ id: 'q', question: 'x' }] } });
  assert.equal(w.live().projects[0].status, 'decision');
  assert.equal(w.live().projects[0].phase, before);
});

test('an event that could not be noted does not pass for silence', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  const calm = () => w.run('waiting', '--short').stdout;
  w.fire('claude', 'UserPromptSubmit');
  assert.equal(calm(), '');
  const mktemp = join(w.root, 'bin', 'mktemp');  // What a full disk does. The hook takes the one of the system first, except here.
  writeFileSync(mktemp, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const hook = join(w.state, 'hook.sh'), script = readFileSync(hook, 'utf8');
  writeFileSync(hook, script.replace('\nPATH=', '\nPATH=$folders:'));
  assert.notEqual(readFileSync(hook, 'utf8'), script);
  w.fire('claude', 'PermissionRequest', command);
  assert.match(calm(), /Claude Code not heard/);
  unlinkSync(mktemp);
  writeFileSync(hook, script);
  w.fire('claude', 'UserPromptSubmit');
  assert.equal(calm(), '');
  const receiver = join(w.state, 'receive.mjs'), good = readFileSync(receiver);
  writeFileSync(receiver, 'throw 1');
  w.fire('claude', 'PermissionRequest', command);
  assert.match(calm(), /Claude Code not heard/);
  writeFileSync(receiver, good);
  w.fire('claude', 'PermissionRequest', command);
  assert.equal(calm().trim(), '1 approval');
});

test('a long question is never cut in the middle of an emoji', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'a'.repeat(198) + '\u{1F9F6}'.repeat(9) }] } });
  const { next } = w.live().projects[0];
  assert.ok(next.isWellFormed());
  assert.ok(next.endsWith('a\u{1F9F6}…'));
});

test('two projects of the same name are told apart, and one alone keeps its plain name', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  const other = join(w.root, 'perso', 'Atlas');
  mkdirSync(join(other, '.git'), { recursive: true });
  w.fire('claude', 'PermissionRequest', command);
  const [{ id, name }] = w.live().projects;
  assert.equal(name, 'Atlas');
  w.fire('claude', 'PermissionRequest', { ...command, session_id: 's2', cwd: other });
  const { projects } = decodeSnapshot(w.live());
  assert.equal(new Set(projects.map(p => p.name)).size, 2);
  for (const p of projects) assert.equal(p.name, `Atlas (${p.id.split('-')[1].slice(0, 4)})`);
  assert.ok(projects.some(p => p.id === id));  // The identifier does not change.
  for (const p of projects) assert.ok(w.run('waiting').stdout.includes(p.name));
});

test('a wait without news is still named beside one that is open', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', question);
  const waits = join(w.state, 'waits'), [name] = readdirSync(waits);
  const old = JSON.parse(readFileSync(join(waits, name), 'utf8'));
  writeFileSync(join(waits, name), JSON.stringify({ ...old, unsure: true }));
  w.fire('claude', 'PermissionRequest', { ...command, session_id: 's2' });
  assert.match(w.live().projects[0].next, /^Approve or refuse an action.*Check Claude Code: it stopped/);
});

test('two reads of the same file are two waits', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const open = () => w.live().projects.flatMap(p => p.agents).length;
  const part = offset => ({ tool_name: 'Read', tool_input: { file_path: '/o/f', offset } });
  w.fire('claude', 'PermissionRequest', part(1));
  w.fire('claude', 'PermissionRequest', part(900));
  assert.equal(open(), 2);
  w.fire('claude', 'PostToolUse', part(1));
  assert.equal(open(), 1);
});

test('a form of an MCP server and a prompt without its own event are seen too', async t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'Elicitation', { mcp_server_name: 'shop', mode: 'url', message: secret, url: 'https://example.com/' + secret });
  const [row] = await projects(w, t, { status: 'decision' });
  assert.equal(row?.next, 'Fill in a form in Claude Code.');
  assert.ok(!readdirSync(join(w.state, 'waits')).some(name => readFileSync(join(w.state, 'waits', name), 'utf8').includes(secret)));
  w.fire('claude', 'ElicitationResult', { mcp_server_name: 'shop', action: 'accept' });
  assert.deepEqual(await projects(w, t), []);

  const notice = { notification_type: 'permission_prompt', message: secret };
  w.fire('claude', 'Notification', { notification_type: 'idle_prompt' });
  assert.deepEqual(await projects(w, t), []);
  w.fire('claude', 'Notification', notice);
  assert.equal((await projects(w, t))[0].status, 'active');
  w.fire('claude', 'PostToolBatch');
  assert.deepEqual(await projects(w, t), []);
  // The same prompt already reported by its own event is not counted twice.
  w.fire('claude', 'PermissionRequest', command);
  w.fire('claude', 'Notification', notice);
  assert.equal(w.live().projects[0].agents.length, 1);
});

test('the client that asks is recognized, and its end is noticed', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  const waits = join(w.state, 'waits');
  for (const name of ['claude', 'codex']) {
    const hook = JSON.parse(readFileSync(w.file(name), 'utf8')).hooks.PermissionRequest[0].hooks[0].command;
    // A program with the name of the client, which runs the hook itself and stays open.
    const folder = join(w.root, name + '-program');
    mkdirSync(folder);
    symlinkSync('/bin/bash', join(folder, name));
    const input = join(folder, 'event.json');
    writeFileSync(input, JSON.stringify({ session_id: name, cwd: w.project, hook_event_name: 'PermissionRequest', ...command }));
    const child = spawn(join(folder, name), ['-c', '/bin/sh -c "$HOOK" <"$INPUT"; echo done; read -r line'],
      { env: { ...w.env, HOOK: hook, INPUT: input }, stdio: ['pipe', 'pipe', 'inherit'] });
    const ended = new Promise(done => child.on('exit', done));
    await new Promise(done => child.stdout.once('data', done));
    w.settle();
    const wait = JSON.parse(readFileSync(join(waits, readdirSync(waits).find(file => file.startsWith(name)))));
    const { status } = w.live().projects[0];
    child.stdin.end();
    await ended;
    assert.equal(wait.pid, child.pid);
    assert.equal(status, 'active');
    assert.equal(w.live().projects[0].status, 'idle');
  }
});

test('nobody is told "nothing" when Pelote cannot know', async t => {
  const w = world(t);
  const client = new Client({ name: 'test-live', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath,
    args: [join(import.meta.dirname, 'server.mjs'), '--live'], env: w.env }));
  const ask = () => client.callTool({ name: 'pelote_list_projects', arguments: {} });
  try {
    const before = await ask();
    assert.ok(before.isError);
    assert.match(before.content[0].text, /pelote\.mjs connect/);
    const json = w.run('waiting', '--json');
    assert.notEqual(json.status, 0);
    assert.equal(json.stdout, '');
    w.run('connect', '--yes');
    const silent = await ask();
    assert.deepEqual(silent.structuredContent.projects, []);
    assert.match(silent.content.map(c => c.text).join('\n'), /Claude Code has not reported since connect[\s\S]*Codex has not reported since connect/);
    assert.match(w.run('waiting', '--json').stderr, /has not reported since connect/);
    w.fire('claude', 'Stop');
    w.fire('codex', 'Stop');
    assert.equal((await ask()).content.length, 1);
    assert.match(client.getInstructions(), /plain text/);
    assert.match(client.getInstructions(), /pelote\.mjs connect/);
  } finally { await client.close(); }
  assert.match(w.run('waiting').stdout, /^Nothing reported\. Last heard: Claude Code just now, Codex just now\.$/m);
});

test('Pelote keeps listening after its own folder is moved', t => {
  const w = world(t);
  const copy = join(w.root, 'downloads');
  mkdirSync(copy);
  for (const name of readdirSync(import.meta.dirname)) {
    if (/^[a-z-]+\.mjs$/.test(name)) cpSync(join(import.meta.dirname, name), join(copy, name));
  }
  execFileSync(process.execPath, [join(copy, 'pelote.mjs'), 'connect', '--yes'], { env: w.env });
  renameSync(copy, copy + '-elsewhere');
  w.fire('claude', 'PermissionRequest', question);
  assert.equal(w.live().projects.length, 1);
  w.run('disconnect');
  assert.ok(!existsSync(w.state));
});

test('a network request stays until its whole batch ends, and is not hidden by an old wait', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const open = () => w.live().projects.flatMap(p => p.agents).filter(a => a.status === 'waiting').length;
  const notice = { notification_type: 'permission_prompt' };
  w.fire('claude', 'Notification', notice);
  // The notification does not say which call it is about: another one may end first.
  w.fire('claude', 'PostToolUse', command);
  assert.equal(open(), 1);
  w.fire('claude', 'PostToolBatch');
  assert.equal(open(), 0);
  w.fire('claude', 'PermissionRequest', { ...command, agent_id: 'helper' });
  w.fire('claude', 'Interrupt');
  assert.equal(open(), 0);
  w.fire('claude', 'Notification', notice);
  assert.equal(open(), 1);
});

test('two receivers never share a temporary file', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const waits = join(w.state, 'waits');
  w.fire('claude', 'PermissionRequest', command);
  const [name] = readdirSync(waits);
  w.fire('claude', 'Stop');
  // Another receiver is busy with the same wait.
  mkdirSync(join(waits, name + '.new'));
  w.fire('claude', 'PermissionRequest', command);
  assert.equal(w.live().projects.length, 1);
});

test('a project lists every open wait, not only the first', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', question);
  w.fire('codex', 'PermissionRequest', command);
  const [row] = await projects(w, t);
  assert.equal(row.status, 'decision');
  assert.match(row.next, /Answer a question in Claude Code\.[\s\S]*Approve or refuse an action in Codex\./);
});

test('an old question never hides or removes the next one', t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions');
  const ask = text => ({ tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: text }] } });
  const answered = text => ({ tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: text }], answers: { [text]: 'yes' } } });
  w.fire('claude', 'PermissionRequest', ask('A?'));
  w.fire('claude', 'PermissionRequest', ask('B?'));
  w.fire('claude', 'PostToolUse', answered('A?'));
  assert.match(w.live().projects[0].next, /B\?/);
  w.fire('claude', 'PostToolUse', answered('B?'));
  assert.deepEqual(w.live().projects, []);
  // The same question asked again: the older event comes last and changes nothing.
  const waits = join(w.state, 'waits');
  w.fire('claude', 'PermissionRequest', ask('C?'));
  const file = join(waits, readdirSync(waits)[0]);
  const noted = readFileSync(file, 'utf8');
  const [record] = readdirSync(w.state).filter(name => name.startsWith('settings-claude-'));
  const input = JSON.stringify({ session_id: 's1', cwd: join(w.project, 'src'), hook_event_name: 'PermissionRequest', ...ask('C?') });
  const marker = join(waits, 'claude-open.aaaaaa');
  writeFileSync(marker, 's1');
  utimesSync(marker, Date.now() / 1000 - 60, Date.now() / 1000 - 60);
  const late = spawnSync(process.execPath, [join(w.state, 'receive.mjs'), w.state, 'claude', 'open', 'claude-open.aaaaaa', 'text', record.slice(16, 28), String(process.pid)], { env: w.env, input });
  assert.equal(late.status, 0, String(late.stderr));
  unlinkSync(marker);
  assert.equal(readFileSync(file, 'utf8'), noted);
});

test('a hook that was killed does not slow the other sessions', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const waits = join(w.state, 'waits');
  const stuck = join(waits, 'claude-open.aaaaaa');
  writeFileSync(stuck, 'another-session');
  w.fire('claude', 'PermissionRequest', question, false);
  const ready = () => readdirSync(waits).some(name => name.endsWith('.json'));
  while (!ready()) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  const start = Date.now();
  w.fire('claude', 'PostToolUse', question, false);
  while (ready()) {
    assert.ok(Date.now() - start < 8000, 'the end of the wait was held back');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
  // Its own session forgets it after a while.
  const old = new Date(Date.now() - 60_000);
  writeFileSync(stuck, 's1');
  utimesSync(stuck, old, old);
  w.fire('claude', 'PermissionRequest', question, false);
  while (!ready()) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  w.fire('claude', 'PostToolUse', question);
  assert.ok(!existsSync(stuck));
  assert.deepEqual(w.live().projects, []);
});

test('a connection that stopped halfway is not a connection', t => {
  const w = world(t);
  w.run('connect', '--yes');
  for (const name of readdirSync(w.state)) if (name.startsWith('settings-')) renameSync(join(w.state, name), join(w.root, name));
  assert.match(w.run('waiting').stdout, /not connected yet/);
});

test('an identifier never passes from one project to another', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  const other = join(w.root, 'elsewhere', 'Atlas');
  mkdirSync(join(other, '.git'), { recursive: true });
  w.fire('claude', 'PermissionRequest', question);
  const [{ id }] = await projects(w, t);
  w.fire('claude', 'PermissionRequest', { ...question, cwd: other, session_id: 's2' });
  assert.ok((await projects(w, t)).some(row => row.id === id));
  w.fire('claude', 'SessionEnd');
  const left = await projects(w, t);
  assert.equal(left.length, 1);
  assert.notEqual(left[0].id, id);
});

test('a project opened through a link is the same project', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  symlinkSync(w.project, join(w.root, 'shortcut'));
  w.fire('claude', 'PermissionRequest', question);
  w.fire('codex', 'PermissionRequest', { ...command, cwd: join(w.root, 'shortcut', 'src') });
  const rows = await projects(w, t);
  assert.deepEqual(rows.map(row => row.name), ['Atlas']);
});

test('the end of a session leaves no half-written wait behind', t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', question);
  const waits = join(w.state, 'waits');
  const [name] = readdirSync(waits);
  // A receiver killed before it could rename its file.
  renameSync(join(waits, name), join(waits, name + '.new-99999'));
  w.fire('claude', 'PermissionRequest', { ...question, session_id: 's2' });
  w.fire('claude', 'SessionEnd');
  const left = readdirSync(waits);
  assert.equal(left.length, 1);
  assert.ok(!left[0].includes('.new-'));
});

test('Pelote says when it can no longer hear a client', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'UserPromptSubmit');
  w.fire('codex', 'UserPromptSubmit');
  assert.equal(w.run('waiting').stdout, 'Nothing reported. Last heard: Claude Code just now, Codex just now.\n\nConnected: Claude Code (~/claude), Codex (~/codex).\n');
  const kept = readFileSync(w.file('claude'), 'utf8');
  for (const [text, said, script = said] of [
    ['{"model":"opus"}', /Claude Code no longer has the Pelote hooks[^\n]* Run: [^\n]* connect --claude$/m, /no longer has the Pelote hooks[^\n]* Run connect again\./],
    [JSON.stringify({ ...JSON.parse(kept), disableAllHooks: true }), /Hooks are turned off in the settings of Claude Code/],
    ['{', /settings of Claude Code cannot be read/],
    [null, /settings of Claude Code moved since connect/]
  ]) {
    if (text === null) renameSync(w.file('claude'), w.file('claude') + '.away');
    else writeFileSync(w.file('claude'), text);
    assert.match(w.run('waiting').stdout, said);
    assert.match(w.run('waiting', '--json').stderr, script);
  }
  writeFileSync(w.file('claude'), kept);
  // New hooks have to be trusted again: what was heard before says nothing about them.
  w.run('connect', '--yes', '--show-questions');
  assert.match(w.run('waiting').stdout, /Codex has not reported since connect/);
});

test('a hook never exits with the code that blocks the client', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const { command } = JSON.parse(readFileSync(w.file('claude'), 'utf8')).hooks.UserPromptSubmit[0].hooks[0];
  chmodSync(w.state, 0o500);
  try {
  for (const sh of ['/bin/sh', '/bin/bash', '/bin/dash'].filter(existsSync)) {
    for (const limit of ['', 'ulimit -u 1; ']) {
      const out = spawnSync(sh, ['-c', limit + command.replaceAll('/bin/sh', sh)], { env: w.env, input: '{"session_id":"s"}', encoding: 'utf8' });
      assert.notEqual(out.status, 2, sh + limit);
      if (!limit) assert.deepEqual([out.status, out.stdout, out.stderr], [0, '', ''], sh);
    }
  }
  } finally { chmodSync(w.state, 0o700); }
});

test('a live client is not called silent because ps is missing or the clock moved', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', question);
  const waits = join(w.state, 'waits');
  const [name] = readdirSync(waits);
  const wait = JSON.parse(readFileSync(join(waits, name), 'utf8'));
  // A process with the name of the client, noted with another start time.
  symlinkSync(process.execPath, join(w.root, 'claude-client'));
  // Node.js 24 names its process itself on Linux: take the name back, as a real client has it, and wait for that.
  const client = spawn(join(w.root, 'claude-client'), ['-e', 'process.title = "claude"; console.log("ready"); setTimeout(() => {}, 60000)'], { stdio: ['ignore', 'pipe', 'ignore'] });
  t.after(() => client.kill());
  await new Promise(done => client.stdout.once('data', done));
  writeFileSync(join(waits, name), JSON.stringify({ ...wait, pid: client.pid, started: 'Thu Jan 1 00:00:01 1970' }));
  assert.equal(readWaits(w.state)[0].quiet, false);
  // Another program that took the number is not the client.
  writeFileSync(join(waits, name), JSON.stringify({ ...wait, pid: 1, started: 'Thu Jan 1 00:00:01 1970' }));
  assert.equal(readWaits(w.state)[0].quiet, true);
  // Without ps, a process that exists is alive.
  assert.equal(readWaits(w.state, join(w.root, 'no-ps'))[0].quiet, false);
  writeFileSync(join(waits, name), JSON.stringify({ ...wait, pid: 99999999, started: 'x' }));
  assert.equal(readWaits(w.state, join(w.root, 'no-ps'))[0].quiet, true);
});

test('Grok and Cursor run the hooks of Claude Code, and are not taken for it', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'Notification', { hookEventName: 'notification', sessionId: 's1', notification_type: 'permission_prompt' });
  w.fire('claude', 'PermissionRequest', { ...command, cursor_version: '3.1' });
  w.env.GROK_HOOK_EVENT = 'notification';
  w.fire('claude', 'PermissionRequest', command);
  delete w.env.GROK_HOOK_EVENT;
  assert.deepEqual(w.live().projects, []);
  assert.match(w.run('waiting').stdout, /Claude Code has not reported since connect/);
  // The same words inside a command are not a sign of Grok.
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'echo \'{"hookEventName":1}\'' } });
  assert.equal(w.live().projects.length, 1);
});

test('two forms of one server are two waits, and a long question says it goes on', t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions');
  const form = id => ({ mcp_server_name: 'shop', message: 'm', elicitation_id: id });
  w.fire('claude', 'Elicitation', form('1'));
  w.fire('claude', 'Elicitation', form('2'));
  w.fire('claude', 'ElicitationResult', form('1'));
  assert.equal(w.live().projects[0].agents.length, 1);
  w.fire('claude', 'ElicitationResult', form('2'));
  const ask = questions => ({ tool_name: 'AskUserQuestion', tool_input: { questions: questions.map(question => ({ question })) } });
  w.fire('claude', 'PermissionRequest', ask(['a'.repeat(300), 'b', 'c']));
  assert.match(w.live().projects[0].next, /a{199}… \(\+2 more\)$/);
});

test('the wait of a killed client goes away at a later event, also without a new request', t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', question);
  const waits = join(w.state, 'waits');
  const [name] = readdirSync(waits);
  const file = join(waits, name);
  // Process 1 lives, but it is not the client that asked.
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), pid: 1, started: 'x' }));
  utimesSync(file, new Date(Date.now() - 90_000_000), new Date(Date.now() - 90_000_000));
  w.fire('claude', 'PostToolUse', { ...command, session_id: 'other' });
  assert.deepEqual(readdirSync(waits), []);
});

test('what a killed client left goes away when only the other client works', async t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions');
  const waits = join(w.state, 'waits'), old = new Date(Date.now() - 90_000_000);
  const ask = session_id => ({ session_id, tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue or green?' }] } });
  w.fire('claude', 'PermissionRequest', ask('s1'));
  const [dead] = readdirSync(waits);
  w.fire('claude', 'PermissionRequest', ask('s2'));
  const live = readdirSync(waits).find(name => name !== dead);
  const change = (name, changes) => writeFileSync(join(waits, name), JSON.stringify({ ...JSON.parse(readFileSync(join(waits, name), 'utf8')), ...changes }));
  change(dead, { pid: 1, started: 'x' });
  // A process whose name holds "claude", like the client that still waits for an answer.
  const program = join(w.root, 'claude-alive');
  // Not sleep: on Ubuntu 26.04 it stops at once under another name. This one says that it runs, then waits.
  symlinkSync('/bin/bash', program);
  const client = spawn(program, ['-c', 'echo ready; read -r']);
  t.after(() => client.kill());
  await new Promise(done => client.stdout.once('data', done));
  change(live, { pid: client.pid });
  // Within the day, both stay.
  w.fire('codex', 'UserPromptSubmit');
  assert.equal(readdirSync(waits).length, 2);
  for (const name of [dead, live]) utimesSync(join(waits, name), old, old);
  w.fire('codex', 'UserPromptSubmit');
  assert.deepEqual(readdirSync(waits), [live]);
});

test('two requests of an MCP server that differ by one argument are two waits', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const open = () => w.live().projects[0]?.agents.length ?? 0;
  for (const client of ['claude', 'codex']) for (const other of [{}, { command: 'send' }]) {
    // As a real Codex sends them: the same arguments at both ends.
    const ticket = description => ({ tool_name: 'mcp__shop__create', tool_input: { title: 'Bug', ...other, description } });
    w.fire(client, 'PermissionRequest', ticket('The PDF is empty'));
    w.fire(client, 'PermissionRequest', ticket('The link is broken'));
    assert.equal(open(), 2);
    w.fire(client, 'PostToolUse', ticket('The PDF is empty'));
    assert.equal(open(), 1);
    w.fire(client, 'PostToolUse', ticket('The link is broken'));
    assert.equal(open(), 0);
  }
});

test('an event that ends nothing does not start Node', t => {
  const w = world(t);
  w.run('connect', '--yes');
  // The marker of another "close" event still on its way.
  const other = join(w.state, 'waits', 'claude-close.AbCdEf');
  writeFileSync(other, 's9');
  w.fire('claude', 'PostToolUse', command, false);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30);
  assert.deepEqual(readdirSync(join(w.state, 'waits')), ['claude-close.AbCdEf']);
});

test('an empty list says when each client was last heard, and every event counts', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'Stop');
  assert.match(w.run('waiting').stdout, /^Nothing reported\. Last heard: Claude Code just now\.$/m);
  const heard = readdirSync(w.state).find(name => name.startsWith('heard-claude'));
  const old = new Date(Date.now() - 3 * 3_600_000);
  utimesSync(join(w.state, heard), old, old);
  assert.match(w.run('waiting').stdout, /Last heard: Claude Code 3 h ago\./);
  w.fire('claude', 'Stop');
  assert.match(w.run('waiting').stdout, /Last heard: Claude Code just now\./);
});

test('the doubt about approvals is said once under them, and names only the tools shown', t => {
  const w = world(t), under = () => w.run('waiting').stdout.split('Needs an approval\n')[1].split('\n\n')[0].split('\n').slice(1).filter(line => !/Approve or refuse an action in [\w ]+\.  /.test(line));
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', command);
  w.fire('claude', 'PermissionRequest', { ...command, session_id: 'second' });
  const seen = w.run('waiting').stdout;
  assert.equal(seen.match(/Approve or refuse an action in Claude Code\.  /g).length, 2);
  assert.deepEqual(under(), ['  Already approved in Claude Code? The line stays until the command ends.']);
  w.fire('codex', 'PermissionRequest', command);
  assert.deepEqual(under(), ['  Already approved in Claude Code or Codex? The line stays until the command ends. Codex may also review a request itself.']);
  // An agent may repeat one line alone: there, each one keeps its own doubt.
  assert.deepEqual(w.live().projects.map(p => (p.next.match(/If you did, (it may still be running|or if Codex reviews it for you)/g) ?? []).length), [2]);
});

test('a question has no doubt under it, and neither has an approval of OpenCode', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'PreToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue?' }] } });
  assert.doesNotMatch(w.run('waiting').stdout, /Already approved/);
  assert.equal(doubt([{ kind: 'approval', client: 'opencode' }, { kind: 'approval', client: 'claude', quiet: true }]), undefined);
  assert.equal(doubt(['codex', 'vibe', 'opencode', 'claude'].map(client => ({ kind: 'approval', client }))),
    'Already approved in Claude Code, Codex or Mistral Vibe? The line stays until the command ends. Codex may also review a request itself.');
});

test('the short line counts, hides no doubt and names no project', t => {
  const w = world(t);
  const short = () => w.run('waiting', '--short').stdout;
  assert.equal(short(), 'Pelote: not connected\n');
  w.run('connect', '--yes', '--show-questions');
  assert.equal(short(), 'Claude Code not heard, Codex not heard\n');
  w.fire('claude', 'Stop');
  w.fire('codex', 'Stop');
  assert.equal(short(), '');
  w.fire('claude', 'PermissionRequest', question);
  w.fire('claude', 'PermissionRequest', { ...question, session_id: 's2' });
  w.fire('codex', 'PermissionRequest', command);
  assert.equal(short(), '2 answers, 1 approval\n');
  const waits = join(w.state, 'waits');
  const name = readdirSync(waits).find(row => row.startsWith('codex'));
  writeFileSync(join(waits, name), JSON.stringify({ ...JSON.parse(readFileSync(join(waits, name))), unsure: true }));
  assert.equal(short(), '2 answers, 1 to check\n');
  assert.equal(w.run('waiting', '--short', '--json').status, 2);
  assert.equal(w.run('waiting', '--bell').status, 2);
});

test('installed as a command, Pelote names itself that way', t => {
  const w = world(t);
  symlinkSync(join(import.meta.dirname, 'pelote.mjs'), join(w.root, 'pelote'));
  const run = (...args) => spawnSync(process.execPath, [join(w.root, 'pelote'), ...args], { env: w.env, encoding: 'utf8' }).stdout;
  for (const text of [run('--help'), run('waiting'), run('connect', '--yes')]) {
    assert.match(text, /\bpelote (<command>|connect|waiting)/);
    assert.doesNotMatch(text, /node \S*pelote\.mjs/);
  }
});

test('the bell rings once, for a new wait that lasts and needs a person', () => {
  const row = (key, extra) => ({ key, client: 'claude', kind: 'question', quiet: false, ...extra });
  const every = seconds => list => { let seen; return list.map((rows, i) => { const next = newCalls(rows, seen, i * seconds * 1000); seen = next.seen; return next.calls; }); };
  const looks = every(5);
  const [a, b] = [row('a'), row('b', { client: 'opencode', kind: 'approval' })];
  assert.deepEqual(looks([[a], [a], [a]]), [0, 0, 0]);                 // there before the start
  assert.deepEqual(looks([[], [a], [a], [a]]), [0, 0, 1, 0]);
  assert.deepEqual(looks([[], [b], []]), [0, 0, 0]);                   // refused at once
  assert.deepEqual(looks([[], [a, b], [a, b]]), [0, 0, 2]);
  assert.deepEqual(looks([[], [a], [a], [], [a], [a]]), [0, 0, 1, 0, 0, 1]);
  // Five seconds, however often it is looked at. An answer before that keeps it silent.
  assert.deepEqual(every(1)([[], ...Array(7).fill([a])]), [0, 0, 0, 0, 0, 0, 1, 0]);
  assert.deepEqual(every(1)([[], [a], [a], [a], [a], [], []]), [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(looks([[], [row('d', { quiet: true })], [row('d', { quiet: true })]]), [0, 0, 0]);
});

test('an approval that may already be given never rings as if it were open', () => {
  const row = (client, extra) => ({ key: client, client, kind: 'approval', quiet: false, ...extra });
  const rings = (rows, before) => { let seen = before; return rows.map((list, i) => { const next = newCalls(list, seen, i * 1000); seen = next.seen; return next.calls; }); };
  const at = list => rings([[], ...list]).flatMap((n, i) => n ? [i - 1] : []);
  const claude = row('claude'), sure = row('claude', { confirmed: true }), many = (one, n = 90) => Array(n).fill([one]);
  // Claude Code says nothing when the person approves: a command may run for an hour after that.
  assert.deepEqual(at(many(claude)), []);
  // It says when its prompt is still on the screen. That may come late, and it counts once.
  assert.deepEqual(at([...many(claude, 40), ...many(sure)]), [40]);
  assert.deepEqual(at(many(sure)), [5]);
  // Vibe and Codex never say: once, after half a minute.
  for (const client of ['vibe', 'codex']) {
    assert.deepEqual(at(many(row(client))), [30], client);
    assert.deepEqual(at(many(row(client), 29)), [], client);
  }
  assert.deepEqual(at(many(row('codex', { reviewed: true }))), []);
  assert.deepEqual(at(many(row('opencode'))), [5]);
  // There before the start: it stays silent, also when it is confirmed later.
  assert.deepEqual(rings([[claude], [claude], ...many(sure, 20)], undefined).filter(Boolean), []);
});

test('the notification of Claude Code confirms the approval on the screen, and no other wait', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const call = (id, more) => ({ tool_name: 'Bash', tool_input: { command: 'sleep ' + id }, ...more }), notice = { notification_type: 'permission_prompt' };
  const state = () => readWaits(w.state).filter(row => !isDone(row)).map(row => row.kind + (row.confirmed ? '!' : '')).join(' ');
  const keys = () => readWaits(w.state).map(row => row.key).join();
  w.fire('claude', 'PermissionRequest', call(1));
  assert.equal(state(), 'approval');
  const before = keys();
  w.fire('claude', 'Notification', notice);
  assert.equal(state(), 'approval!');
  assert.equal(keys(), before, 'the same wait, which began at the same time');
  // The first one was given and still runs: only the one asked last is on the screen.
  w.fire('claude', 'PostToolUse', call(1));
  w.fire('claude', 'PermissionRequest', call(2));
  w.fire('claude', 'PermissionRequest', call(3));
  w.fire('claude', 'Notification', notice);
  assert.equal(state(), 'approval approval!');
  // A question was asked last: the older approval learns nothing from this.
  w.fire('claude', 'UserPromptSubmit');
  w.fire('claude', 'PermissionRequest', call(4));
  w.fire('claude', 'PermissionRequest', question);
  w.fire('claude', 'Notification', notice);
  assert.equal(state(), 'approval question');
  // A network request is known by its notification alone.
  w.fire('claude', 'UserPromptSubmit');
  w.fire('claude', 'Notification', notice);
  assert.equal(state(), 'approval!');
});

// The answer may come at the very moment when Claude Code says that its prompt is on the screen.
test('a wait that is over never comes back with its confirmation', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const receiver = join(w.state, 'receive.mjs'), text = readFileSync(receiver, 'utf8');
  for (let i = 0; i < 20; i++) {
    const call = { tool_name: 'Bash', tool_input: { command: 'make ' + i } };
    w.fire('claude', 'PermissionRequest', call);
    w.fire('claude', 'Notification', { notification_type: 'permission_prompt' }, false);
    w.fire('claude', 'PostToolUse', call);
    assert.deepEqual(readWaits(w.state).filter(row => !isDone(row)), [], `round ${i}`);
  }
  // The worst moment, made certain: the line goes right after the notification read it.
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'make' } });
  const moved = text.replace('  confirm(last);', "  for (const row of readdirSync(waits)) if (row.endsWith('.json')) unlinkSync(join(waits, row));\n  confirm(last);");
  assert.notEqual(moved, text);
  writeFileSync(receiver, moved);
  w.fire('claude', 'Notification', { notification_type: 'permission_prompt' });
  assert.deepEqual(readdirSync(join(w.state, 'waits')).filter(row => row.endsWith('.json')), []);
});

test('the settings of Codex say when its own reviewer answers', t => {
  const w = world(t), config = join(w.env.CODEX_HOME, 'config.toml');
  w.run('connect', '--yes');
  w.fire('codex', 'PermissionRequest', command);
  const reviewed = text => { writeFileSync(config, text); return Boolean(readWaits(w.state)[0].reviewed); };
  assert.equal(Boolean(readWaits(w.state)[0].reviewed), false);
  for (const text of ['approvals_reviewer = "auto_review"', 'model = "x"\n  approvals_reviewer=\'auto_review\' # mine\n[tui]\n', '"approvals_reviewer" = "guardian_subagent"\r\n']) assert.equal(reviewed(text), true, text);
  for (const text of ['approvals_reviewer = "user"', '# approvals_reviewer = "auto_review"', '[profiles.x]\napprovals_reviewer = "auto_review"', '']) assert.equal(reviewed(text), false, text);
});

test('each settings folder answers for its own waits and its own choice about texts', t => {
  const w = world(t);
  const ask = (text, extra) => ({ tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: text }] }, ...extra });
  const first = w.env.CLAUDE_CONFIG_DIR;
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', ask('Private A?'));
  const old = JSON.parse(readFileSync(w.file('claude'), 'utf8')).hooks.PermissionRequest[0].hooks[0].command;
  const late = text => {
    const input = JSON.stringify({ session_id: 's9', cwd: w.project, hook_event_name: 'PermissionRequest', ...ask(text) });
    assert.equal(spawnSync('/bin/sh', ['-c', old], { env: w.env, input }).status, 0);
    w.settle();
  };
  // The same session name in another profile is another session, and its choice leaves the first one alone.
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'second');
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', ask('Private B?'));
  w.fire('claude', 'Stop');
  assert.match(w.run('waiting').stdout, /Private A\?/);
  assert.doesNotMatch(w.run('waiting').stdout, /Private B/);
  // Turned off: the text goes, and the old hooks of an open session cannot bring one back.
  w.env.CLAUDE_CONFIG_DIR = first;
  w.run('connect', '--yes');
  late('Private C?');
  const kept = () => readdirSync(join(w.state, 'waits')).map(name => readFileSync(join(w.state, 'waits', name), 'utf8')).join();
  // The end of the turn in the second folder is noted too, and waits for nothing.
  assert.equal(readWaits(w.state).filter(row => !isDone(row)).length, 2);
  assert.doesNotMatch(kept(), /Private/);
  // One client cannot be disconnected: the other one still is, with its waits.
  writeFileSync(w.file('codex'), '// note\n' + readFileSync(w.file('codex'), 'utf8'));
  assert.equal(w.run('disconnect').status, 1);
  assert.deepEqual(readWaits(w.state), []);
  late('Private D?');
  assert.equal(kept(), '');
});

test('a client does not count as heard when its events cannot be noted', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('codex', 'Stop');
  const waits = join(w.state, 'waits');
  chmodSync(waits, 0o500);
  try {
  w.fire('claude', 'PermissionRequest', question, false);
  for (const args of [[], ['--short']]) assert.match(w.run('waiting', ...args).stdout, /cannot note anything|Claude Code not heard, Codex not heard/);
  chmodSync(waits, 0o000);
  assert.match(w.run('waiting').stdout, /cannot read its notes/);
  assert.match(w.run('waiting', '--json').stderr, /cannot read its notes[^\n]*node pelote.mjs waiting/);
  assert.equal(w.run('waiting', '--short').stdout, 'Pelote: cannot read\n');
  } finally { chmodSync(waits, 0o700); }
});

test('a doubt is part of the data, for clients that show nothing else', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  const client = new Client({ name: 'test-notes', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, 'server.mjs'), '--live'], env: w.env }));
  try {
    const ask = async () => (await client.callTool({ name: 'pelote_list_projects', arguments: {} })).structuredContent;
    assert.equal((await ask()).notes.length, 2);
    w.fire('claude', 'Stop');
    w.fire('codex', 'Stop');
    assert.equal((await ask()).notes, undefined);
  } finally { await client.close(); }
});

test('an argument named like the mark of Grok does not hide a real request, and a large event stays quick', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', { tool_name: 'mcp__x__y', tool_input: { hookEventName: 'a' } });
  assert.equal(w.live().projects.length, 1);
  const start = Date.now();
  w.fire('codex', 'Stop', { last_assistant_message: 'é'.repeat(1_000_000) }, false);
  assert.ok(Date.now() - start < 5000);
  w.settle();
});

test('a clock set back does not keep an answered wait, and a dead wait does not hide a new prompt', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  const waits = join(w.state, 'waits');
  const only = () => readdirSync(waits).filter(name => name.endsWith('.json') && !ended(name));
  w.fire('claude', 'PermissionRequest', command);
  const file = join(waits, only()[0]), wait = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...wait, at: new Date(Date.now() + 300_000).toISOString() }));
  w.fire('claude', 'Stop');
  assert.deepEqual(only(), []);
  const gone = spawnSync(process.execPath, ['-e', '']).pid;
  writeFileSync(file.replace(/-[0-9a-f]+-([0-9a-f]+\.json)$/, '-0123456789ab-$1'), JSON.stringify({ ...wait, pid: gone }));
  w.fire('claude', 'Notification', { notification_type: 'permission_prompt' });
  assert.equal(only().length, 2);
});

test('two calls that differ only by an argument named description are two waits', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  const make = description => ({ tool_name: 'mcp__tracker__create', tool_input: { title: 'Bug', description } });
  w.fire('claude', 'PermissionRequest', make('one'));
  w.fire('claude', 'PermissionRequest', make('two'));
  assert.equal(w.run('waiting', '--short').stdout.trim(), '2 approvals');
  w.fire('claude', 'PostToolUse', make('one'));
  assert.equal(w.run('waiting', '--short').stdout.trim(), '1 approval');
});

test('an approved patch leaves the list, however the model wrapped it', t => {
  const w = world(t, { claude: null });
  w.run('connect', '--yes');
  // As a real Codex sends them: trimmed in the request, as the model wrote it at the end.
  const body = (file, line) => `*** Begin Patch\n*** Add File: ${file}\n+${line}\n*** End Patch`;
  const patch = command => ({ tool_name: 'apply_patch', tool_input: { command } });
  const short = () => w.run('waiting', '--short').stdout.trim();
  const one = body('a.txt', 'one  '), two = body('a.txt', 'one');
  for (const wrap of [x => x, x => x + '\n', x => `\n  ${x}  \n\n`, x => `<<'EOF'\n${x}\nEOF\n`]) {
    w.fire('codex', 'PermissionRequest', patch(one));
    w.fire('codex', 'PermissionRequest', patch(two));
    assert.equal(short(), '2 approvals');
    w.fire('codex', 'PostToolUse', patch(wrap(one)));
    assert.equal(short(), '1 approval');
    w.fire('codex', 'PostToolUse', patch(wrap(two)));
    assert.equal(short(), '');
  }
});

test('what is connected is always said, with its folders, and what is not', async t => {
  const w = world(t);
  const codex = join(w.root, 'bin', 'codex');
  renameSync(codex, codex + '.later');  // Codex is installed after connect.
  w.run('connect', '--yes');
  w.fire('claude', 'Stop');
  const last = () => w.run('waiting').stdout.trim().split('\n').at(-1);
  assert.match(last(), /^Connected: Claude Code \(~\/claude\)\. Not connected: Codex\. If you use it, run: node .* connect$/);
  assert.equal(w.run('waiting', '--short').stdout, '');  // It speaks of connected settings only.
  renameSync(codex + '.later', codex);
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'pro');
  assert.match(last(), /\(~\/claude\)/);
  w.run('connect', '--yes');
  assert.equal(last(), 'Connected: Claude Code (~/claude, ~/pro [not heard, see above]), Codex (~/codex [not heard, see above]).');
  w.fire('claude', 'Stop');
  w.fire('codex', 'Stop');
  assert.equal(last(), 'Connected: Claude Code (~/claude, ~/pro), Codex (~/codex).');
  // Whatever the server knows of the settings in use, it says the same. No address for an agent.
  delete w.env.CLAUDE_CONFIG_DIR;
  delete w.env.CODEX_HOME;
  const ask = async (...args) => {
    const client = new Client({ name: 'test-connected', version: '1.0.0' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, 'server.mjs'), ...args], env: w.env }));
    try { return (await client.callTool({ name: 'pelote_list_projects', arguments: {} })).structuredContent; } finally { await client.close(); }
  };
  const real = await ask();
  assert.equal(real.connected, 'Claude Code (2 settings folders), Codex (1 settings folder).');
  assert.equal(real.notes, undefined);
  assert.equal((await ask('--demo')).connected, undefined);
});

test('a small window keeps what needs you, and says that more is hidden', () => {
  const lines = ['\x1b[1;35mNeeds your answer\x1b[0m', '  site  ' + 'x'.repeat(40), '', 'Needs an approval', '  site  approve', '', 'Connected: Claude Code.'];
  const text = lines.join('\n');
  assert.equal(fit(text, 20, 60), text);
  assert.equal(fit(text, undefined, undefined), text);  // Not a terminal.
  assert.equal(fit(text, 8, 60), text);
  assert.deepEqual(fit(text, 6, 60).split('\n'), [...lines.slice(0, 4), '… more below']);
  // A long line takes two rows, and a wide character two columns.
  assert.deepEqual(fit(text, 6, 30).split('\n'), [...lines.slice(0, 3), '… more below']);
  assert.deepEqual(fit(['件'.repeat(16), 'a', 'b', 'c'].join('\n'), 5, 30).split('\n'), ['件'.repeat(16), 'a', '… more below']);
});

test('in a small window, a long question is cut and its project stays', () => {
  const text = ['Needs your answer', '  site  Answer in Claude Code: ' + 'why '.repeat(50), '', 'Connected: Claude Code.'].join('\n');
  const seen = fit(text, 6, 60, new Map([['  other', 'waiting'], ['Connected: Claude Code.', 'waiting']])).split('\n');
  assert.equal(seen.length, 3);
  assert.match(seen[1], /^  site  Answer in Claude Code: why .*…$/);
  assert.ok(seen[1].length <= 3 * 60);
  assert.equal(seen[2], '… more below: 1 waiting');
  // A wait that is seen, even cut, is not counted as hidden.
  assert.match(fit(text, 4, 40, new Map([[text.split('\n')[1], 'waiting']])), /^Needs your answer\n  site  Answer[^\n]*…\n… more below$/);
});

test('a doubt comes before the calm part of an empty list', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  assert.match(w.run('waiting').stdout, /^Claude Code has not reported since connect[^]*\n\nNothing reported\./);
});

test('a live project without a wait is not "not found", and a silent client is said', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('claude', 'Stop');
  const client = new Client({ name: 'test-missing', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, 'server.mjs')], env: w.env }));
  try {
    const { isError, content } = await client.callTool({ name: 'pelote_get_project', arguments: { id: 'atlas' } });
    assert.equal(isError, true);
    assert.match(content[0].text, /^No open wait for this project now\. Codex has not reported since connect/);
  } finally { await client.close(); }
});

test('demo shows made-up waits, and neither reads nor writes anything', t => {
  const w = world(t);
  const { status, stdout, stderr } = w.run('demo');
  assert.deepEqual([status, stderr], [0, '']);
  assert.match(stdout, /^Made-up projects\.[^\n]*\n\nNeeds your answer\n[^]*Asked you in chat\n[^]*Needs an approval\n[^]*No news\n[^]*Turn ended {2}[^]*From your lists\n/);
  assert.match(stdout, /\nTo see your own agents: node pelote\.mjs connect\n$/);
  assert.ok(!existsSync(w.state));
  // Real waits stay out of it.
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' } });
  assert.equal(w.run('demo').stdout, stdout);
  assert.equal(w.run('demo', '--watch').status, 2);
});

// A program with the name of the client, which runs its own hooks and stays open, like a terminal.
function terminal(t, w, name, session = 's1') {
  const folder = join(w.root, 'terminals');
  mkdirSync(folder, { recursive: true });
  if (!existsSync(join(folder, name))) symlinkSync('/bin/bash', join(folder, name));
  const child = spawn(join(folder, name), ['-c', 'while read -r file; do [ "$file" = leave ] && exit; /bin/sh -c "$(cat "$file")" <"$file.json"; [ -e "$file.leave" ] && exit; echo done; done'],
    { env: w.env, stdio: ['pipe', 'pipe', 'inherit'] });
  const ended = new Promise(done => child.on('exit', done));
  t.after(() => { child.kill('SIGKILL'); return ended; });
  let count = 0;
  return { ended, child, async fire(event, extra = {}, leave = false) {
    const vibe = name === 'vibe', input = { session_id: session, cwd: w.project, hook_event_name: event, ...extra };
    const commands = vibe ? readFileSync(w.file('vibe'), 'utf8').split('[[hooks]]').slice(1).filter(entry => entry.includes(`type = "${event}"`))
      .filter(entry => event !== 'notification' || entry.includes('approval_requested')).map(entry => JSON.parse(entry.match(/^command = (".*")$/m)[1]))
      : JSON.parse(readFileSync(w.file(name), 'utf8')).hooks[event].filter(({ matcher }) => !matcher || new RegExp(matcher).test(extra.tool_name ?? extra.notification_type)).map(group => group.hooks[0].command);
    assert.ok(commands.length, event);
    for (const command of commands) {
      const file = join(folder, `${child.pid}-${count++}`);
      writeFileSync(file, command);
      writeFileSync(file + '.json', JSON.stringify(input));
      if (leave) writeFileSync(file + '.leave', '');
      const done = leave ? ended : new Promise(next => child.stdout.once('data', next));
      child.stdin.write(file + '\n');
      await done;
    }
    w.settle();
  } };
}

test('two notifications at the same instant do not wait for each other', async t => {
  const w = world(t), waits = join(w.state, 'waits');
  w.run('connect', '--yes', '--claude');
  w.fire('claude', 'PermissionRequest', command);
  const [record] = readdirSync(w.state).filter(name => name.startsWith('settings-claude-')), now = Date.now() / 1000;
  const input = JSON.stringify({ session_id: 's1', cwd: w.project, hook_event_name: 'Notification', notification_type: 'permission_prompt' });
  // The clock of a disk may move in steps of a few milliseconds.
  const markers = ['claude-open.aaaaaa', 'claude-open.bbbbbb'];
  for (const name of markers) { writeFileSync(join(waits, name), 's1'); utimesSync(join(waits, name), now, now); }
  const start = Date.now();
  await Promise.all(markers.map(name => new Promise(done => {
    const child = spawn(process.execPath, [join(w.state, 'receive.mjs'), w.state, 'claude', 'open', name, 'quiet', record.slice(16, 28), String(process.pid)], { env: w.env });
    child.on('exit', () => { unlinkSync(join(waits, name)); done(); });  // As hook.sh does.
    child.stdin.end(input);
  })));
  assert.ok(Date.now() - start < 15_000, `${Date.now() - start} ms`);
  assert.equal(readdirSync(waits).length, 1);
});

test('two questions of Claude Code with the same words and other choices are two waits', t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  const ask = (header, ...labels) => ({ question: 'Which color?', header, options: labels.map(label => ({ label, description: 'd' })), multiSelect: false });
  // As Claude Code 2.1.358 gives them: the questions come back as they were, and the answers beside them.
  const event = (question, more) => ({ tool_name: 'AskUserQuestion', tool_input: { questions: [question], ...more } });
  const done = question => event(question, { answers: { 'Which color?': 'Red' }, annotations: {} });
  const open = () => w.live().projects.flatMap(p => p.agents).filter(({ status }) => status === 'waiting').length;
  for (const [first, second] of [[ask('Lyon', 'Red', 'Blue'), ask('Nice', 'Red', 'Blue')], [ask('City', 'Red', 'Blue'), ask('City', 'Green', 'Yellow')]]) {
    w.fire('claude', 'PermissionRequest', event(first));
    w.fire('claude', 'PermissionRequest', event(second));
    assert.equal(open(), 2);
    w.fire('claude', 'PostToolUse', done(first));
    assert.equal(open(), 1);
    w.fire('claude', 'PostToolUse', done(second));
    assert.equal(open(), 0);
  }
  // Whatever came back, the end of the group of calls ends both.
  w.fire('claude', 'PermissionRequest', event(ask('City', 'Red')));
  w.fire('claude', 'PostToolBatch');
  assert.equal(open(), 0);
});

test('one session open in two terminals: neither ends the wait of the other', async t => {
  const ends = { claude: ['UserPromptSubmit', 'PostToolBatch', 'Stop', 'Interrupt', 'SessionEnd'], codex: ['UserPromptSubmit', 'Stop', 'Interrupt', 'SessionEnd'], vibe: ['pre_llm', 'post_agent', 'session_end'] };
  const w = world(t, { vibe: 'vibe 3.2.9' });
  w.run('connect', '--yes');
  const open = () => w.live().projects.flatMap(p => p.agents).filter(({ status }) => status === 'waiting').length;
  for (const [name, events] of Object.entries(ends)) {
    const vibe = name === 'vibe', ask = [vibe ? 'notification' : 'PermissionRequest', vibe ? { notification_type: 'approval_requested', tool_name: 'bash' } : command];
    const first = terminal(t, w, name), second = terminal(t, w, name);
    await first.fire(...ask);
    for (const event of events) {
      await second.fire(event);
      assert.equal(open(), 1, `${name} ${event}`);
      // A client that leaves at once can no longer be found: its end is still not that of the other.
      await terminal(t, w, name).fire(event, {}, true);
      assert.equal(open(), 1, `${name} ${event}, then gone`);
    }
    // The same request in both is two waits, and each ends its own.
    await second.fire(...ask);
    assert.equal(open(), 2, name);
    await second.fire(...vibe ? ['pre_llm'] : ['PostToolUse', command]);
    assert.equal(open(), 1, name);
    // The other way round: the answer given in the first leaves the second.
    await second.fire(...ask);
    await first.fire(...vibe ? ['pre_llm'] : ['PostToolUse', command]);
    assert.equal(open(), 1, name);
    await second.fire(events[0]);
    assert.equal(open(), 0, name);
    await first.fire(...ask);
    await first.fire(...vibe ? ['pre_llm'] : ['PostToolUse', command]);
    assert.equal(open(), 0, name);
    // Killed while it asks, then opened again elsewhere.
    await first.fire(...ask);
    first.child.kill('SIGKILL');
    await first.ended;
    await second.fire(events[0]);
    assert.deepEqual(readdirSync(join(w.state, 'waits')), [], name);
    // A client that leaves takes its own waits along.
    await second.fire(...ask);
    await second.fire(events.at(-1), {}, true);
    assert.deepEqual(readdirSync(join(w.state, 'waits')), [], name);
  }
});

test('one session open in two terminals: a question in chat is never hidden by the other one that is done', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  for (const name of ['claude', 'codex']) {
    const first = terminal(t, w, name), second = terminal(t, w, name), says = text => ['Stop', { last_assistant_message: text, background_tasks: [] }];
    const asked = () => w.run('waiting').stdout.split('Asked you in chat')[1]?.match(/Reply to a question/g)?.length ?? 0;
    await first.fire(...says('Done.'));
    await second.fire(...says('Blue or green?'));
    assert.equal(asked(), 1, name);
    await first.fire(...says('And which size?'));
    assert.equal(asked(), 2, name);
    await second.fire('UserPromptSubmit');
    assert.equal(asked(), 1, name);
    await second.fire(...says('Left or right?'));
    await second.fire('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'ls' } });
    assert.equal(asked(), 1, name);
    await first.fire('UserPromptSubmit');
    assert.deepEqual(readdirSync(join(w.state, 'waits')), [], name);
  }
});

test('the second terminal of a session is heard when it asks without an event of its own', async t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  const first = terminal(t, w, 'claude'), second = terminal(t, w, 'claude'), notice = ['Notification', { notification_type: 'permission_prompt' }];
  const files = () => readdirSync(join(w.state, 'waits')).filter(name => !ended(name)).length;
  await first.fire('PermissionRequest', command);
  await first.fire(...notice);
  assert.equal(files(), 1);
  await second.fire(...notice);
  assert.equal(files(), 2);
  await second.fire('PostToolBatch');
  assert.equal(files(), 1);
  // A helper of the other terminal is not in doubt either.
  await first.fire('PermissionRequest', { ...command, agent_id: 'helper' });
  await second.fire('Interrupt');
  assert.doesNotMatch(JSON.stringify(w.live()), /Check Claude Code/);
  await first.fire('Stop', { background_tasks: [] });
  assert.equal(files(), 0);
});

test('when the process that asked is unknown, any end of the session still closes the wait', t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  const waits = join(w.state, 'waits');
  w.fire('claude', 'PermissionRequest', command);
  const file = join(waits, readdirSync(waits)[0]);
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), pid: null, started: null }));
  w.fire('claude', 'Stop');
  assert.deepEqual(readdirSync(waits).filter(name => !ended(name)), []);
});

test('a dead client that its parent has not collected yet does not keep its wait', async t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  const waits = join(w.state, 'waits'), program = join(w.root, 'claude-dead');
  symlinkSync('/bin/bash', program);
  // The shell becomes a program that never collects its children. The child must outlive that change, or the shell collects it.
  const parent = spawn('/bin/bash', ['-c', '"$0" -c "sleep 1; exit" & echo $!; exec sleep 60', program], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => parent.kill());
  const pid = Number(await new Promise(done => parent.stdout.once('data', done)));
  for (let i = 0; !/^Z/.test(spawnSync('/bin/ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim()); i++) {
    assert.ok(i < 100);
    await new Promise(done => setTimeout(done, 50));
  }
  w.fire('claude', 'PermissionRequest', command);
  const file = join(waits, readdirSync(waits)[0]);
  // Linux keeps the name of a dead process, macOS may not: give the first word that ps still shows.
  const name = spawnSync('/bin/ps', ['-o', 'comm=', '-p', String(pid)], { encoding: 'utf8' }).stdout.toLowerCase().match(/[a-z]+/)[0];
  const started = execFileSync('/bin/ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' } }).trim().replace(/\s+/g, ' ');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), pid, started, process: name }));
  // Nor is it counted as a wait until then.
  assert.match(w.run('waiting', '--short').stdout, /^1 to check/);
  assert.equal(readWaits(w.state)[0].quiet, true);
  w.fire('claude', 'Stop');
  assert.deepEqual(readdirSync(waits).filter(name => !ended(name)), []);
});
