import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { decodeSnapshot } from './contract.mjs';
import { world } from './world.fixture.mjs';

const open = (w, ...words) => {
  const out = w.run('report', '--waiting', ...words);
  assert.deepEqual([out.status, out.stderr], [0, '']);
  assert.match(out.stdout, /^[0-9a-f]{12}\n$/);
  return out.stdout.trim();
};
const file = (w, id) => join(w.state, 'reports', id + '.json');
const age = (w, id, hours) => {
  const row = JSON.parse(readFileSync(file(w, id), 'utf8')), at = new Date(Date.now() - hours * 3_600_000);
  writeFileSync(file(w, id), JSON.stringify({ ...row, at: at.toISOString() }));
  utimesSync(file(w, id), at, at);
};

test('a report opens a wait, --done closes it, without any client connected', t => {
  const w = world(t);
  const id = open(w, 'Which headline?', '--project', 'site', '--choice', 'Short', '--choice', 'Long');
  assert.match(w.run('waiting').stdout, /^Needs your answer\n {2}site {2}Reported: Which headline\? \(Short \/ Long\) {2}just now\n\nNot connected: Claude Code, Codex\./);
  assert.equal(w.run('waiting', '--short').stdout, '1 answer\n');
  const { projects: [row, ...others] } = decodeSnapshot(w.run('waiting', '--json').stdout);
  assert.deepEqual([row.name, row.status, row.next, others], ['site', 'decision', 'Reported: Which headline? (Short / Long)', []]);
  assert.equal(statSync(file(w, id)).mode & 0o777, 0o600);
  assert.equal(statSync(join(w.state, 'reports')).mode & 0o777, 0o700);
  assert.deepEqual([w.run('report', '--done', id).status, w.run('report', '--done', id).status], [0, 1]);
  assert.match(w.run('waiting').stdout, /^Nothing reported\.\n/);
  // No tool is heard: an empty status bar would look calm.
  assert.equal(w.run('waiting', '--short').stdout, 'Pelote: not connected\n');
  assert.ok(!existsSync(join(w.root, 'claude')) && !existsSync(join(w.root, 'codex')));
});

test('a report joins the waits of its folder, and disconnect erases it', t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' } });
  const here = process.cwd();
  process.chdir(join(w.project, 'src'));
  try { open(w, 'Ship it?'); open(w, 'And the logo?', '--project', 'Atlas'); } finally { process.chdir(here); }
  const { projects } = w.live();
  assert.deepEqual(projects.map(p => [p.name, p.status, p.agents.length]), [['Atlas', 'decision', 3]]);
  open(w, 'Elsewhere', '--project', 'Atlas');
  assert.deepEqual(w.live().projects.map(p => /^Atlas \([0-9a-f]{4}\)$/.test(p.name)), [true, true]);
  // The end of a client session leaves reports alone.
  w.fire('claude', 'SessionEnd');
  assert.equal(readdirSync(join(w.state, 'reports')).length, 3);
  assert.match(w.run('disconnect').stdout, /^Reports: erased\.\nClaude Code: settings back/);
  assert.ok(!existsSync(w.state));
});

test('disconnect erases reports when no client was connected', t => {
  const w = world(t);
  open(w, 'Still there?');
  const out = w.run('disconnect');
  assert.equal(out.status, 0);
  assert.match(out.stdout, /^Reports: erased\.\n/);
  assert.doesNotMatch(out.stdout, /was not connected/);
  assert.ok(!existsSync(w.state));
});

test('a report that nobody closes becomes "No news", then the next one removes it', t => {
  const w = world(t), old = open(w, 'Forgotten?', '--project', 'site');
  age(w, old, 1.1);
  assert.match(w.run('waiting').stdout, /^No news\n {2}site {2}Reported more than an hour ago, and not closed: Forgotten\? {2}1 h ago/);
  assert.equal(w.live().projects[0].status, 'idle');
  assert.equal(w.run('waiting', '--short').stdout, '1 to check\n');
  age(w, old, 25);
  const next = open(w, 'New one');
  assert.deepEqual(readdirSync(join(w.state, 'reports')), [next + '.json']);
});

