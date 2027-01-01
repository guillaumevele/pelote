// One list: agents that wait, reports, and decisions from imported issues or from a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { newCalls, quote, readWaits } from './live.mjs';
import { world } from './world.fixture.mjs';

const issue = (number, title, label, state = 'OPEN') => ({ number, title, state, stateReason: state === 'OPEN' ? null : 'COMPLETED', labels: label ? [{ name: label }] : [] });
const load = (w, rows, name = 'studio/site', status = 'active') => spawnSync(process.execPath, [join(import.meta.dirname, 'from-issues.mjs'), name.replace('/', '-'), name, status, '--add'], { env: w.env, encoding: 'utf8', input: JSON.stringify(rows) });
const snapshot = (projects, more) => JSON.stringify({ schema: 'pelote.v1', source: 'local', at: new Date(Date.now() - 7_200_000).toISOString(), projects, ...more });
const project = (name, more) => ({ id: 'x-' + name.toLowerCase(), name, status: 'decision', phase: null, next: null, agents: [], tasks: [], usage: [], machines: [], ...more });
const needs = 'needs-decision';

// The first screen of "waiting --watch" in a real terminal of this size, line by line. It must be too small for everything.
function screen(w, rows, columns) {
  const code = `import fcntl, os, pty, re, select, struct, sys, termios
pid, fd = pty.fork()
if pid == 0:
    fcntl.ioctl(1, termios.TIOCSWINSZ, struct.pack('HHHH', int(sys.argv[1]), int(sys.argv[2]), 0, 0))
    os.execv(sys.argv[3], sys.argv[3:])
out = b''
while not (b'more below' in out and out.endswith(b'\\n')) and select.select([fd], [], [], 20)[0]:
    try: out += os.read(fd, 65536)
    except OSError: break
os.kill(pid, 9)
sys.stdout.write(re.sub(r'\\x1b\\[[\\d;]*[mHJ]', '', out.decode().split('\\x1b[H')[1].split('\\x1b[2J')[0]).replace('\\r', ''))`;
  const { status, stdout, stderr } = spawnSync(python, ['-B', '-c', code, String(rows), String(columns), process.execPath, join(import.meta.dirname, 'pelote.mjs'), 'waiting', '--watch'], { env: w.env, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  return stdout.trimEnd().split('\n');
}
const python = execFileSync('/usr/bin/which', ['python3'], { encoding: 'utf8' }).trim();
const tickets = Array.from({ length: 30 }, (_, i) => issue(i + 1, 'Ticket', needs));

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
  assert.match(shown, /^Needs your answer\n[^]*(Atlas[^\n]*Claude Code[^\n]*\n[^\n]*letter|letter[^\n]*\n[^\n]*Atlas)[^\n]*\n\nCodex has not reported[^\n]*\n\nConnected: [^\n]*\n\nFrom your lists\n {2}studio\/site {2}Decide: #3 Pick a cover {2}imported just now\n/);
  assert.doesNotMatch(shown, /typo|Old one/);
  assert.match(shown, /Lists: studio\/site \(imported just now\)\./);
  assert.equal(w.run('waiting', '--short').stdout, '2 answers, Codex not heard, 1 imported\n');  // A short status bar cuts the end.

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
  assert.match(shown, /^Not connected: [^\n]*\n\nFrom your lists\n {2}Film {2}Decide: Soften the light\? {2}plan\.json, 2 h ago\n {2}Site {2}Decide: #1 A {2}plan\.json, 2 h ago\n {2}Site {2}Decide: #2 B {2}plan\.json, 2 h ago\n/);
  assert.doesNotMatch(shown, /Calm/);
  assert.equal(readFileSync(file, 'utf8'), plan);
  // A file is read, not imported: a script and an agent are told so.
  const film = w.live().projects.find(({ name }) => name === 'Film');
  assert.match(film.phase, /^File dated \d{4}-/);
  assert.doesNotMatch(JSON.stringify(film), /[Ii]mported/);
  writeFileSync(file, snapshot([project('Film', { next: 'Which music?' })]));
  assert.match(w.run('waiting').stdout, /^Not connected: [^\n]*\n\nFrom your lists\n {2}Film {2}Decide: Which music\?/);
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
    assert.match(w.run('waiting', '--short').stdout, /plan\.json not read, 1 imported$/m);
    assert.match(w.run('waiting', '--json').stderr, /The list plan\.json cannot be read/);
    repair();
    assert.match(w.run('waiting').stdout, /Soften the light/);
  }
});

test('a file of the person in the lists folder is never a list of Pelote', t => {
  // PELOTE_HOME may be a folder of the person: a date and a time look like the name of a note.
  const w = world(t), folder = join(w.state, 'lists'), file = join(w.root, 'plan.json');
  writeFileSync(file, snapshot([project('Film', { next: 'Soften the light?' })]));
  mkdirSync(folder, { recursive: true });
  const mine = { '202612301555.json': JSON.stringify({ name: 'archive', file, info: 'mine' }), '202612301556.json': JSON.stringify({ name: 'archive', file: '/home/me/invoice.pdf' }),
    '202612301557.json': JSON.stringify({ name: 'studio/site', snapshot: JSON.parse(readFileSync(file, 'utf8')) }), '202612301558.json': '# notes', '202612301559.json': 'null' };
  for (const [name, text] of Object.entries(mine)) writeFileSync(join(folder, name), text);
  const same = () => { for (const [name, text] of Object.entries(mine)) assert.equal(readFileSync(join(folder, name), 'utf8'), text, name); };
  for (const args of [[], ['--short'], ['--json']]) {
    const { stdout, stderr } = w.run('waiting', ...args);
    assert.doesNotMatch(stdout + stderr, /archive|studio|Soften|not read|cannot be read|imported|2026123015/, args.join());
  }
  for (const name of ['archive', 'studio/site', file, '/home/me/invoice.pdf', ...Object.keys(mine).map(name => join(folder, name))]) assert.equal(w.run('remove', name).status, 1, name);
  same();
  // A list of Pelote beside them is read and taken out as usual.
  w.run('add', file);
  assert.match(w.run('waiting').stdout, /Soften the light/);
  assert.equal(w.run('remove', file).status, 0);
  same();
});

test('a note of Pelote that was cut is said, with its address, and is left to the person', t => {
  const w = world(t), folder = join(w.state, 'lists'), file = join(w.root, 'plan.json');
  writeFileSync(file, snapshot([]));
  w.run('add', file);
  const note = realpathSync(join(folder, readdirSync(folder)[0]));
  for (const length of [0, 12]) {
    writeFileSync(note, readFileSync(note).subarray(0, length));
    assert.ok(w.run('waiting').stdout.includes(`cannot be read, so its decisions are not shown. See the file ${note}`));
    assert.match(w.run('waiting', '--short').stdout, /not read/);
    assert.equal(w.run('remove', note).status, 1);
    assert.ok(existsSync(note));
    w.run('add', file);
    assert.doesNotMatch(w.run('waiting').stdout, /cannot be read/);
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
  // Each cause has its own words, and none sends to a tool that the installed command does not have.
  const why = (text, more = {}) => { writeFileSync(file, text); return w.run('add', file).stderr.trim(); }, project = { id: 'a', name: 'A', status: 'decision', next: null, tasks: [] };
  const none = w.run('add', 'none.json');
  assert.deepEqual([none.status, none.stderr.trim()], [1, `Nothing was added: there is no file at this address: ${join(process.cwd(), 'none.json')}.`]);
  assert.equal(why('{'), 'Nothing was added: this is not JSON, or it has the same key twice.');
  assert.equal(why('[]'), 'Nothing was added: its "schema" is not "pelote.v1".');
  assert.equal(why(snapshot([], { source: 'github' })), 'Nothing was added: its "source" is not "local".');
  assert.equal(why(snapshot([], { at: 'yesterday' })), 'Nothing was added: its "at" is not a date such as 2026-03-10T12:15:00.000Z.');
  assert.equal(why(snapshot({})), 'Nothing was added: its "projects" is not a list.');
  assert.equal(why(snapshot([project, { ...project, status: 'todo' }])), 'Nothing was added: "projects.1.status" is not "decision", "active" or "idle".');
  assert.equal(why(snapshot([null])), 'Nothing was added: "projects.0.name" has no words.');
  assert.equal(why(snapshot([{ ...project, next: ' ' }])), 'Nothing was added: "projects.0.next" has no words. Without a next step, write null.');
  assert.equal(why(snapshot([{ ...project, tasks: [{ title: 'a' }, {}] }])), 'Nothing was added: "projects.0.tasks.1.title" has no words.');
  assert.equal(why(snapshot([{ ...project, tasks: 'a' }])), 'Nothing was added: "projects.0.tasks" is not a list.');
  assert.equal(why(Buffer.from([0x7b, 0xff, 0x7d])), 'Nothing was added: this is not a text in UTF-8.');
  const home = join(w.root, 'kept'), good = join(w.root, 'good.json');
  writeFileSync(good, snapshot([project]));
  mkdirSync(home);
  writeFileSync(join(home, 'lists'), 'mine');
  const barred = spawnSync(process.execPath, [join(import.meta.dirname, 'pelote.mjs'), 'add', good], { env: { ...w.env, PELOTE_HOME: home }, encoding: 'utf8' });
  assert.deepEqual([barred.status, barred.stderr.trim()], [1, `Nothing was added: Pelote cannot write in ${realpathSync(home)} (EEXIST).`]);
  writeFileSync(file, snapshot([], { source: 'demo' }));
  assert.match(w.run('add', file).stderr, /"source" is "demo"/);
  assert.match(w.run('add', w.root).stderr, /not a file, or it is larger than 2 MB/);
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
  assert.match(stdout, /^Not connected: [^\n]*\n\nFrom your lists\n/);
  assert.doesNotMatch(stdout, /[\x07\x1b]|No news/);
  const rows = readWaits(w.state);
  assert.equal(rows.length, 1);
  const { seen } = newCalls([], undefined, 0);
  assert.equal(newCalls(rows, newCalls(rows, seen, 1000).seen, 9000).calls, 0);
  unlinkSync(file);
  assert.equal(w.run('remove', 'plan.json').status, 0);
  assert.match(w.run('waiting').stdout, /not connected yet/);
});

test('a small window cuts the imported lists only, whatever is said about what is live', t => {
  const settings = change => w => { const data = JSON.parse(readFileSync(w.file('claude'), 'utf8')); change(data); writeFileSync(w.file('claude'), JSON.stringify(data)); };
  for (const [spoil, said, clients = ['--claude']] of [
    [() => {}, /^Connected: Claude Code/],
    [() => {}, /^Codex has not reported since connect/, []],
    [w => writeFileSync(w.file('claude'), '{}'), /^Claude Code no longer has the Pelote hooks/],
    [settings(data => delete data.hooks.Stop), /^Some Pelote hooks are missing/],
    [settings(data => { data.disableAllHooks = true; }), /^Hooks are turned off/],
    [w => writeFileSync(w.file('claude'), '{'), /^The settings of Claude Code cannot be read/],
    [w => writeFileSync(w.file('claude'), readFileSync(w.file('claude'), 'utf8').replaceAll('/state/', '/other/')), /another Pelote folder/],
    [w => unlinkSync(join(w.state, 'receive.mjs')), /^Pelote cannot note anything/],
    [w => { for (const name of readdirSync(w.state)) if (/^settings-claude/.test(name)) writeFileSync(join(w.state, name), '{'); }, /^Pelote cannot read its note about Claude Code/],
    [w => { const file = join(w.root, 'plan.json'); writeFileSync(file, snapshot([])); w.run('add', file); unlinkSync(file); }, /^The list plan\.json cannot be read/],
    [w => { const folder = join(w.state, 'reports'), [name] = readdirSync(folder), file = join(folder, name); writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), at: new Date(Date.now() - 7_200_000).toISOString() })); }, /^No news$/]
  ]) {
    const w = world(t);
    w.run('connect', '--yes', ...clients);
    load(w, tickets);
    w.run('report', '--waiting', 'Which headline?', '--project', 'letter');
    w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' } });
    spoil(w);
    const whole = w.run('waiting').stdout.trimEnd().split('\n'), at = whole.indexOf('From your lists'), live = whole.slice(0, at);
    assert.ok(live.some(line => said.test(line)), `${said}\n${whole.join('\n')}`);
    // Nothing but the lists comes after their title.
    assert.ok(whole.slice(at + 1).every(line => /^( {2}studio\/site .*Ticket.*|Lists: .*|)$/.test(line)), whole.join('\n'));
    for (const rows of [24, live.length + 5]) {
      const seen = screen(w, rows, 1000);
      assert.equal(seen.length, rows - 1);
      assert.deepEqual(seen.slice(0, at + 1).map(line => line.replace(/just now|\d+ min ago/, '')), whole.slice(0, at + 1).map(line => line.replace(/just now|\d+ min ago/, '')));
      const shown = seen.filter(line => /Ticket/.test(line)).length;
      assert.ok(shown > 0);
      assert.equal(seen.at(-1), `… more below: ${30 - shown} from your lists`);
    }
  }
});

