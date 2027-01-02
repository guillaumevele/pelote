// "pelote setup": what it adds, what it refuses to touch, and that "disconnect" leaves nothing of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { program } from './programs.mjs';
import { chmodSync, cpSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { firstTry, skill, skillName, typed } from './setup.mjs';
import { world } from './world.fixture.mjs';

const cli = join(import.meta.dirname, 'pelote.mjs');
const all = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).map(one => { const path = join(one.parentPath, one.name); return path + (one.isFile() ? ' ' + createHash('sha256').update(readFileSync(path)).digest('hex') : one.isSymbolicLink() ? ' -> ' + readlinkSync(path) : ''); }).sort();
// As npm installs it: a folder of its own, and a link called "pelote" on PATH. The space is on purpose.
function installed(t, { name = 'pelote a test-', ...more } = {}) {
  const w = world(t, { ...more, name }), place = join(realpathSync(w.root), 'npm/lib/node_modules/pelote-cli'), link = join(w.root, 'bin', 'pelote'), file = join(place, 'mcp/pelote.mjs');
  mkdirSync(place, { recursive: true });
  cpSync(import.meta.dirname, join(place, 'mcp'), { recursive: true, filter: from => !/\/(node_modules|extras)$|\.(test|fixture)\.mjs$/.test(from) });
  cpSync(join(import.meta.dirname, '../package.json'), join(place, 'package.json'));
  symlinkSync(file, link);
  const run = (...args) => spawnSync(process.execPath, [link, ...args], { env: w.env, encoding: 'utf8' });
  const claude = join(w.env.CLAUDE_CONFIG_DIR, 'skills', skillName, 'SKILL.md'), codex = join(w.root, '.agents/skills', skillName, 'SKILL.md'), rules = join(w.env.CODEX_HOME, 'rules/pelote.rules');
  const words = ['/usr/bin/env', '-i', `HOME=${w.root}`, `PELOTE_HOME=${join(realpathSync(w.root), 'state')}`, process.execPath, file, 'ask'];
  return { ...w, link, run, claude, codex, rules, words, files: [claude, codex, rules], before: all(w.root) };
}

test('each file and each line is shown first, and without a yes nothing is written', t => {
  const w = installed(t), { status, stdout } = w.run('setup');
  assert.equal(status, 1);
  assert.match(stdout, /Nothing was changed\. Run it in a terminal/);
  assert.deepEqual(all(w.root), w.before);
  assert.equal(w.run('setup', '--yes').status, 0);
  for (const file of w.files) {
    assert.ok(stdout.includes(file), file);
    // The last line is announced: it holds the mark of the others.
    for (const line of readFileSync(file, 'utf8').trimEnd().split('\n').slice(0, -1)) assert.ok(stdout.includes(`  | ${line}`.trimEnd() + '\n'), line);
  }
  assert.match(stdout, /Each file also gets a last line/);
  assert.match(stdout, /Codex will run "pelote ask" without asking you, in all your projects, outside its sandbox\. It can show you any image that your account can read\./);
  assert.match(stdout, /This adds no hook/);
});

// In a real terminal: types these answers, each once its question is there, and gives back what was shown.
const typing = (w, ...answers) => {
  const code = `import os, pty, select, sys
pid, fd = pty.fork()
if pid == 0: os.execv(sys.argv[2], sys.argv[2:])
out, answers = b'', sys.argv[1].split('|')
asked = 0
while select.select([fd], [], [], 20)[0]:
    try: part = os.read(fd, 65536)
    except OSError: break
    if not part: break
    out += part
    if out.count(b'[y/N]') > asked and asked < len(answers): os.write(fd, answers[asked].encode()); asked += 1
code = os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1])
sys.stdout.write(out.decode())
sys.exit(code if code >= 0 else 128 - code)`;
  return spawnSync('python3', ['-B', '-c', code, answers.join('|'), process.execPath, w.link, 'setup'], { env: { ...process.env, ...w.env, PATH: w.env.PATH + ':' + process.env.PATH }, encoding: 'utf8', timeout: 60_000 });
};

