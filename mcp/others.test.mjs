// Mistral Vibe and OpenCode: another file format, other events, the same promises.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { liveSnapshot } from './live.mjs';
import { world } from './world.fixture.mjs';

const both = { claude: null, codex: null, vibe: 'vibe 3.2.9', opencode: '1.16.2' };
const text = file => readFileSync(file, 'utf8');
const next = w => w.live().projects.map(p => p.next);
const put = (file, data) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, data); };
const notes = w => readdirSync(join(w.state, 'waits')).map(name => text(join(w.state, 'waits', name))).join('\n');

// Runs the entries of hooks.toml like Vibe does.
function vibe(w, type, extra = {}) {
  let ran = 0;
  for (const entry of text(w.file('vibe')).split('[[hooks]]').slice(1)) {
    const get = key => { const value = entry.match(new RegExp(`^${key} = (".*")$`, 'm'))?.[1]; return value && JSON.parse(value); };
    if (get('type') !== type || !get('command').includes('hook.sh')) continue;
    const match = get('match');
    if (match && !new RegExp(`^(?:${match.replace(/^re:/, '')})$`).test(extra.notification_type)) continue;
    ran++;
    const out = spawnSync('/bin/sh', ['-c', get('command')], { env: w.env, encoding: 'utf8',
      input: JSON.stringify({ session_id: 'v1', transcript_path: '/tmp/x', cwd: join(w.project, 'src'), parent_session_id: null, hook_event_name: type, ...extra }) });
    assert.deepEqual([out.status, out.stdout, out.stderr], [0, '', '']);
  }
  // Vibe kills what a hook left running: everything is written by now.
  assert.deepEqual(readdirSync(join(w.state, 'waits')).filter(name => !name.endsWith('.json')), []);
  return ran;
}
const approval = tool_name => ({ notification_type: 'approval_requested', message: 'secret words', tool_name });

// Loads the plugin that connect wrote, and gives it events like OpenCode does.
async function opencode(w) {
  const { Pelote } = await import(pathToFileURL(w.file('opencode')).href + '?' + Math.random());
  const hooks = await Pelote({ directory: join(w.project, 'src') });
  return async (type, properties) => {
    assert.equal(hooks.event({ event: { type, properties } }), undefined);  // Never something to wait for.
    await new Promise(done => setTimeout(done, 700));
    w.settle();
  };
}

test('connect and disconnect leave the files of Vibe and OpenCode as they were', t => {
  for (const before of [undefined, "", '# mine\n[[hooks]]\nname = "lint"\ntype = "pre_tool"\ncommand = "lint"\n', '[[hooks]]\nname = "é"\ntype = "post_agent"\ncommand = \'say done\'']) {
    const w = world(t, both);
    if (before !== undefined) put(w.file('vibe'), before);
    const { status, stdout } = w.run('connect', '--yes');
    assert.equal(status, 0, stdout);
    assert.match(stdout, /Mistral Vibe: connected\.\nOpenCode: connected\./);
    if (before) assert.ok(text(w.file('vibe')).startsWith(before));
    assert.ok(existsSync(w.file('opencode')));
    assert.match(w.run('connect', '--yes').stdout, /Mistral Vibe: already connected\.\nOpenCode: already connected\./);
    assert.match(w.run('waiting').stdout, /Connected: Mistral Vibe \(~\/\.vibe\)|Mistral Vibe has not reported since connect/);
    const gone = w.run('disconnect');
    assert.equal(gone.status, 0, gone.stdout);
    assert.match(gone.stdout, /^Mistral Vibe: settings back as they were[^]*^OpenCode: settings back as they were/m);
    if (before === undefined) assert.ok(!existsSync(w.file('vibe')));
    else assert.equal(text(w.file('vibe')), before);
    assert.ok(!existsSync(w.file('opencode')));
    assert.ok(!existsSync(w.state));
  }
});