test('when what is live fills the window, the oldest stays and the rest is counted', t => {
  const w = world(t);
  w.run('connect', '--yes');
  load(w, tickets);
  for (let i = 1; i <= 9; i++) w.run('report', '--waiting', `Question ${i}?`, '--project', 'letter');
  const seen = screen(w, 8, 200);
  assert.match(seen.join('\n'), /^Needs your answer\n[^\n]*Question 1\?[^\n]*\n[^\n]*Question 2\?[^]*Question 5\?[^\n]*\n… more below: 4 waiting, 2 warnings, 30 from your lists$/);
  // At 80 columns too, a long name in the lists never makes the live lines longer.
  load(w, tickets, 'studio-with-a-very-long-name/site-with-a-very-long-name');
  assert.match(screen(w, 21, 80).join('\n'), /Question 9\?  just now\n\n.*has not reported[^]*has not reported[^]*Connected: [^]*\n… more below: \d+ from your lists$/);
  // The last line may take two rows itself: the top never scrolls away.
  const narrow = screen(w, 8, 40);
  assert.equal(narrow[0], 'Needs your answer');
  assert.ok(narrow.reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 40)), 0) < 8, narrow.join('\n'));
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
  w.fire('claude', 'UserPromptSubmit');
  load(w, [issue(3, 'Pick a cover', needs)]);
  assert.match(w.run('waiting').stdout, /^Nothing reported\. Last heard: Claude Code just now\.\n\nConnected: [^\n]*\n\nFrom your lists\n/);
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

