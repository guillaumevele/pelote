// The end of a turn: a question left in plain chat, or an agent that is simply done.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { newCalls, readWaits } from './live.mjs';
import { world } from './world.fixture.mjs';

const stop = (text, extra = {}) => ({ last_assistant_message: text, background_tasks: [], ...extra });
const start = (t, ...options) => { const w = world(t); assert.equal(w.run('connect', '--yes', ...options).status, 0); return w; };
const see = w => w.run('waiting').stdout;
const bar = w => w.run('waiting', '--short').stdout.trim();

for (const client of ['claude', 'codex']) test(`${client}: a plain question is listed when nothing else waits, and the reply clears it`, t => {
  const w = start(t);
  w.fire(client, 'Stop', stop('Tests pass.\n\nShall I open the secret-plan request?'));
  assert.match(see(w), /Asked you in chat\n.*Atlas.*Reply to a question in the chat of/);
  assert.match(bar(w), /^1 answer/);
  assert.equal(w.live().projects[0].status, 'decision');
  for (const name of readdirSync(join(w.state, 'waits'))) assert.doesNotMatch(readFileSync(join(w.state, 'waits', name), 'utf8'), /secret-plan|Tests pass/);
  w.fire(client, 'UserPromptSubmit');
  assert.doesNotMatch(see(w), /Asked you|Turn ended/);
});

test('an agent that finished is shown, without a count, a decision or a sound', t => {
  const w = start(t);
  w.fire('claude', 'Stop', stop('All done.'));
  assert.match(see(w), /Turn ended {2}Atlas just now/);
  assert.doesNotMatch(see(w), /Asked you|Needs/);
  assert.match(see(w), /^Nothing reported\. Last heard: Claude Code just now/m);
  assert.doesNotMatch(bar(w), /answer|approval|check/);
  assert.equal(w.live().projects.length, 0);
  const rows = readWaits(w.state);
  assert.equal(newCalls(rows, newCalls(rows, new Map(), 0).seen, 9000).calls, 0);
});

test('only the last paragraph counts, outside code and links', t => {
  const w = start(t);
  const asks = text => { w.fire('claude', 'Stop', stop(text)); return /Asked you/.test(see(w)); };
  assert.equal(asks('Why did it fail? A typo.\n\nFixed.'), false);
  assert.equal(asks('Done.\n\n```js\na ? b : c\n```'), false);
  assert.equal(asks('Done.\n\n~~~js\na ? b : c\n~~~'), false);
  assert.equal(asks('Done.\n\n~~~js\na ? b : c'), false);
  assert.equal(asks('It takes ~~~5 min. Shall I go on?'), true);
  assert.equal(asks('See https://example.org/?q=1 and `x?.y`.'), false);
  assert.equal(asks('Which one?\n1. Blue\n2. Green'), true);
  assert.equal(asks(undefined), false);
  assert.equal(asks('Sure! Really??'), true);
  assert.equal(asks('?'), true);
  assert.equal(asks('続けますか？'), true);
  assert.equal(asks('继续吗?我建议继续'), true);
  for (const text of ['Done. [Report](./report.html?mode=detail)', 'Done. [Report](<./report.html?>)', 'Done: see ./report.html?mode=detail', 'Done.\n\n    const x = a ? b : c;', 'Done.\n\n\treturn a?.b ?? c;', 'Done. [FAQ: how do I start it?](README.md)', 'Done. [FAQ: how?](guide(2).md)', 'Done:\n\n- one\n\n    const x = a ?? b;']) assert.equal(asks(text), false, text);
  for (const text of ['Shall I send [the report](./report.html?mode=detail)?', 'See ./report.html?mode=detail. Shall I send it?', '1. First\n\n    Shall I go on? I would.', '- All done\n\n    Ready; shall I publish ? (yes/no);', 'Shall I go on?\n\n    Blue or green?']) assert.equal(asks(text), true, text);
});

