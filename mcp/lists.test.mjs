// One list: agents that wait, reports, and decisions from imported issues or from a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fit, newCalls, quote, readWaits } from './live.mjs';
import { world } from './world.fixture.mjs';

const issue = (number, title, label, state = 'OPEN') => ({ number, title, state, stateReason: state === 'OPEN' ? null : 'COMPLETED', labels: label ? [{ name: label }] : [] });
const load = (w, rows, name = 'studio/site', status = 'active') => spawnSync(process.execPath, [join(import.meta.dirname, 'from-issues.mjs'), name.replace('/', '-'), name, status, '--add'], { env: w.env, encoding: 'utf8', input: JSON.stringify(rows) });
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
  // Those that wait right now come first, then a tool that is not heard, then what was imported, under its own title.
  assert.match(shown, /^Needs your answer\n[^]*(Atlas[^\n]*Claude Code[^\n]*\n[^\n]*letter|letter[^\n]*\n[^\n]*Atlas)[^\n]*\n\nCodex has not reported[^\n]*\n\nFrom your lists\n {2}studio\/site {2}Decide: #3 Pick a cover {2}imported just now\n/);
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
  assert.match(shown, /^From your lists\n {2}Film {2}Decide: Soften the light\? {2}plan\.json, 2 h ago\n {2}Site {2}Decide: #1 A {2}plan\.json, 2 h ago\n {2}Site {2}Decide: #2 B {2}plan\.json, 2 h ago\n/);
  assert.doesNotMatch(shown, /Calm/);
  assert.equal(readFileSync(file, 'utf8'), plan);
  writeFileSync(file, snapshot([project('Film', { next: 'Which music?' })]));
  assert.match(w.run('waiting').stdout, /^From your lists\n {2}Film {2}Decide: Which music\?/);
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
    assert.match(shown, /The list plan\.json cannot be read, so its decisions are not shown\. Run: .*remove '[^\n]*\/plan\.json'/);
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
  assert.match(stdout, /^From your lists\n/);
  assert.doesNotMatch(stdout, /[\x07\x1b]|No news/);
  const rows = readWaits(w.state);
  assert.equal(rows.length, 1);
  const { seen } = newCalls([], undefined, 0);
  assert.equal(newCalls(rows, newCalls(rows, seen, 1000).seen, 9000).calls, 0);
  unlinkSync(file);
  assert.equal(w.run('remove', 'plan.json').status, 0);
  assert.match(w.run('waiting').stdout, /not connected yet/);
});

test('many imported decisions never push a live approval out of a small window', t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  load(w, Array.from({ length: 22 }, (_, i) => issue(i + 1, 'Ticket', needs)));
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' } });
  const { stdout } = w.run('waiting');
  assert.match(stdout, /^Needs an approval\n {2}Atlas [^]*\n\nFrom your lists\n/);
  // A window of 24 lines keeps the approval, and counts only what waits right now.
  const small = fit(stdout, 24, 80, 1);
  assert.match(small, /Atlas[^]*From your lists[^]*more below \(1 waiting in all\)$/);
});

test('two lists of the same name are told apart, and a name alone never removes both', t => {
  const w = world(t), files = ['a', 'b'].map(name => { mkdirSync(join(w.root, name)); return join(realpathSync(w.root), name, 'plan.json'); });
  for (const [i, file] of files.entries()) { writeFileSync(file, snapshot([project('Film ' + i, { next: 'Which music?' })])); w.run('add', file); }
  const both = w.run('waiting').stdout;
  for (const file of files) assert.ok(both.split('Lists: ')[1].includes(file), both);
  renameSync(files[0], files[0] + '.away');
  const shown = w.run('waiting').stdout;
  assert.ok(shown.includes(`remove ${quote(files[0])}`), shown);
  assert.match(shown, /Film 1/);
  const vague = w.run('remove', 'plan.json');
  assert.equal(vague.status, 1);
  assert.match(vague.stderr, /nothing was removed/);
  for (const file of files) assert.ok(vague.stderr.includes(quote(file)));
  assert.match(w.run('waiting').stdout, /Film 1/);
  assert.equal(w.run('remove', files[0]).status, 0);
  const left = w.run('waiting').stdout;
  assert.match(left, /Film 1/);
  assert.doesNotMatch(left, /cannot be read/);
  assert.equal(w.run('remove', 'plan.json').status, 0);
  assert.ok(existsSync(files[1]));
});

test('an import without a decision shows none, whatever its status', t => {
  const w = world(t);
  assert.match(load(w, [], 'studio/site', 'decision').stdout, /0 decisions/);
  assert.doesNotMatch(w.run('waiting').stdout, /Decide/);
  assert.equal(readWaits(w.state).length, 0);
});

test('an imported decision does not hide that the tools reported nothing', t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  w.fire('claude', 'Stop');
  load(w, [issue(3, 'Pick a cover', needs)]);
  assert.match(w.run('waiting').stdout, /^Nothing reported\. Last heard: Claude Code just now\.\n\nFrom your lists\n/);
});

test('many imported decisions never push the silence of a tool out of a small window', t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  load(w, Array.from({ length: 22 }, (_, i) => issue(i + 1, 'Ticket', needs)));
  writeFileSync(w.file('claude'), '{}');
  const calm = w.run('waiting').stdout;
  assert.match(calm, /^Claude Code no longer has the Pelote hooks[^\n]*\n\nNothing reported\.[^\n]*\n\nFrom your lists\n/);
  assert.match(fit(calm, 24, 80), /^Claude Code no longer has/);
  // Also beside a live request, which stays first.
  w.run('report', '--waiting', 'Which headline?', '--project', 'letter');
  assert.match(w.run('waiting').stdout, /^Needs your answer\n[^\n]*letter[^\n]*\n\nClaude Code no longer has the Pelote hooks[^\n]*\n\nFrom your lists\n/);
});

test('a list is removed by any address that leads to it, and a repository in any case', t => {
  const w = world(t), link = join(w.root, 'link');
  mkdirSync(join(w.root, 'real'));
  symlinkSync(join(w.root, 'real'), link);
  const file = join(link, 'plan.json');
  for (const gone of [false, true]) {
    writeFileSync(file, snapshot([project('Film', { next: 'Which music?' })]));
    assert.equal(w.run('add', file).status, 0);
    if (gone) unlinkSync(file);
    assert.equal(w.run('remove', file).status, 0);
    assert.ok(!existsSync(join(w.state, 'lists')));
  }
  load(w, [issue(3, 'Pick a cover', needs)]);
  assert.equal(w.run('remove', 'Studio/Site').status, 0);
  assert.ok(!existsSync(join(w.state, 'lists')));
});
