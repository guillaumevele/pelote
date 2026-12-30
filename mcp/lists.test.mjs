// One list: agents that wait, reports, and decisions from imported issues or from a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { newCalls, readWaits } from './live.mjs';
import { world } from './world.fixture.mjs';

const issue = (number, title, label, state = 'OPEN') => ({ number, title, state, stateReason: state === 'OPEN' ? null : 'COMPLETED', labels: label ? [{ name: label }] : [] });
const load = (w, rows, name = 'studio/site') => spawnSync(process.execPath, [join(import.meta.dirname, 'from-issues.mjs'), name.replace('/', '-'), name, 'active', '--add'], { env: w.env, encoding: 'utf8', input: JSON.stringify(rows) });
const snapshot = (projects, more) => JSON.stringify({ schema: 'pelote.v1', source: 'local', at: new Date(Date.now() - 7_200_000).toISOString(), projects, ...more });
const project = (name, more) => ({ id: 'x-' + name.toLowerCase(), name, status: 'decision', phase: null, next: null, agents: [], tasks: [], usage: [], machines: [], ...more });
const needs = 'needs-decision';

test('agents, reports and imported issues share one list, and each goes when it is settled', async t => {
  const w = world(t);
  w.run('connect', '--yes');
  const before = w.run('waiting').stdout;
  assert.doesNotMatch(before, /Lists/);
  assert.equal(load(w, [issue(3, 'Pick a cover', needs), issue(4, 'Fix a typo'), issue(5, 'Old one', needs, 'CLOSED')]).status, 0);
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'x' }] } });
  const id = w.run('report', '--waiting', 'Which headline?', '--project', 'letter').stdout.trim();
  const shown = w.run('waiting').stdout;
  // Those that wait right now come first, then what was imported.
  assert.match(shown, /^Needs your answer\n[^]*(Atlas[^\n]*Claude Code[^\n]*\n[^\n]*letter|letter[^\n]*\n[^\n]*Atlas)[^\n]*\n {2}studio\/site {2}Decide: #3 Pick a cover {2}imported just now\n/);
  assert.doesNotMatch(shown, /typo|Old one/);
  assert.match(shown, /Lists: studio\/site \(imported just now\)\./);
  assert.equal(w.run('waiting', '--short').stdout.trim().split(', ').slice(0, 2).join(), '2 answers,1 imported');

  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, 'server.mjs')], env: w.env }));
  t.after(() => client.close());
  const list = async () => (await client.callTool({ name: 'pelote_list_projects', arguments: { status: 'decision' } })).structuredContent;
  const seen = await list(), site = seen.projects.find(p => p.name === 'studio/site');
  assert.deepEqual(seen.projects.map(p => p.name).sort(), ['Atlas', 'letter', 'studio/site']);
  assert.match(site.phase, /^Imported at \d{4}-/);
  assert.equal(site.next, 'Decide: #3 Pick a cover. Imported, so it may be settled since.');
  assert.match(seen.connected, /Lists: studio\/site\.$/);

  w.fire('claude', 'PostToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'x' }] } });
  w.run('report', '--done', id);
  assert.deepEqual((await list()).projects.map(p => p.name), ['studio/site']);
  assert.equal(load(w, [issue(3, 'Pick a cover', needs, 'CLOSED')]).status, 0);
  assert.deepEqual((await list()).projects, []);
  assert.match(w.run('waiting').stdout, /^Nothing reported\./m);
  assert.equal(w.run('remove', 'studio/site').status, 0);
  assert.ok(!existsSync(join(w.state, 'lists')));
  assert.doesNotMatch(w.run('waiting').stdout, /Lists/);
});