test('a question just before a list of choices counts, and its choices are never kept', t => {
  const w = start(t, '--show-questions');
  const asks = text => { w.fire('claude', 'Stop', stop(text)); return see(w); };
  for (const list of ['1. Blue key\n2. Green key', '- Blue key\n- Green key', '- Blue key\n\n- Green key', 'A) Blue key\nB) Green key', '**A.** Blue key\n\n**B.** Green key', '| A | B |\n|---|---|\n| Blue key | Green key |'])
    for (const question of ['Which one do you want?', '**Which one do you want?**']) {
      const seen = asks(`All done.\n\n${question}\n\n${list}`);
      assert.match(seen, /Asked you/, list);
      assert.match(seen, /Which one do you want\?/, list);
      assert.doesNotMatch(readFileSync(join(w.state, 'waits', readdirSync(join(w.state, 'waits'))[0]), 'utf8'), /Blue|Green|All done/, list);
    }
  // A choice that asks too, and one with a paragraph of its own.
  for (const list of ['- Blue key?', '- Blue key?\n- Green key?', '1. Blue key\n\n   Made of glass.\n\n2. Green key']) {
    assert.match(asks(`All done.\n\nWhich one do you want?\n\n${list}`), /Asked you[^]*: Which one do you want\?/, list);
    assert.doesNotMatch(readFileSync(join(w.state, 'waits', readdirSync(join(w.state, 'waits'))[0]), 'utf8'), /Blue|Green|All done/, list);
  }
  assert.doesNotMatch(asks('Why did it fail?\n\n  The file was missing.'), /Asked you/);
  assert.match(asks('Two things:\n\n- Keep the blue?'), /: - Keep the blue\?/);
  // The list starts on the very next line, and a choice may hold a question mark of its own.
  for (const list of ['- Blue key\n\n- Green key', '- Blue key?\n\n- Green key', '- Blue key?\n- Green key', '1. Blue key\n   made of glass\n\n2. Green key']) {
    assert.match(asks(`All done.\nWhich one do you want?\n${list}`), /Asked you[^]*: Which one do you want\?/, list);
    assert.doesNotMatch(readFileSync(join(w.state, 'waits', readdirSync(join(w.state, 'waits'))[0]), 'utf8'), /Blue|Green|All done/, list);
  }
  // An explanation before a list, a list that is not at the end, and a list without a question.
  for (const text of ['Is it safe? Yes, because:\n\n- one\n- two', 'Why did it fail?\n\n- The file was missing\n\nAll tests pass.', 'What changed:\n\n- one\n- two', 'Is it done?\n\nYes.\n\n- one']) assert.doesNotMatch(asks(text), /Asked you/, text);
});

for (const [client, name] of [['claude', 'Claude Code'], ['codex', 'Codex']]) test(`${client}: the text of the question is kept only when asked for`, t => {
  const w = start(t, '--show-questions');
  w.fire(client, 'Stop', stop('A private detail.\n\nIt works. Shall I also update the docs?'));
  assert.match(see(w), new RegExp(`Reply in ${name}: Shall I also update the docs\\?`));
  assert.doesNotMatch(readFileSync(join(w.state, 'waits', readdirSync(join(w.state, 'waits'))[0]), 'utf8'), /private detail|It works/);
  w.fire(client, 'Stop', stop('Fine! Go on, really?!?'));
  assert.match(see(w), new RegExp(`Reply in ${name}: Go on, really\\?!\\?`));
  w.fire(client, 'Stop', stop('It works. Shall I also update the docs?'));
  assert.equal(w.run('connect', '--yes').status, 0);
  assert.doesNotMatch(readFileSync(join(w.state, 'waits', readdirSync(join(w.state, 'waits'))[0]), 'utf8'), /update the docs/);
});

test('a prompt sent at once leaves no ghost of the turn before', t => {
  const w = start(t);
  for (let i = 0; i < 8; i++) {
    w.fire('claude', 'Stop', stop('Go on?'), false);
    w.fire('claude', 'UserPromptSubmit', {}, false);
    w.settle();
    assert.doesNotMatch(see(w), /Asked you|Turn ended/, `round ${i}`);
  }
});

test('nothing is said while a helper still works, but a shell left running does not hide the end', t => {
  const w = start(t);
  w.fire('claude', 'Stop', stop('Go on?', { background_tasks: [{ type: 'subagent' }] }));
  assert.doesNotMatch(see(w), /Asked you|Turn ended/);
  w.fire('claude', 'Stop', stop('Go on?', { background_tasks: [{ type: 'shell' }] }));
  assert.match(see(w), /Asked you/);
});