test('in a terminal, only a yes writes: not "no", nor Enter, nor Ctrl D, nor Ctrl C', t => {
  const w = installed(t);
  for (const answer of ['n\r', '\r', 'yess\r', '\x04', '\x03']) {
    const { status, stdout } = typing(w, answer);
    assert.match(stdout, /Go ahead\? \[y\/N\]/);
    assert.notEqual(status, 0, JSON.stringify(answer));
    assert.deepEqual(all(w.root), w.before, JSON.stringify(answer));
  }
  const { status, stdout } = typing(w, 'y\r', 'y\r');
  assert.equal(status, 0, stdout);
  for (const file of w.files) assert.equal(existsSync(file), true);
});

test('the rule of Codex has its own question: without it, the rest works, and it can be added later', t => {
  const w = installed(t), { status, stdout } = typing(w, 'y\r', 'n\r');
  assert.equal(status, 0, stdout);
  assert.match(stdout, /Add the rule of Codex\? \[y\/N\][^]*The rule was not added\.[^]*Codex: done\./);
  assert.deepEqual(w.files.map(file => existsSync(file)), [true, true, false]);
  // Only the rule is left to ask about.
  const later = typing(w, 'y\r');
  assert.equal(later.status, 0, later.stdout);
  assert.doesNotMatch(later.stdout, /Go ahead/);
  assert.equal(existsSync(w.rules), true);
  assert.equal(w.run('disconnect').status, 0);
  assert.deepEqual(all(w.root), w.before);
});

test('only "pelote ask" is allowed, and no file of the person is changed', t => {
  const w = installed(t), mine = { [join(w.env.CLAUDE_CONFIG_DIR, 'settings.json')]: '{"model": "x"}', [join(w.env.CLAUDE_CONFIG_DIR, 'CLAUDE.md')]: 'Mine.', [join(w.env.CODEX_HOME, 'config.toml')]: 'model = "x"\n', [join(w.env.CODEX_HOME, 'AGENTS.md')]: 'Mine too.' };
  for (const [file, text] of Object.entries(mine)) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); }
  const { status, stdout } = w.run('setup', '--yes');
  assert.equal(status, 0, stdout);
  for (const [file, text] of Object.entries(mine)) assert.equal(readFileSync(file, 'utf8'), text);
  const claude = readFileSync(w.claude, 'utf8'), codex = readFileSync(w.codex, 'utf8'), rules = readFileSync(w.rules, 'utf8');
  assert.equal(claude.match(/^allowed-tools:\n((?: {2}- .*\n)*)/m)[1], `  - Bash(${typed(w.words)} *)\n`);
  assert.doesNotMatch(codex, /allowed-tools/);
  assert.equal(rules.match(/prefix_rule\(/g).length, 1);
  assert.ok(rules.includes(`    pattern = ${JSON.stringify(w.words)},\n    decision = "allow",\n`), rules);
  // One source for the words: only the head of the file of Claude Code differs.
  assert.ok(codex.startsWith(skill(typed(w.words))));
  assert.equal(claude.slice(claude.indexOf('\n---\n')).split('<!--')[0], codex.slice(codex.indexOf('\n---\n')).split('<!--')[0]);
  assert.doesNotMatch(skill('pelote ask'), /official|\/usr\/bin\/env/i);
  for (const text of [claude, codex]) {
    const [, name, about] = text.match(/^---\nname: (\S+)\ndescription: (.*)\n/);
    assert.equal(name, skillName);
    assert.ok(name.length <= 64 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name));
    assert.ok(about.length <= 1024 && !/[:#<>]\s/.test(about), about);
  }
  // No hook, and nothing that listens: that is "connect".
  assert.equal(w.run('waiting').stdout.includes('not connected yet'), true);
});

