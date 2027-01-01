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
    assert.doesNotMatch(out.stderr, /^Usage/, words.join(' '));
  }
  for (const [words, why] of [[[], 'After report, give --waiting with what is asked, or --done with an identifier.'], [['Which?'], 'After report, give --waiting with what is asked, or --done with an identifier.'], [['--waiting', 'a', '--chocie', 'b'], 'Unknown option for report: --chocie'],
    [['--waiting', 'a', 'b'], 'Not expected here: b. Put each text in quotes.'], [['--waiting', 'a', '--choice'], 'After --choice, give words.'], [['--waiting', 'a', '--project', ''], 'After --project, give words.'], [['--done'], 'After --done, give the identifier that "report" printed.'],
    [['--waiting', 'a', '--waiting', 'b'], 'Give --waiting only once.'], [['--done', 'a', '--project', 'b'], 'Use --done alone, with one identifier.'], [['--choice', 'b'], 'After report, give --waiting with what is asked, or --done with an identifier.']]) {
    const lines = w.run('report', ...words).stderr.trim().split('\n');
    assert.deepEqual([lines[0], lines.length], [why, 2]);
    assert.match(lines[1], /^For every command: .* --help$/);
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

test('disconnect, report and --done never erase a file that Pelote did not write', t => {
  const w = world(t), old = new Date(Date.now() - 48 * 3_600_000);
  const plan = JSON.stringify({ schema: 'pelote.v1', source: 'local', at: '2026-12-30T10:00:00.000Z', projects: [] });
  // PELOTE_HOME may be a folder of the person: a date and a time look like an identifier.
  const mine = ['reports', 'lists'].flatMap(folder => [['202612301555.json', plan], ['202612301556.json', '{'], ['202612301557.json.new', plan], ['202612301558.json', '[]']].map(([name, text]) => {
    mkdirSync(join(w.state, folder), { recursive: true });
    const path = join(w.state, folder, name);
    writeFileSync(path, text);
    utimesSync(path, old, old);
    return [path, text];
  }));
  const same = () => { for (const [path, text] of mine) assert.equal(readFileSync(path, 'utf8'), text, path); };
  const list = join(w.root, 'plan.json');
  writeFileSync(list, plan);
  assert.equal(w.run('add', list).status, 0);
  const id = open(w, 'Which headline?');
  // Left by a report that was killed while writing.
  writeFileSync(join(w.state, 'reports', 'abcdefabcdef.json.new'), readFileSync(file(w, id)).subarray(0, 30));
  assert.equal(w.run('report', '--done', '202612301555').status, 1);
  assert.doesNotMatch(w.run('waiting').stdout, /202612301555/);
  same();
  const out = w.run('disconnect').stdout;
  assert.match(out, /^Reports: erased\.\nLists: forgotten\./);
  same();
  // Everything of Pelote is gone.
  assert.equal(readdirSync(join(w.state, 'reports')).length + readdirSync(join(w.state, 'lists')).length, mine.length);
  assert.doesNotMatch(w.run('disconnect').stdout, /erased|forgotten/);
  same();
});

test('the name of the folder you are in means its project, not every folder of that name', t => {
  const w = world(t), here = process.cwd();
  const at = (repository, ...words) => {
    mkdirSync(join(w.root, repository, '.git'), { recursive: true });
    mkdirSync(join(w.root, repository, 'src'), { recursive: true });
    process.chdir(join(w.root, repository, 'src'));
    try { return open(w, ...words); } finally { process.chdir(here); }
  };
  const ids = ['alpha', 'omega'].map(name => at(name, `Ship ${name}?`, '--project', 'src'));
  const seen = () => w.live().projects.map(({ name, next }) => `${name}: ${next}`).sort();
  assert.deepEqual(seen(), ['alpha: Reported: Ship alpha?', 'omega: Reported: Ship omega?']);
  // It joins what waits in that project without a name.
  ids.push(at('alpha', 'And the logo?'));
  assert.equal(w.live().projects.length, 2);
  for (const id of ids) assert.equal(w.run('report', '--done', id).status, 0);
  assert.deepEqual(seen(), []);
});

test('a wait that cannot be read is said everywhere, and one that ended is not', async t => {
  if (process.getuid() === 0) return t.skip('root reads everything');
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' } });
  const id = open(w, 'Which headline?');
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, 'server.mjs')], env: w.env }));
  t.after(() => client.close());
  const notes = async () => (await client.callTool({ name: 'pelote_list_projects', arguments: {} })).structuredContent.notes ?? [];
  const wait = join(w.state, 'waits', readdirSync(join(w.state, 'waits'))[0]);
  for (const path of [file(w, id), wait]) {
    assert.doesNotMatch(w.run('waiting').stdout + w.run('waiting', '--short').stdout + await notes(), /not read|cannot be read/);
    const whole = readFileSync(path);
    for (const [spoil, repair] of [[() => chmodSync(path, 0), () => chmodSync(path, 0o600)], [() => writeFileSync(path, '{'), () => writeFileSync(path, whole)]]) {
      spoil();
      const shown = w.run('waiting').stdout;
      assert.match(shown, /A wait cannot be read, so it is not shown/);
      assert.ok(shown.includes(path), shown);
      assert.match(w.run('waiting', '--short').stdout, /^1 (answer|approval), .*1 wait not read/);
      assert.match(w.run('waiting', '--json').stderr, /A wait cannot be read/);
      const [note] = (await notes()).filter(line => /cannot be read/.test(line));
      assert.ok(note && !note.includes(w.root), note);
      repair();
    }
  }
});