test('an ended turn never hides a real approval, and work that resumes clears it', t => {
  const w = start(t);
  w.fire('claude', 'Stop', stop('Done.'));
  w.fire('claude', 'Notification', { notification_type: 'permission_prompt' });
  assert.match(see(w), /Needs an approval/);
  assert.doesNotMatch(see(w), /Turn ended/);
  w.fire('claude', 'Stop', stop('Done.'));
  w.fire('claude', 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'ls' } });
  assert.doesNotMatch(see(w), /Turn ended|Needs/);
});

test('two sessions keep their own ends', t => {
  const w = start(t);
  w.fire('claude', 'Stop', stop('Which cover?', { session_id: 'left' }));
  w.fire('claude', 'Stop', stop('Done.', { session_id: 'right' }));
  w.fire('claude', 'PostToolUse', { session_id: 'third', tool_name: 'Bash', tool_input: { command: 'ls' } });
  assert.match(see(w), /Asked you in chat/);
  assert.match(see(w), /Turn ended/);
  w.fire('claude', 'SessionEnd', { session_id: 'left' });
  assert.doesNotMatch(see(w), /Asked you/);
  assert.match(see(w), /Turn ended/);
});

test('the question of an ended turn stays for days while its session is open, as the guide says, and connect without the option erases it', async t => {
  const w = start(t, '--show-questions'), waits = join(w.state, 'waits');
  w.fire('claude', 'Stop', stop('Shall I open the request?'));
  const [name] = readdirSync(waits), file = join(waits, name), note = () => JSON.parse(readFileSync(file, 'utf8'));
  const program = join(w.root, 'claude-alive');
  symlinkSync('/bin/bash', program);
  const client = spawn(program, ['-c', 'echo ready; read -r']);
  t.after(() => client.kill());
  await new Promise(done => client.stdout.once('data', done));
  const old = new Date(Date.now() - 3 * 86_400_000);
  writeFileSync(file, JSON.stringify({ ...note(), pid: client.pid, at: old.toISOString() }));
  utimesSync(file, old, old);
  w.fire('claude', 'Stop', stop('Done.', { session_id: 's2' }));
  assert.equal(note().text, 'Shall I open the request?');
  assert.match(readFileSync(join(import.meta.dirname, 'LIMITS.md'), 'utf8'), /in a session that you leave open, that can be days\. If the tool was killed, the next event of any tool removes it after a day\. To erase the texts at once, run `pelote connect` without/);
  w.run('connect', '--yes');
  assert.equal(note().text, undefined);
  // The tool was killed.
  client.kill();
  await new Promise(done => client.once('exit', done));
  utimesSync(file, old, old);
  w.fire('claude', 'Stop', stop('Done.', { session_id: 's2' }));
  assert.ok(!readdirSync(waits).includes(name));
});

test('disconnect leaves none of these notes', t => {
  const w = start(t);
  w.fire('claude', 'Stop', stop('Go on?'));
  assert.equal(w.run('disconnect').status, 0);
  assert.doesNotMatch(readdirSync(w.root, { recursive: true }).join('\n'), /-turn\.json/);
});

test('only the sentence that asks is kept: not the line above, and a file name stays whole', t => {
  const w = start(t, '--show-questions');
  for (const [text, asked, gone] of [
    ['Temporary key = SECRET-1\nShall I go on?', 'Shall I go on?', /SECRET-1/],
    ['**Key = SECRET-1.** Shall I go on?', 'Shall I go on?', /SECRET-1/],
    ['(Key = SECRET-1.) Shall I go on?', 'Shall I go on?', /SECRET-1/],
    ['"SECRET-1." Shall I go on?', 'Shall I go on?', /SECRET-1/],
    ['Fixed. Shall I run `npm test` now?', 'Shall I run … now?', /Fixed/],
    ['Read it. Should I open https://example.com/a first?', 'Should I open … first?', /Read it/],
    ['Key = SECRET-1… Shall I go on?', 'Shall I go on?', /SECRET-1/],
    ['Key = SECRET-1, see https://example.com/a. Shall I go on?', 'Shall I go on?', /SECRET-1/],
    ['Shall I open https://example.com/docs?', 'Shall I open …?', /example/],
    ['Shall I revoke ``SECRET-1`` now?', 'Shall I revoke … now?', /SECRET-1/],
    ['Edited it. Shall I change package.json too?', 'Shall I change package.json too?', /Edited/],
    ['Blue or green?\n1. Blue\n2. Green', 'Blue or green?', /2\. Green/]
  ]) {
    w.fire('claude', 'Stop', stop(text));
    const kept = readWaits(w.state);
    assert.equal(kept.length, 1);
    assert.equal(kept[0].text, asked);
    for (const name of readdirSync(join(w.state, 'waits'))) assert.doesNotMatch(readFileSync(join(w.state, 'waits', name), 'utf8'), gone);
    w.fire('claude', 'UserPromptSubmit');
  }
});