test('with lists alone here, a script is told that the tools report to another Pelote folder', t => {
  const w = world(t);
  w.run('connect', '--yes', '--claude');
  w.env.PELOTE_HOME = join(w.root, 'second');
  load(w, [issue(3, 'Pick a cover', needs)]);
  assert.match(w.run('waiting', '--json').stderr, /The settings of Claude Code in use here report to another Pelote folder/);
});

test('a file added through a link follows it each time, also when the link moves', t => {
  const w = world(t), link = join(w.root, 'current');
  for (const [day, next] of [['monday', 'Which music?'], ['tuesday', 'Which cover?']]) {
    mkdirSync(join(w.root, day));
    writeFileSync(join(w.root, day, 'actual.json'), snapshot([project('Film', { next })]));
    symlinkSync('actual.json', join(w.root, day, 'plan.json'));
  }
  symlinkSync('monday', link);
  const added = join(link, 'plan.json');
  assert.match(w.run('add', added).stdout, /^Added: plan\.json/);
  assert.match(w.run('waiting').stdout, /Which music\?/);
  unlinkSync(link);
  symlinkSync('tuesday', link);
  const moved = w.run('waiting').stdout;
  assert.match(moved, /Which cover\?/);
  assert.doesNotMatch(moved, /Which music\?/);
  // Another plan.json has the same name: none is removed for the other.
  mkdirSync(join(w.root, 'other'));
  const other = join(w.root, 'other', 'plan.json');
  writeFileSync(other, snapshot([project('Site', { next: 'Which font?' })]));
  w.run('add', other);
  const vague = w.run('remove', 'plan.json');
  assert.equal(vague.status, 1);
  for (const file of [added, other]) assert.ok(vague.stderr.includes(quote(file)), vague.stderr);
  assert.equal(w.run('remove', added).status, 0);
  const left = w.run('waiting').stdout;
  assert.match(left, /Which font\?/);
  assert.doesNotMatch(left, /Which cover\?/);
});