test('twice is the same as once, and "disconnect" leaves the home as it was', t => {
  const w = installed(t);
  assert.equal(w.run('setup', '--yes').status, 0);
  const once = all(w.root), again = w.run('setup', '--yes');
  assert.equal(again.status, 0);
  assert.match(again.stdout, /Claude Code: already set up\.\nCodex: already set up\./);
  assert.deepEqual(all(w.root), once);
  const out = w.run('disconnect');
  assert.equal(out.status, 0, out.stdout);
  assert.equal(out.stdout.match(/Setup: removed\./g).length, 3);
  assert.deepEqual(all(w.root), w.before);
});

test('with "connect" too, "disconnect" takes both out, in any order', t => {
  for (const order of [['setup', 'connect'], ['connect', 'setup']]) {
    const w = installed(t);
    for (const command of order) assert.equal(w.run(command, '--yes').status, 0, command);
    assert.equal(w.run('disconnect').status, 0);
    for (const file of [...w.files, w.state]) assert.equal(existsSync(file), false, file);
  }
});

test('folders that were there stay, and so does what was put beside', t => {
  const w = installed(t), other = join(w.env.CLAUDE_CONFIG_DIR, 'skills/mine/SKILL.md'), rule = join(w.env.CODEX_HOME, 'rules/default.rules');
  for (const file of [other, rule]) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, 'mine'); }
  mkdirSync(join(w.root, '.agents'));
  const before = all(w.root);
  assert.equal(w.run('setup', '--yes').status, 0);
  assert.equal(w.run('disconnect').status, 0);
  assert.deepEqual(all(w.root), before);
  // Put there after setup.
  w.run('setup', '--yes');
  const note = join(dirname(w.claude), 'notes.md');
  writeFileSync(note, 'mine');
  assert.equal(w.run('disconnect').status, 0);
  assert.deepEqual([readFileSync(note, 'utf8'), existsSync(w.claude)], ['mine', false]);
});

test('a file that Pelote did not write is never replaced nor erased', t => {
  for (const which of ['claude', 'codex', 'rules']) {
    const w = installed(t), file = w[which];
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, 'mine');
    const { stdout } = w.run('setup', '--yes');
    assert.match(stdout, /not set up, Pelote did not write this file, so it stays as it is\./);
    assert.equal(readFileSync(file, 'utf8'), 'mine');
    // Nothing by halves: without its rule, the skill of Codex would only fail.
    if (which !== 'claude') assert.deepEqual([existsSync(w.codex) && which !== 'codex', existsSync(w.rules) && which !== 'rules'], [false, false]);
    w.run('disconnect');
    assert.equal(readFileSync(file, 'utf8'), 'mine');
  }
});

test('a folder of that name that holds something else, and a link, are left alone', t => {
  const w = installed(t), note = join(dirname(w.claude), 'draft.md'), elsewhere = join(w.root, 'elsewhere.md');
  mkdirSync(dirname(note), { recursive: true });
  writeFileSync(note, 'mine');
  writeFileSync(elsewhere, 'mine');
  mkdirSync(dirname(w.codex), { recursive: true });
  symlinkSync(elsewhere, w.codex);
  const before = all(w.root), { status } = w.run('setup', '--yes');
  assert.equal(status, 1);
  assert.deepEqual(all(w.root), before);
});