test('a file is read again each time, and never changed', t => {
  const w = world(t), file = join(w.root, 'plan.json');
  const plan = snapshot([project('Film', { next: 'Soften the light?' }), project('Site', { next: '#1 A · #2 B', tasks: [{ title: '#1 A', status: 'waiting' }, { title: '#2 B', status: 'waiting' }, { title: 'C', status: 'todo' }] }),
    project('Calm', { status: 'active', next: 'Go on' })]);
  writeFileSync(file, plan);
  const { status, stdout } = w.run('add', file);
  assert.equal(status, 0);
  assert.match(stdout, /plan\.json[^]*3 decisions/);
  const shown = w.run('waiting').stdout;
  assert.match(shown, /^Needs your answer\n {2}Film {2}Decide: Soften the light\? {2}plan\.json, 2 h ago\n {2}Site {2}Decide: #1 A {2}plan\.json, 2 h ago\n {2}Site {2}Decide: #2 B {2}plan\.json, 2 h ago\n/);
  assert.doesNotMatch(shown, /Calm/);
  assert.equal(readFileSync(file, 'utf8'), plan);
  writeFileSync(file, snapshot([project('Film', { next: 'Which music?' })]));
  assert.match(w.run('waiting').stdout, /^Needs your answer\n {2}Film {2}Decide: Which music\?/);
  // The same file twice is one list.
  w.run('add', file);
  assert.equal(readdirSync(join(w.state, 'lists')).length, 1);
  assert.equal(w.run('disconnect').status, 0);
  assert.ok(existsSync(file));
  assert.ok(!existsSync(w.state));
});

test('a list that cannot be read is said, and hides nothing else', t => {
  const w = world(t), file = join(w.root, 'plan.json');
  writeFileSync(file, snapshot([project('Film', { next: 'Soften the light?' })]));
  w.run('add', file);
  load(w, [issue(3, 'Pick a cover', needs)]);
  const away = join(w.root, 'away');
  for (const [spoil, repair] of [[() => renameSync(file, away), () => renameSync(away, file)],
    [() => writeFileSync(file, '{'), () => writeFileSync(file, snapshot([project('Film', { next: 'Soften the light?' })]))]]) {
    spoil();
    const shown = w.run('waiting').stdout;
    assert.match(shown, /#3 Pick a cover/);
    assert.match(shown, /The list plan\.json cannot be read, so its decisions are not shown\. Run: .*remove 'plan\.json'/);
    assert.match(w.run('waiting', '--short').stdout, /1 imported.*plan\.json not read/);
    assert.match(w.run('waiting', '--json').stderr, /The list plan\.json cannot be read/);
    repair();
    assert.match(w.run('waiting').stdout, /Soften the light/);
  }
});

test('what is not a list of real decisions is refused', t => {
  const w = world(t), file = join(w.root, 'plan.json');
  for (const text of ['{', '{}', snapshot([], { source: 'demo' }), snapshot([{ name: 'x' }]), snapshot([], { at: 'yesterday' })]) {
    writeFileSync(file, text);
    const { status, stderr } = w.run('add', file);
    assert.equal(status, 1, text);
    assert.match(stderr, /Nothing was added/);
  }
  assert.equal(w.run('add', join(w.root, 'none')).status, 1);
  assert.equal(w.run('add').status, 2);
  assert.equal(w.run('remove', 'none').status, 1);
  assert.ok(!existsSync(w.state));
  // A refused import leaves the one before.
  load(w, [issue(3, 'Pick a cover', needs)]);
  assert.equal(load(w, [{ nope: 1 }]).status, 1);
  assert.match(w.run('waiting').stdout, /#3 Pick a cover/);
});

test('an imported decision never rings, never turns into silence, and cannot drive the terminal', t => {
  const w = world(t), file = join(w.root, 'plan.json');
  writeFileSync(file, snapshot([project('Fi\x1b[2Jlm', { next: 'Red\x07 or\x1b[2J blue?' })], { at: '2026-01-01T00:00:00.000Z' }));
  w.run('add', file);
  const { stdout } = w.run('waiting');
  assert.match(stdout, /^Needs your answer\n/);
  assert.doesNotMatch(stdout, /[\x07\x1b]|No news/);
  const rows = readWaits(w.state);
  assert.equal(rows.length, 1);
  const { seen } = newCalls([], undefined, 0);
  assert.equal(newCalls(rows, newCalls(rows, seen, 1000).seen, 9000).calls, 0);
  unlinkSync(file);
  assert.equal(w.run('remove', 'plan.json').status, 0);
  assert.match(w.run('waiting').stdout, /not connected yet/);
});