test('a long text or control characters never reach the terminal', t => {
  const w = world(t);
  open(w, '\x1b]0;owned\x07\n\nFirst\u202e line\r\n' + '👩'.repeat(500), '--project', 'a\x1b[2Jb', '--choice', '\x07A');
  const [row] = w.live().projects;
  assert.equal(row.name, 'a [2Jb');
  assert.match(row.next, /^Reported: \]0;owned First line 👩+… \(A\)$/u);
  assert.ok([...row.next].length < 225);
  assert.doesNotMatch(w.run('waiting').stdout, /[\x00-\x09\x0b-\x1f\u202e]/);
});

test('words that make no sense write nothing', t => {
  const w = world(t);
  for (const words of [[], ['--waiting'], ['--waiting', ''], ['--waiting', ' \x07 '], ['--waiting', 'a', '--waiting', 'b'], ['--done', 'a', '--project', 'b'],
    ['--project', 'b'], ['--choice', 'b'], ['--waiting', 'a', '--project', ''], ['--waiting', 'a', 'b'], ['--other', 'a']]) {
    const out = w.run('report', ...words);
    assert.deepEqual([out.status, out.stdout], [2, ''], words.join(' '));
    assert.match(out.stderr, /^Usage/);
  }
  assert.equal(w.run('report', '--waiting', '--help').status, 0);  // A text may look like an option.
  assert.equal(w.run('report', '--help').status, 0);
  for (const id of ['../../x', 'nothing', '0'.repeat(12)]) assert.equal(w.run('report', '--done', id).status, 1);
});

test('forty reports at once are all kept, and close one by one', async t => {
  const w = world(t);
  const cli = join(import.meta.dirname, 'pelote.mjs');
  const run = (...words) => new Promise(done => {
    let out = '';
    const child = spawn(process.execPath, [cli, 'report', ...words], { env: w.env });
    child.stdout.on('data', data => out += data).on('end', () => done(out.trim()));
  });
  const ids = await Promise.all(Array.from({ length: 40 }, (_, i) => run('--waiting', `Question ${i}`, '--project', 'site')));
  assert.equal(new Set(ids).size, 40);
  const [row] = w.live().projects;
  assert.equal(row.agents.length, 40);
  assert.match(row.next, / And 35 more\.$/);
  await Promise.all(ids.map(id => run('--done', id)));
  assert.deepEqual(readdirSync(join(w.state, 'reports')), []);
});

test('a folder that cannot be written is said, and damaged files are skipped', t => {
  const w = world(t), folder = join(w.state, 'reports');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'a'.repeat(12) + '.json'), '{');
  writeFileSync(join(folder, 'b'.repeat(12) + '.json'), '{"project":"x","place":"../..","at":"2026-01-01","text":"y"}');
  assert.deepEqual(w.live().projects, []);
  if (process.getuid() === 0) return;
  chmodSync(folder, 0o500);
  try {
    const out = w.run('report', '--waiting', 'Hello');
    assert.deepEqual([out.status, out.stdout], [1, '']);
    assert.match(out.stderr, /^Pelote could not note this in .* \(EACCES\)\.\n$/);
  } finally { chmodSync(folder, 0o700); }
});

test('an agent reads a report through the server, like any other wait', async t => {
  const w = world(t), id = open(w, 'Which headline?', '--project', 'site');
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, 'server.mjs')], env: w.env }));
  t.after(() => client.close());
  const list = async () => (await client.callTool({ name: 'pelote_list_projects', arguments: { status: 'decision' } })).structuredContent;
  const first = await list();
  assert.deepEqual([first.source, first.connected, first.projects.map(p => p.name)], ['local', 'Not connected: Claude Code, Codex.', ['site']]);
  w.run('report', '--done', id);
  const after = await list();
  assert.deepEqual([after.source, after.projects], ['local', []]);
});