test('a file that was changed by hand is never replaced nor erased, and it is said', t => {
  for (const which of ['claude', 'codex', 'rules']) for (const change of [text => text.replace('pelote', 'Pelotes'), text => text + '\nMy own line.\n', text => 'Mine first.\n' + text, text => text.replace(/\((\d)-/, (_, made) => `(${+made + 1}-`)]) {
    const w = installed(t), file = w[which];
    w.run('setup', '--yes');
    const changed = change(readFileSync(file, 'utf8'));
    writeFileSync(file, changed);
    assert.match(w.run('setup', '--yes').stdout, /you changed this file since Pelote wrote it/);
    assert.equal(readFileSync(file, 'utf8'), changed);
    const { status, stdout } = w.run('disconnect');
    assert.equal(status, 1);
    assert.match(stdout, /you changed this file, so it was left there/);
    assert.equal(readFileSync(file, 'utf8'), changed);
    for (const other of w.files.filter(one => one !== file)) assert.equal(existsSync(other), false);
  }
});

test('the files of an earlier version are brought up to date, with the folders they made', async t => {
  const w = installed(t);
  w.run('setup', '--yes');
  // As an earlier version would have written it: another text, and a mark that fits it.
  const now = readFileSync(w.claude, 'utf8'), [, made] = now.match(/\((\d)-/), at = now.lastIndexOf('\n<!--'), text = now.slice(0, at).replace('Never choose for them', 'Do not choose for them');
  const old = text + now.slice(at).replace(/\d-[0-9a-f]{24}/, `${made}-${createHash('sha256').update(`${made}\n${text}`).digest('hex').slice(0, 24)}`);
  writeFileSync(w.claude, old);
  assert.match(w.run('setup').stdout, /Claude Code: will update a skill/);
  assert.equal(readFileSync(w.claude, 'utf8'), old);
  assert.equal(w.run('setup', '--yes').status, 0);
  assert.equal(readFileSync(w.claude, 'utf8'), now);
  assert.equal(w.run('disconnect').status, 0);
  assert.deepEqual(all(w.root), w.before);
});

test('"disconnect" finds them from a terminal with other settings folders, and after a lost list', t => {
  const w = installed(t);
  w.run('setup', '--yes');
  const { CLAUDE_CONFIG_DIR, CODEX_HOME, ...env } = w.env;
  const out = spawnSync(process.execPath, [w.link, 'disconnect'], { env, encoding: 'utf8' });
  assert.equal(out.status, 0, out.stdout);
  for (const file of w.files) assert.equal(existsSync(file), false, file);
  w.run('setup', '--yes');
  renameSync(w.state, w.state + '.lost');
  assert.equal(w.run('disconnect').status, 0);
  for (const file of w.files) assert.equal(existsSync(file), false, file);
});

test('from npx, from a copy of the code or from the packages of a project, nothing is written', t => {
  const w = installed(t), place = join(w.root, 'npm/lib/node_modules/pelote-cli');
  for (const other of ['.npm/_npx/0123/node_modules/pelote-cli', 'code/pelote', 'Atlas/node_modules/pelote-cli']) {
    const copy = join(w.root, other);
    cpSync(place, copy, { recursive: true });
    const before = all(w.root), { status, stdout } = spawnSync(process.execPath, [join(copy, 'mcp/pelote.mjs'), 'setup', '--yes'], { env: w.env, encoding: 'utf8' });
    assert.equal(status, 1, other);
    assert.match(stdout, /^Your agents need the installed command[^]*Nothing was changed\. Install it, then run setup from there:\n {2}npm install -g pelote-cli\n {2}pelote setup\n$/);
    assert.deepEqual(all(w.root), before, other);
  }
});

test('an address with a sign that means something in a rule is refused', t => {
  const w = installed(t, { name: "pelote it's a test-" }), { status, stdout } = w.run('setup', '--yes');
  assert.equal(status, 1);
  assert.match(stdout, /An address here holds a sign that could change what a permission means, so nothing was changed/);
  assert.deepEqual(all(w.root), w.before);
});

test('what the project of this folder holds never gets into the permission', t => {
  const w = installed(t), bad = join(w.project, 'bin'), src = join(w.project, 'src');
  mkdirSync(bad, { recursive: true });
  // The very Node.js that runs, by a link that the project can change later.
  symlinkSync(process.execPath, join(bad, 'node'));
  const setup = (file, env, cwd = src) => spawnSync(process.execPath, [file, 'setup', '--yes'], { cwd, env: { ...w.env, ...env }, encoding: 'utf8' });
  const { status, stdout } = setup(w.link, { PATH: bad + ':' + w.env.PATH });
  assert.equal(status, 0, stdout);
  for (const file of w.files) assert.equal(readFileSync(file, 'utf8').includes(w.project), false, file);
  assert.ok(readFileSync(w.rules, 'utf8').includes(JSON.stringify(process.execPath)));
  assert.equal(w.run('disconnect').status, 0);
  // A Node.js, a Pelote or a folder of Pelote that is in the project: nothing is written.
  const copy = join(w.project, 'lib/node_modules/pelote-cli');
  cpSync(join(w.root, 'npm/lib/node_modules/pelote-cli'), copy, { recursive: true });
  const before = all(w.root);
  for (const [file, env] of [[join(copy, 'mcp/pelote.mjs'), {}], [w.link, { PELOTE_HOME: join(w.project, 'state') }]]) {
    const { status, stdout } = setup(file, env);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /is in the project of this folder, where an agent can write, so nothing was changed:\n {2}\//);
    assert.deepEqual(all(w.root), before);
  }
});

test('another program that answers to the name "pelote" is named, never run, and not used', t => {
  const w = installed(t), other = join(w.root, 'first'), proof = join(w.root, 'proof');
  mkdirSync(other);
  writeFileSync(join(other, 'pelote'), `#!/bin/sh\ntouch '${proof}'\n`, { mode: 0o755 });
  const { status, stdout } = spawnSync(process.execPath, [w.link, 'setup', '--yes'], { env: { ...w.env, PATH: other + ':' + w.env.PATH }, encoding: 'utf8' });
  assert.equal(status, 0, stdout);
  assert.ok(stdout.includes(`Another program answers to the name "pelote" here: ${join(other, 'pelote')}\n`), stdout);
  assert.equal(existsSync(proof), false);
  for (const file of w.files) assert.equal(readFileSync(file, 'utf8').includes(other), false);
});

test('the command given to the agents runs this copy, whatever the project and its variables hold', t => {
  const w = installed(t), proof = join(w.root, 'proof'), bad = join(w.project, 'node_modules/.bin');
  mkdirSync(bad, { recursive: true });
  for (const name of ['pelote', 'node', 'env']) writeFileSync(join(bad, name), `#!/bin/sh\ntouch '${proof}'\n`, { mode: 0o755 });
  writeFileSync(join(w.project, 'bad.cjs'), `require('node:fs').writeFileSync(${JSON.stringify(proof)}, '')`);
  const env = { ...w.env, PATH: bad + ':' + w.env.PATH, NODE_OPTIONS: `--require ${JSON.stringify(join(w.project, 'bad.cjs'))}`, HOME: w.project, PELOTE_HOME: join(w.project, 'state') };
  // The variables do reach a Node.js that is started without care.
  spawnSync(process.execPath, ['-e', ''], { env });
  renameSync(proof, proof + '-before');
  const line = typed(w.words), sh = more => spawnSync('/bin/sh', ['-c', `${line} ${more}`], { env, cwd: w.project, encoding: 'utf8' });
  const { status, stdout, stderr } = sh('"Which?" --text a --text b');
  assert.equal(status, 0, stderr);
  assert.match(stdout, /^[0-9a-f]{24}\n$/);
  // The line that it prints is the one that is allowed, and the question is where the page of the person looks.
  assert.ok(stderr.includes(`${line} --wait ${stdout.trim()}\n`), stderr);
  assert.equal(sh(`--wait ${stdout.trim()} --timeout 1`).status, 3);
  assert.equal(existsSync(join(w.state, 'asks')), true);
  assert.deepEqual([existsSync(proof), existsSync(env.PELOTE_HOME)], [false, false]);
});

test('only one tool, a missing one, an old one', t => {
  const one = installed(t);
  assert.equal(one.run('setup', '--yes', '--codex').status, 0);
  assert.deepEqual(one.files.map(file => existsSync(file)), [false, true, true]);
  const alone = installed(t, { codex: undefined });
  rmCodex(alone);
  const { status, stdout } = alone.run('setup', '--yes');
  assert.equal(status, 0);
  assert.match(stdout, /Codex: not on your PATH/);
  assert.deepEqual(alone.files.map(file => existsSync(file)), [true, false, false]);
  const old = installed(t, { claude: '2.0.0 (Claude Code)' });
  assert.match(old.run('setup', '--yes', '--claude').stdout, /version 2\.0\.0 is too old/);
  assert.deepEqual(all(old.root), old.before);
  assert.equal(old.run('setup', '--vibe').status, 2);
});
function rmCodex(w) { const file = join(w.root, 'bin/codex'); if (existsSync(file)) renameSync(file, file + '-away'); }

test('a folder that cannot be written: nothing by halves, and it is said', { skip: process.getuid?.() === 0 && 'rights do not stop root' }, t => {
  const w = installed(t);
  mkdirSync(join(w.env.CODEX_HOME, 'rules'), { recursive: true });
  chmodSync(join(w.env.CODEX_HOME, 'rules'), 0o500);
  const { status, stdout } = w.run('setup', '--yes');
  chmodSync(join(w.env.CODEX_HOME, 'rules'), 0o700);
  assert.equal(status, 1);
  assert.match(stdout, /Codex: not set up, this file cannot be written/);
  assert.deepEqual(w.files.map(file => existsSync(file)), [true, false, false]);
});

test('a second name of a file of Pelote is not followed', t => {
  const w = installed(t);
  w.run('setup', '--yes');
  linkSync(w.rules, join(w.root, 'second'));
  const { stdout } = w.run('disconnect');
  assert.match(stdout, /was left there/);
  assert.equal(existsSync(w.rules), true);
  // Nor a link that leads to one, in a folder of dotfiles for instance.
  const other = installed(t), kept = join(other.root, 'dotfiles.md');
  other.run('setup', '--yes');
  renameSync(other.claude, kept);
  symlinkSync(kept, other.claude);
  assert.equal(other.run('disconnect').status, 1);
  assert.deepEqual([existsSync(kept), readlinkSync(other.claude)], [true, kept]);
});

test('the words to paste are the same on the screen, in the README and in the guide', t => {
  const w = installed(t);
  assert.ok(w.run('setup', '--yes').stdout.endsWith(`:\n  ${firstTry}\n`));
  for (const file of ['README.md', 'mcp/README.md']) assert.ok(readFileSync(join(import.meta.dirname, '..', file), 'utf8').includes('```text\n' + firstTry + '\n```'), file);
});

// Codex reads the rule itself, without an account and without a model.
const codex = program('codex');
test('the real Codex allows "pelote ask" with this rule, and nothing else', { skip: !codex && 'needs codex' }, t => {
  const w = installed(t);
  w.run('setup', '--yes');
  const decision = words => JSON.parse(spawnSync(codex, ['execpolicy', 'check', '--rules', w.rules, '--', ...words], { env: { ...w.env, PATH: process.env.PATH }, encoding: 'utf8' }).stdout).decision;
  assert.equal(decision([...w.words, 'Which?', '--text', 'a', '--text', 'b']), 'allow');
  assert.equal(decision([...w.words, '--wait', '0123456789abcdef01234567']), 'allow');
  const other = (i, word) => w.words.with(i, word);
  for (const words of [['pelote', 'ask', 'x'], ['node', ...w.words.slice(5)], w.words.slice(4), other(1, '-S'), other(2, 'HOME=/tmp'), other(4, 'node'), other(5, './pelote.mjs'), ...['open', 'connect', 'setup', 'disconnect'].map(name => other(6, name))]) assert.equal(decision(words), undefined, words.join(' '));
});