test('what someone added to hooks.toml after connect stays', t => { for (const again of [false, true]) {
  const w = world(t, both);
  put(w.file('vibe'), '# mine\n');
  w.run('connect', '--yes', '--vibe');
  assert.ok(!existsSync(w.file('opencode')));
  const own = '\n[[hooks]]\nname = "own"\ntype = "pre_tool"\ncommand = "own"\n';
  const lines = text(w.file('vibe')).split('\n');
  // In the middle of what Pelote wrote, and at the end.
  const middle = lines.indexOf('[[hooks]]', lines.indexOf('[[hooks]]') + 1);
  writeFileSync(w.file('vibe'), [...lines.slice(0, middle), '[[hooks]]', 'name = "middle"', 'type = "pre_tool"', 'command = "middle"', '', ...lines.slice(middle)].join('\n') + own);
  if (again) assert.match(w.run('connect', '--yes', '--vibe').stdout, /will update/);
  const { status, stdout } = w.run('disconnect');
  assert.equal(status, 0, stdout);
  assert.match(stdout, again ? /back as they were/ : /Pelote removed, everything else kept/);
  assert.doesNotMatch(text(w.file('vibe')), /pelote|hook\.sh/i);
  assert.match(text(w.file('vibe')), /^# mine\n[^]*name = "middle"\ntype = "pre_tool"\ncommand = "middle"\n[^]*name = "own"/);
} });

test('the slow start of OpenCode after its first plugin is said, and only then', t => {
  const w = world(t, both), slow = /OpenCode.*empty screen/;
  assert.match(w.run('connect', '--yes').stdout, slow);
  w.run('disconnect');
  mkdirSync(join(dirname(dirname(w.file('opencode'))), 'node_modules', '@opencode-ai', 'plugin'), { recursive: true });
  assert.doesNotMatch(w.run('connect', '--yes').stdout, slow);
});

test('connect refuses a file that it cannot extend safely', t => {
  for (const before of ['hooks = []\n', 'hooks = [{ name = "a", type = "pre_tool", command = "b" }]\n', '[hooks]\na = 1\n', '"hooks" = []\n', Buffer.from([0x23, 0xff, 0x0a])]) {
    const w = world(t, { ...both, opencode: null });
    put(w.file('vibe'), before);
    const { status, stdout } = w.run('connect', '--yes');
    assert.equal(status, 1);
    assert.match(stdout, /Mistral Vibe: not connected, .*Nothing was changed/);
    assert.deepEqual(readFileSync(w.file('vibe')), Buffer.from(before));
  }
  const w = world(t, { ...both, vibe: null });
  put(w.file('opencode'), 'export const Mine = 1;\n');
  assert.match(w.run('connect', '--yes').stdout, /OpenCode: not connected, .*not written by Pelote/);
  assert.equal(text(w.file('opencode')), 'export const Mine = 1;\n');
  assert.match(w.run('disconnect').stdout, /Pelote was not connected/);
  assert.equal(text(w.file('opencode')), 'export const Mine = 1;\n');
});

test('an old version is refused, and a missing tool is one short line', t => {
  const w = world(t, { claude: null, codex: null, vibe: 'vibe 3.1.0', opencode: '1.15.9' });
  const { stdout } = w.run('connect', '--yes');
  assert.match(stdout, /Mistral Vibe: not connected, version 3\.1\.0 is too old, 3\.2\.9 or later is needed/);
  assert.match(stdout, /OpenCode: not connected, version 1\.15\.9 is too old, 1\.16\.2 or later is needed/);
  assert.match(stdout, /^Not on your PATH: Claude Code \(`claude`\), Codex \(`codex`\)\./m);
  // Vibe and OpenCode are named as not connected only where they were used.
  const one = world(t, { codex: null });
  one.run('connect', '--yes');
  assert.match(one.run('waiting').stdout, /Not connected: Codex\. If you use it,/);
  mkdirSync(join(one.root, '.vibe'));
  assert.match(one.run('waiting').stdout, /Not connected: Codex, Mistral Vibe\. If you use one,/);
});

test('a wait of Vibe opens, and ends at the next step of the agent', t => {
  const w = world(t, { ...both, opencode: null });
  w.run('connect', '--yes');
  const line = 'Approve or refuse an action in Mistral Vibe. If you did, it may still be running.';
  assert.equal(vibe(w, 'session_start'), 1);
  assert.match(w.run('waiting').stdout, /Nothing reported\. Last heard: Mistral Vibe just now/);
  for (const end of ['pre_llm', 'pre_agent', 'post_agent', 'session_end']) {
    vibe(w, 'notification', approval('file_system.bash'));
    assert.deepEqual(next(w), [line], end);
    vibe(w, 'pre_llm', { session_id: 'other' });
    assert.deepEqual(next(w), [line], end);
    vibe(w, end);
    assert.deepEqual(next(w), [], end);
  }
  vibe(w, 'notification', { notification_type: 'question_asked', message: 'secret words' });
  assert.deepEqual(next(w), ['Answer a question in Mistral Vibe.']);
  // Vibe asks one thing at a time: a new request means that the one before was answered.
  vibe(w, 'notification', approval('file_system.bash'));
  assert.deepEqual(next(w), [line]);
  assert.doesNotMatch(notes(w), /secret|bash/);
  // The end of a turn is not a question. A finished tool is not an answer: another request may be open.
  vibe(w, 'pre_llm');
  assert.equal(vibe(w, 'notification', { notification_type: 'agent_turn_completed' }), 0);
  assert.equal(vibe(w, 'post_tool', { tool_name: 'file_system.bash' }), 0);
});

test('a wait of OpenCode ends with the answer to that very request', async t => {
  const w = world(t, { ...both, vibe: null });
  w.run('connect', '--yes');
  assert.match(w.run('waiting').stdout, /OpenCode has not reported since connect/);
  const send = await opencode(w);
  await send('session.created', { info: { id: 'o1' } });
  assert.match(w.run('waiting').stdout, /Nothing reported\. Last heard: OpenCode just now/);
  const line = 'Approve or refuse an action in OpenCode.';
  await send('permission.asked', { id: 'p1', sessionID: 'o1', permission: 'bash', patterns: ['secret words'], metadata: { command: 'secret words' } });
  await send('permission.asked', { id: 'p2', sessionID: 'o1', permission: 'edit' });
  assert.deepEqual(next(w), [line + ' (2 times)']);
  await send('permission.replied', { sessionID: 'o1', requestID: 'p1', reply: 'once' });
  assert.deepEqual(next(w), [line]);
  await send('permission.replied', { sessionID: 'o1', requestID: 'p2', reply: 'reject' });
  assert.deepEqual(next(w), []);
  for (const end of ['question.replied', 'question.rejected']) {
    await send('question.asked', { id: 'q1', sessionID: 'o1', questions: [{ question: 'secret words' }] });
    assert.deepEqual(next(w), ['Answer a question in OpenCode.']);
    assert.doesNotMatch(notes(w), /secret/);
    await send(end, { sessionID: 'o1', requestID: 'q1' });
    assert.deepEqual(next(w), []);
  }
  await send('question.asked', { id: 'q2', sessionID: 'o1', questions: [] });
  await send('session.idle', { sessionID: 'other' });
  assert.equal(next(w).length, 1);
  await send('session.idle', { sessionID: 'o1' });
  assert.deepEqual(next(w), []);
  // An event of an unknown shape never reaches OpenCode as an error.
  await send('permission.asked', undefined);
  await send('question.asked', { id: 'q3', sessionID: 'o1' });
});

// A process named opencode that loads the plugin, as one terminal does.
function openCodeTerminal(t, w) {
  const name = join(w.root, 'opencode');
  if (!existsSync(name)) symlinkSync('/bin/bash', name);
  const code = `import { createInterface } from 'node:readline';
    const { Pelote } = await import(${JSON.stringify(pathToFileURL(w.file('opencode')).href)});
    const hooks = await Pelote({ directory: ${JSON.stringify(w.project)} });
    for await (const line of createInterface({ input: process.stdin })) { hooks.event({ event: JSON.parse(line) }); setTimeout(() => console.log('done'), 700); }`;
  const child = spawn(name, ['-c', '"$0" --input-type=module -e "$1"; :', process.execPath, code], { env: w.env, stdio: ['pipe', 'pipe', 'inherit'] });
  const ended = new Promise(done => child.on('exit', done));
  t.after(() => { child.stdin.end(); return ended; });
  return async (type, properties) => {
    const done = new Promise(next => child.stdout.once('data', next));
    child.stdin.write(JSON.stringify({ type, properties: { sessionID: 'o1', ...properties } }) + '\n');
    await done;
    w.settle();
  };
}

test('one session of OpenCode open in two terminals: neither ends the wait of the other', async t => {
  const w = world(t, { ...both, vibe: null });
  w.run('connect', '--yes');
  const open = () => w.live().projects.flatMap(p => p.agents).filter(({ status }) => status === 'waiting').length;
  const first = openCodeTerminal(t, w), second = openCodeTerminal(t, w);
  await first('permission.asked', { id: 'p1', permission: 'bash' });
  assert.equal(open(), 1);
  await second('session.idle');
  assert.equal(open(), 1, 'the second ends its turn');
  await second('permission.asked', { id: 'p2', permission: 'bash' });
  assert.equal(open(), 2);
  await second('permission.replied', { requestID: 'p2' });
  assert.equal(open(), 1, 'the second is answered');
  await second('question.asked', { id: 'q1', questions: [] });
  await first('permission.replied', { requestID: 'p1' });
  await first('session.idle');
  assert.equal(open(), 1, 'the first is answered');
  await second('question.replied', { requestID: 'q1' });
  assert.equal(open(), 0);
});

test('the text of a question is kept for OpenCode only when asked, and never for Vibe', async t => {
  const w = world(t, both);
  const { stdout } = w.run('connect', '--yes', '--show-questions');
  assert.match(stdout, /Mistral Vibe does not give the text of its questions/);
  assert.match(w.run('connect', '--yes', '--show-questions').stdout, /Mistral Vibe: already connected\.\nOpenCode: already connected\./);
  assert.doesNotMatch(text(w.file('vibe')), / text"/);
  await (await opencode(w))('question.asked', { id: 'q1', sessionID: 'o1', questions: [{ question: 'Blue or green?', options: ['secret'] }] });
  assert.deepEqual(next(w), ['Answer in OpenCode: Blue or green?']);
  assert.doesNotMatch(notes(w), /secret/);
  w.run('connect', '--yes');
  assert.doesNotMatch(text(w.file('opencode')), / text"/);
  assert.deepEqual(next(w), ['Answer a question in OpenCode.']);
});

test('a call to Pelote itself is known by the name of its tool', async t => {
  const w = world(t, both);
  w.run('connect', '--yes');
  const marked = () => notes(w).match(/"pelote":"[0-9a-f]{12}"/g)?.length ?? 0;
  // The second is how Vibe 3.2.9 names it when a program of the model makes the call.
  for (const tool of ['pelote_pelote_usage', 'mcp_pelote.pelote_usage']) {
    vibe(w, 'notification', approval(tool));
    assert.equal(marked(), 1, tool);
    vibe(w, 'pre_llm');
  }
  vibe(w, 'notification', approval('file_system.bash'));
  assert.equal(marked(), 0);
  await (await opencode(w))('permission.asked', { id: 'p1', sessionID: 'o1', permission: 'pelote_pelote_usage' });
  assert.equal(marked(), 1);
  // Found again from the name alone, whatever the arguments.
  for (const name of readdirSync(join(w.state, 'waits'))) {
    const file = join(w.state, 'waits', name), row = JSON.parse(text(file));
    writeFileSync(file, JSON.stringify({ ...row, pid: process.ppid, started: null, process: '' }));
  }
  assert.equal(liveSnapshot(w.state, { tool: 'pelote_usage', input: { provider: 'x' } }).projects.flatMap(p => p.agents).length, 1);
  assert.equal(liveSnapshot(w.state, { tool: 'pelote_list_tasks', input: {} }).projects.flatMap(p => p.agents).length, 2);
});

test('hooks that were taken out, moved, or a file with two names are said', t => {
  const w = world(t, both);
  put(w.file('vibe'), '# mine\n');
  w.run('connect', '--yes');
  const [v, o] = [text(w.file('vibe')), text(w.file('opencode'))];
  writeFileSync(w.file('vibe'), '# mine\n');
  writeFileSync(w.file('opencode'), '// empty\n');
  assert.match(w.run('waiting').stdout, /Mistral Vibe no longer has the Pelote hooks[^]*connect --vibe[^]*OpenCode no longer has the Pelote hooks[^]*connect --opencode/);
  writeFileSync(w.file('vibe'), v.slice(0, v.lastIndexOf('[[hooks]]')));
  assert.match(w.run('waiting').stdout, /Some Pelote hooks are missing from the settings of Mistral Vibe/);
  writeFileSync(w.file('vibe'), v);
  writeFileSync(w.file('opencode'), o);
  linkSync(w.file('vibe'), join(w.root, 'second'));
  assert.match(w.run('waiting').stdout, /has not reported since connect/);
  const { stdout, status } = w.run('disconnect');
  assert.equal(status, 1);
  assert.match(stdout, /Mistral Vibe: nothing was changed, because this file has a second name/);
  assert.ok(readdirSync(w.state).some(name => /^before-vibe-.*\.toml$/.test(name)));
  assert.ok(!existsSync(w.file('opencode')));
});

test('another settings folder is named by the variable of its own tool', t => {
  const w = world(t, both);
  Object.assign(w.env, { VIBE_HOME: join(w.root, 'v2'), OPENCODE_CONFIG_DIR: join(w.root, 'o2') });
  assert.equal(w.run('connect', '--yes').status, 0);
  const files = [join(w.root, 'v2', 'hooks.toml'), join(w.root, 'o2', 'plugins', 'pelote.js')];
  for (const file of files) assert.ok(existsSync(file), file);
  delete w.env.VIBE_HOME; delete w.env.OPENCODE_CONFIG_DIR;
  for (const file of files) writeFileSync(file, '');
  assert.match(w.run('waiting').stdout, /VIBE_HOME='[^\n]*v2' [^\n]*--vibe[^]*OPENCODE_CONFIG_DIR='[^\n]*o2' [^\n]*--opencode/);
});

test('a lost Pelote folder does not keep its hooks', t => {
  const w = world(t, both);
  put(w.file('vibe'), '# mine\n');
  w.run('connect', '--yes');
  spawnSync('/bin/rm', ['-r', w.state]);
  const again = w.run('connect', '--yes');
  assert.equal(again.status, 0, again.stdout);
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(text(w.file('vibe')), '# mine\n');
  assert.ok(!existsSync(w.file('opencode')));
  // Without its note, disconnect still finds what Pelote wrote.
  w.run('connect', '--yes');
  spawnSync('/bin/rm', ['-r', w.state]);
  assert.match(w.run('disconnect').stdout, /Mistral Vibe: Pelote removed[^]*OpenCode: Pelote removed/);
  assert.equal(text(w.file('vibe')), '# mine\n');
  assert.ok(!existsSync(w.file('opencode')));
});

test('a hook of the person that Pelote cannot read is kept as it is, and blocks nothing', t => {
  for (const line of ['command = """echo ok"""', 'command = """\necho ok\n"""', 'command = "echo ok" # says "ok"']) {
    const w = world(t, { ...both, opencode: null }), own = `[[hooks]]\nname = "mine"\ntype = "post_agent"\n${line}\n`;
    put(w.file('vibe'), own);
    assert.match(w.run('connect', '--yes').stdout, /Mistral Vibe: connected/, line);
    assert.equal(w.run('disconnect').status, 0);
    assert.equal(text(w.file('vibe')), own);
    // Added after connect, it does not keep Pelote there either.
    put(w.file('vibe'), '# mine\n');
    w.run('connect', '--yes');
    writeFileSync(w.file('vibe'), text(w.file('vibe')) + own);
    assert.doesNotMatch(w.run('waiting').stdout, /cannot be read/);
    assert.match(w.run('disconnect').stdout, /Pelote removed/);
    assert.equal(text(w.file('vibe')).replace(/^# mine\n+/, ''), own);
  }
  // A line of Pelote that was changed by hand is not a line of the person.
  const w = world(t, { ...both, opencode: null });
  w.run('connect', '--yes');
  const changed = text(w.file('vibe')).replace(/^(command = .*)$/m, '$1 # says "ok"');
  writeFileSync(w.file('vibe'), changed);
  assert.equal(w.run('connect', '--yes').status, 1);
  assert.equal(text(w.file('vibe')), changed);
});

test('OpenCode connected in two folders reports one request once', async t => {
  const w = world(t, { ...both, vibe: null });
  w.run('connect', '--yes');
  const first = await opencode(w), usual = w.file('opencode');
  w.env.OPENCODE_CONFIG_DIR = join(w.root, 'o2');
  w.run('connect', '--yes');
  const { Pelote } = await import(pathToFileURL(join(w.root, 'o2', 'plugins', 'pelote.js')).href);
  const second = await Pelote({ directory: join(w.project, 'src') });
  assert.ok(existsSync(usual));
  const send = async (type, properties) => { second.event({ event: { type, properties } }); await first(type, properties); };
  await send('permission.asked', { id: 'p1', sessionID: 'o1', permission: 'bash' });
  // Nothing tells when the second plugin has finished: a busy computer may need longer than "send" waits.
  const until = async done => { for (let i = 0; i < 100 && !done(); i++) await new Promise(again => setTimeout(again, 100)); w.settle(); };
  const noted = () => readdirSync(join(w.state, 'waits')).filter(name => name.endsWith('.json')).length;
  await until(() => noted() === 2);
  assert.equal(noted(), 2);
  assert.match(w.run('waiting', '--short').stdout, /^1 approval/);
  await send('permission.asked', { id: 'p2', sessionID: 'o1', permission: 'bash' });
  await until(() => noted() === 4);
  assert.match(w.run('waiting', '--short').stdout, /^2 approvals/);
  await send('permission.replied', { sessionID: 'o1', requestID: 'p1' });
  await send('permission.replied', { sessionID: 'o1', requestID: 'p2' });
  await until(() => noted() === 0);
  assert.deepEqual(next(w), []);
});

test('the folder of OpenCode is named as it is, and goes away only when connect made it', t => {
  const w = world(t, { ...both, vibe: null }), folder = join(w.root, '.config', 'opencode');
  w.run('connect', '--yes');
  assert.match(w.run('waiting').stdout, /OpenCode \(~\/\.config\/opencode[ )]/);
  // Connected again: who made the folder is not forgotten.
  w.run('connect', '--yes', '--show-questions');
  w.run('disconnect');
  assert.ok(!existsSync(folder));
  mkdirSync(folder, { recursive: true });
  w.run('connect', '--yes');
  w.run('disconnect');
  assert.deepEqual(readdirSync(folder), []);
  w.run('disconnect');
  spawnSync('/bin/rm', ['-r', folder]);
  w.run('connect', '--yes');
  writeFileSync(join(folder, 'mine.json'), '{}');
  w.run('disconnect');
  assert.deepEqual(readdirSync(folder), ['mine.json']);
});

test('a command line of Pelote changed by hand in hooks.toml is refused, never doubled', t => {
  for (const change of [s => s.replace(/^(command = .*)$/m, '$1 # note'), s => s.replace(/^command = /m, 'command   = '), s => s.replace(/^command = /m, '# note\ncommand = ')]) {
    const w = world(t, { ...both, opencode: null });
    put(w.file('vibe'), '# mine\n');
    w.run('connect', '--yes', '--vibe');
    const changed = change(text(w.file('vibe')));
    writeFileSync(w.file('vibe'), changed);
    const again = w.run('connect', '--yes', '--vibe');
    assert.equal(again.status, 1);
    assert.match(again.stdout, /Mistral Vibe: not updated, an entry of Pelote[^]*changed by hand\. Take out the entries whose name starts with "pelote-"/);
    assert.equal(text(w.file('vibe')), changed);
    // What the message asks for is enough.
    writeFileSync(w.file('vibe'), '# mine\n');
    assert.equal(w.run('connect', '--yes', '--vibe').status, 0);
    writeFileSync(w.file('vibe'), changed);
    const left = w.run('disconnect');
    assert.equal(left.status, 1);
    assert.match(left.stdout, /nothing was changed[^]*Take out the entries whose name starts with "pelote-"/);
    assert.equal(text(w.file('vibe')), changed);
  }
});

test('a line added to an entry of Pelote in hooks.toml never lands in a hook of the person', t => {
  const own = '[[hooks]]\nname = "own"\ntype = "post_agent"\ncommand = "own"\n', end = '# End of what "pelote connect" added.\n';
  const after = line => s => s.replace(/^(timeout = .*\n)/m, `$1${line}`);
  const changes = {
    'at the end of an entry': after('enabled = false\n'),
    'after an empty line and a comment': after('\n# off for now\n\n  enabled = false\n'),
    'with a quoted name': after('"enabled" = false\n'),
    'in the middle': s => s.replace(/^(command = .*hook\.sh.*\n)/m, '$1enabled = false\n'),
    'at the start': s => s.replace(/^(\[\[hooks\]\]\n)(?=name = "pelote-)/m, '$1enabled = false\n'),
    'under the last entry': s => s.replace(end, 'enabled = false\n' + end),
    'at the end of the file': s => s + 'enabled = false\n',
    'as a table of its own': after('\n[[hooks.extra]]\na = 1\n'),
    'as a value on two lines': s => s.replace(/^timeout = .*\n/m, 'match = """\n[a]"""\n')
  };
  for (const before of ['', own, own + 'enabled = true\n']) for (const [where, change] of Object.entries(changes)) {
    const w = world(t, { ...both, opencode: null }), file = w.file('vibe');
    put(file, before);
    w.run('connect', '--yes', '--vibe');
    const changed = change(text(file));
    assert.notEqual(changed, text(file), where);
    writeFileSync(file, changed);
    const again = w.run('connect', '--yes', '--vibe');
    assert.equal(text(file), changed, `connect, ${where}`);
    assert.equal(again.status, 1, where);
    assert.match(again.stdout, /Mistral Vibe: not updated, an entry of Pelote in this file was changed by hand\. Take out the entries whose name starts with "pelote-", each with every line up to the next \[\[hooks\]\], then run connect again/);
    const left = w.run('disconnect');
    assert.equal(text(file), changed, `disconnect, ${where}`);
    assert.equal(left.status, 1, where);
    assert.match(left.stdout, /nothing was changed, because an entry of Pelote in this file was changed by hand\. Take out the entries whose name starts with "pelote-", each with every line up to the next \[\[hooks\]\], then run disconnect again/);
    // What the message asks for is enough.
    writeFileSync(file, before);
    assert.equal(w.run('disconnect').status, 0, where);
    assert.equal(text(file), before, where);
  }
});

test('entries of Pelote that nobody changed go, whatever stands around them in hooks.toml', t => {
  const own = '[[hooks]]\nname = "own"\ntype = "post_agent"\ncommand = "own"\n';
  for (const added of ['# a note\n', '\n[[hooks]]\nname = "next"\nenabled = false\n', '\n  # a note\n\n [other]\nenabled = false\n']) {
    const w = world(t, { ...both, opencode: null }), file = w.file('vibe');
    put(file, own);
    w.run('connect', '--yes', '--vibe');
    writeFileSync(file, text(file) + added);
    const { stdout, status } = w.run('disconnect');
    assert.equal(status, 0, stdout);
    assert.match(stdout, /Pelote removed, everything else kept/);
    assert.equal(text(file).replace(/\n+/g, '\n'), (own + added).replace(/\n+/g, '\n'));
  }
});

test('a plugin of OpenCode that someone changed is said to be deleted whole', t => {
  const w = world(t, { ...both, vibe: null }), file = w.file('opencode');
  w.run('connect', '--yes', '--opencode');
  writeFileSync(file, text(file) + 'export const Mine = async () => ({});\n');
  const { stdout, status } = w.run('disconnect');
  assert.equal(status, 0, stdout);
  assert.match(stdout, /^OpenCode: Pelote removed\. This file was its plugin, so all of it was deleted\.$/m);
  assert.doesNotMatch(stdout, /else kept/);
  assert.ok(!existsSync(file));
});

test('Pelote entries turned into comments are said to be gone, not to report elsewhere', t => {
  const w = world(t, { ...both, opencode: null });
  w.run('connect', '--yes', '--vibe');
  writeFileSync(w.file('vibe'), text(w.file('vibe')).replace(/^(?=.)/gm, '# '));
  assert.match(w.run('waiting').stdout, /^Mistral Vibe no longer has the Pelote hooks/);
});

test('the text of a question never goes to the Pelote of another OpenCode folder', async t => {
  const w = world(t, { ...both, vibe: null }), usualHome = w.env.PELOTE_HOME;
  const before = process.env.OPENCODE_CONFIG_DIR;
  t.after(() => { if (before === undefined) delete process.env.OPENCODE_CONFIG_DIR; else process.env.OPENCODE_CONFIG_DIR = before; });
  delete process.env.OPENCODE_CONFIG_DIR;
  w.run('connect', '--yes', '--show-questions');
  const ask = async id => (await opencode(w))('question.asked', { id, sessionID: 'o1', questions: [{ question: 'Secret plan?' }] });
  // OpenCode loads the usual plugin too when that variable leads elsewhere, connected or not.
  const other = process.env.OPENCODE_CONFIG_DIR = join(w.root, 'work');
  await ask('q1');
  assert.deepEqual(next(w), ['Answer a question in OpenCode.']);
  assert.doesNotMatch(notes(w), /Secret/);
  // The plugin of that folder keeps the text, when its own Pelote was asked to.
  Object.assign(w.env, { OPENCODE_CONFIG_DIR: other, PELOTE_HOME: join(w.root, 'work-pelote') });
  assert.match(w.run('connect', '--yes', '--show-questions').stdout, /OpenCode: connected/);
  const { Pelote } = await import(pathToFileURL(join(other, 'plugins', 'pelote.js')).href);
  (await Pelote({ directory: w.project })).event({ event: { type: 'question.asked', properties: { id: 'q2', sessionID: 'o1', questions: [{ question: 'Secret plan?' }] } } });
  for (let i = 0; i < 100 && !/Secret plan/.test(w.run('waiting').stdout); i++) await new Promise(again => setTimeout(again, 100));
  assert.match(w.run('waiting').stdout, /Answer in OpenCode: Secret plan\?/);
  w.env.PELOTE_HOME = usualHome;
  assert.doesNotMatch(w.run('waiting').stdout, /Secret/);
  // The variable may also name the usual folder.
  process.env.OPENCODE_CONFIG_DIR = join(w.root, '.config', 'opencode');
  await ask('q3');
  assert.match(notes(w), /Secret plan/);
});

test('a hooks.toml damaged after connect is said: Mistral Vibe may then run no hook at all', t => {
  const w = world(t, both), file = w.file('vibe');
  assert.equal(w.run('connect', '--vibe', '--yes').status, 0);
  assert.ok(vibe(w, 'notification', approval('bash')) > 0);
  const own = text(file), said = () => { const { stdout, stderr } = w.run('waiting'); return stdout + stderr; };
  assert.doesNotMatch(said(), /damaged/);
  put(file, own + '\n[[hooks]]\nname = "next\n');
  assert.match(said(), new RegExp(`Line ${own.split('\n').length + 2} of the settings of Mistral Vibe is damaged`));
  assert.match(w.run('waiting', '--short').stdout, /Mistral Vibe not heard/);
});
