// The small things that a person types or reads first: the version, a mistyped option, the line to install, the screen where one says yes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { world } from './world.fixture.mjs';

const guides = ['../README.md', 'README.md', '../PHONE.md'].map(name => [name, readFileSync(join(import.meta.dirname, name), 'utf8')]);
const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'));

test('--version gives the version and nothing else', t => {
  const w = world(t);
  for (const option of ['--version', '-v']) {
    const { status, stdout, stderr } = w.run(option);
    assert.deepEqual([status, stdout, stderr], [0, version + '\n', '']);
  }
});

test('a command or an option that does not exist is named before the help', t => {
  const w = world(t), first = (...args) => { const { status, stdout, stderr } = w.run(...args); assert.deepEqual([status, stdout], [2, ''], args.join(' ')); return stderr.split('\n')[0]; };
  assert.equal(first('wating'), 'Unknown command: wating');
  assert.equal(first('waiting', '--wacth'), 'Unknown option for waiting: --wacth');
  assert.equal(first('open', '--port', '99999'), 'After --port, give a number from 0 to 65535.');
  assert.equal(first('waiting', '--bell'), 'Use --bell with --watch.');
  assert.equal(first('waiting', '--short', '--json'), 'Use one of --watch, --short and --json at a time.');
  // What was typed may hold signs that a terminal obeys.
  assert.match(first('\x1b[2Jopen'), /^Unknown command: +\[2Jopen$/);
  assert.match(first(), /^Usage: /);
  // The cause is the first of two lines: nothing pushes it out of sight.
  assert.match(w.run('waiting', '--wacth').stderr, /^[^\n]+\nFor this command: .* waiting --help\n$/);
  assert.match(w.run('wating').stderr, /^[^\n]+\nFor every command: .* --help\n$/);
});

test('the help fits in 80 columns, and the one of a command says nothing of the others', t => {
  const w = world(t), run = (...args) => { const { status, stdout } = w.run(...args); assert.equal(status, 0, args.join(' ')); return stdout; };
  symlinkSync(join(import.meta.dirname, 'pelote.mjs'), join(w.root, 'bin/pelote'));
  const all = spawnSync(process.execPath, [join(w.root, 'bin/pelote'), '--help'], { env: w.env, encoding: 'utf8' }).stdout;
  assert.deepEqual(all.split('\n').filter(line => line.length > 80), []);
  const commands = [...new Set([...all.matchAll(/^ {2}([a-z]+)\b/gm)].map(([, command]) => command))];
  assert.equal(commands.length, 13);
  for (const command of commands) {
    const text = run(command, '--help');
    assert.deepEqual([...new Set([...text.matchAll(/^ {2}([a-z]+)\b/gm)].map(([, one]) => one))], [command]);
  }
  assert.match(run('ask', '--help'), /--alt WORDS/);
});

test('words that look like options of "waiting" stay words elsewhere', t => {
  const { status, stdout } = world(t).run('ask', 'Which?', '--text', '--short', '--text', '--json');
  assert.equal(status, 0);
  assert.match(stdout, /^[0-9a-f]{24}\n$/);
});

test('every address to install names the version of this code', () => {
  const tag = `pelote-cli@${version}`;
  for (const [name, text] of guides) for (const [, found] of text.matchAll(/npm install -g ([^\s`]*pelote[^\s`]*)/g)) assert.equal(found, tag, name);
  for (const [name, text] of guides) for (const [, found] of text.matchAll(/npx ([^\s`]*pelote[^\s`]*)/g)) assert.equal(found, 'pelote-cli@latest', name);
  // npx obeys the folder it starts in, and that folder may come from a stranger.
  for (const [name, text] of guides) for (const [found] of text.matchAll(/.{0,12}npx (?:--|pelote)[^\n]*/g)) assert.match(found, /(?<!nohup )cd && (?:nohup )?npx /, `${name}: ${found}`);
  assert.ok(guides[0][1].includes(tag) && guides[1][1].includes(tag));
  assert.ok(guides[1][1].includes(`--branch v${version} `));
  assert.match(readFileSync(join(import.meta.dirname, '../CHANGELOG.md'), 'utf8'), new RegExp(`^## ${version}$`, 'm'));
});

test('the screen where one says yes gives a short way back once Pelote is installed', t => {
  const w = world(t, { codex: null });
  symlinkSync(join(import.meta.dirname, 'pelote.mjs'), join(w.root, 'bin', 'pelote'));
  delete w.env.PELOTE_HOME;
  const connect = () => spawnSync(process.execPath, [join(w.root, 'bin', 'pelote'), 'connect', '--yes'], { env: w.env, encoding: 'utf8' }).stdout;
  const said = connect();
  assert.match(said, /until "pelote disconnect" puts them back/);
  // Each place uses its own title.
  assert.match(said, /under "Waiting for you" in the browser, or "Needs your answer" in the terminal/);
});

test('nothing calls a turn that ended a finished work', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  w.fire('claude', 'Stop', { last_assistant_message: 'Should I push this to main?\n\nI will wait for your go-ahead.' });
  const said = w.run('waiting').stdout + w.run('waiting', '--json').stdout + w.run('demo').stdout;
  assert.match(said, /Turn ended {2}Atlas just now/);
  assert.doesNotMatch(said, /finished/i);
});

test('Pelote does not say more than it does', t => {
  const read = name => readFileSync(join(import.meta.dirname, name), 'utf8');
  // "open" notes its own process number.
  for (const name of ['open.mjs', 'pelote.mjs']) assert.doesNotMatch(read(name), /your sessions and changes nothing/, name);
  // The end of a turn is read, and a question in plain text is guessed there.
  assert.doesNotMatch(read('server.mjs'), /plain text is not detected/);
  // The installed command cannot refresh: that needs the packages of a copy of the code.
  assert.doesNotMatch(read('from-issues.mjs'), /with "pelote refresh"/);
});