test('two projects of one name in a file stay two, and an identifier never passes to the other', t => {
  const w = world(t), file = join(w.root, 'plan.json');
  const fr = project('Site', { id: 'site-fr', next: 'Publish in France?' }), uk = project('Site', { id: 'site-uk', next: 'Publish in England?' });
  const ids = projects => {
    writeFileSync(file, snapshot(projects));
    w.run('add', file);
    return Object.fromEntries(JSON.parse(w.run('waiting', '--json').stdout).projects.map(({ id, next }) => [next.split('?')[0], id]));
  };
  const both = ids([fr, uk]);
  assert.deepEqual(Object.keys(both).sort(), ['Decide: Publish in England', 'Decide: Publish in France']);
  assert.notEqual(both['Decide: Publish in England'], both['Decide: Publish in France']);
  // Alone or not, first or last, each keeps its own.
  assert.deepEqual(ids([uk, fr]), both);
  assert.deepEqual({ ...ids([fr]), ...ids([uk]) }, both);
  // The person sees two projects too.
  ids([fr, uk]);
  assert.match(w.run('waiting').stdout, /Site \([0-9a-f]{4}\) {2}Decide: Publish in [^]*Site \([0-9a-f]{4}\) {2}Decide: Publish in /);
});

test('remove never takes out another list than the one meant', t => {
  const w = world(t), root = realpathSync(w.root), here = join(root, 'here'), there = join(root, 'there');
  const remove = name => spawnSync(process.execPath, [join(import.meta.dirname, 'pelote.mjs'), 'remove', name], { cwd: here, env: w.env, encoding: 'utf8' });
  for (const folder of [here, there]) mkdirSync(folder);
  writeFileSync(join(there, 'plan.json'), snapshot([project('Site', { next: 'Green?' })]));
  writeFileSync(join(here, 'actual.json'), snapshot([project('New', { next: 'Release?' })]));
  symlinkSync('actual.json', join(here, 'plan.json'));
  // Here, plan.json leads to one list and is the name of another.
  for (const file of [join(there, 'plan.json'), join(here, 'actual.json')]) w.run('add', file);
  const vague = remove('plan.json');
  assert.equal(vague.status, 1, vague.stdout);
  assert.match(vague.stderr, /^2 lists match, so nothing was removed/);
  for (const file of [join(there, 'plan.json'), join(here, 'actual.json')]) assert.ok(vague.stderr.includes(quote(file)), vague.stderr);
  assert.match(w.run('waiting').stdout, /Release\?[^]*Green\?|Green\?[^]*Release\?/);
  assert.equal(remove('./plan.json').status, 0);
  assert.doesNotMatch(w.run('waiting').stdout, /Release\?/);
  assert.equal(remove('plan.json').status, 0);
  assert.ok(!existsSync(join(w.state, 'lists')));
  // A repository and a file may share their words too.
  mkdirSync(join(here, 'studio'));
  writeFileSync(join(here, 'studio', 'site'), snapshot([project('Film', { next: 'Which music?' })]));
  w.run('add', join(here, 'studio', 'site'));
  load(w, [issue(3, 'Pick a cover', needs)]);
  assert.equal(remove('studio/site').status, 1);
  assert.match(w.run('waiting').stdout, /Pick a cover[^]*Which music\?|Which music\?[^]*Pick a cover/);
});