test('finished projects: the latest first, each one once', t => {
  const w = start(t), note = (id, project, minutes) => writeFileSync(join(w.state, 'waits', `claude-${id}-turn.json`), JSON.stringify({
    client: 'claude', folder: readdirSync(w.state).find(name => name.startsWith('settings-claude-')).split('-')[2].slice(0, 12),
    kind: 'turn', asks: false, session: id, project, place: project, at: new Date(Date.now() - minutes * 60_000).toISOString() }));
  note('a1', 'Atlas', 10); note('b', 'Boat', 20); note('a2', 'Atlas', 30);
  assert.match(see(w), /Turn ended {2}Atlas 10 min ago, Boat 20 min ago$/m);
});

test('watch: an agent that finished leaves no number in the title', t => {
  const w = start(t);
  w.fire('claude', 'Stop', stop('All done.'));
  const code = `
    import { pathToFileURL } from 'node:url';
    globalThis.setInterval = () => {};
    process.stdout.isTTY = true;
    await import(pathToFileURL(process.argv[1]));
  `;
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', code, join(import.meta.dirname, 'pelote.mjs'), 'waiting', '--watch', '--bell'],
    { env: { ...w.env, NO_COLOR: '1' }, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  assert.match(stdout, /Turn ended {2}Atlas/);
  assert.doesNotMatch(stdout, /\(1\) Pelote/);
});

test('a reply is heard even when its session is named at the end of a long event', t => {
  const w = start(t);
  w.fire('claude', 'Stop', stop('Shall I go on?'));
  assert.match(see(w), /Asked you in chat/);
  const [{ hooks: [{ command }] }] = JSON.parse(readFileSync(w.file('claude'), 'utf8')).hooks.UserPromptSubmit;
  const late = { hook_event_name: 'UserPromptSubmit', cwd: w.project, prompt: 'x'.repeat(5000), session_id: 's1' };
  assert.equal(spawnSync('/bin/sh', ['-c', command], { env: w.env, input: JSON.stringify(late) }).status, 0);
  w.settle();
  assert.doesNotMatch(see(w), /Asked you in chat/);
});

test('the end of a turn is heard however the tool spaces its JSON', t => {
  for (const client of ['claude', 'codex']) for (const gap of [':', ': ', ' : ', ':  ', '\n\t:\r\n  ']) {
    const w = start(t);
    const input = JSON.stringify({ session_id: 's1', cwd: w.project, ...stop('Shall I go on?'), hook_event_name: 'Stop' }).replace('"hook_event_name":', '"hook_event_name"' + gap);
    assert.equal(JSON.parse(input).hook_event_name, 'Stop');
    const [{ hooks: [{ command }] }] = JSON.parse(readFileSync(w.file(client), 'utf8')).hooks.Stop;
    assert.equal(spawnSync('/bin/sh', ['-c', command], { env: w.env, input }).status, 0);
    w.settle();
    assert.match(see(w), /Asked you in chat/, client + JSON.stringify(gap));
  }
});

test('without any process to look at, a question in chat stays to check, and an agent that is done goes', t => {
  const w = start(t), file = name => join(w.state, 'waits', name), only = () => readdirSync(join(w.state, 'waits')).find(name => name.endsWith('.json'));
  for (const [text, left] of [['Shall I go on?', 1], ['All done.', 0]]) {
    w.fire('claude', 'Stop', stop(text));
    const wait = { ...JSON.parse(readFileSync(file(only()), 'utf8')), pid: null, started: null, at: new Date(Date.now() - 61 * 60_000).toISOString() };
    writeFileSync(file(only()), JSON.stringify(wait));
    const rows = readWaits(w.state);
    assert.deepEqual([rows.length, rows.every(row => row.quiet)], [left, true], text);
    // Under one title only.
    assert.equal(see(w).split('Atlas').length - 1, left, text);
    w.fire('claude', 'UserPromptSubmit');
  }
});