test('a link whose file is gone is said, and is removed by the address given to add', t => {
  const w = world(t), file = join(w.root, 'actual.json'), link = join(w.root, 'plan.json');
  writeFileSync(file, snapshot([project('Film', { next: 'Which music?' })]));
  symlinkSync('actual.json', link);
  w.run('add', link);
  unlinkSync(file);
  assert.match(w.run('waiting').stdout, /The list plan\.json cannot be read, so its decisions are not shown/);
  assert.match(w.run('waiting', '--short').stdout, /plan\.json not read/);
  assert.equal(w.run('remove', link).status, 0);
  assert.ok(!existsSync(join(w.state, 'lists')));
});

test('one file at two addresses counts once, until they lead to two files', t => {
  const w = world(t), file = join(w.root, 'monday.json'), link = join(w.root, 'today.json');
  writeFileSync(file, snapshot([project('Film', { next: 'Which music?' })]));
  symlinkSync('monday.json', link);
  for (const path of [file, link]) w.run('add', path);
  const shown = w.run('waiting').stdout;
  assert.equal(shown.split('Which music?').length, 2, shown);
  assert.match(shown, /Lists: monday\.json \([^)]*\), today\.json \(/);
  assert.match(w.run('waiting', '--short').stdout, /^1 imported/);
  assert.equal(w.live().projects.length, 1);
  writeFileSync(join(w.root, 'tuesday.json'), snapshot([project('Film', { next: 'Which cover?' })]));
  unlinkSync(link);
  symlinkSync('tuesday.json', link);
  assert.match(w.run('waiting', '--short').stdout, /^2 imported/);
  // Taking one out leaves the decisions of the other.
  unlinkSync(link);
  symlinkSync('monday.json', link);
  assert.equal(w.run('remove', file).status, 0);
  assert.match(w.run('waiting', '--short').stdout, /^1 imported/);
});
