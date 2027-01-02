// "pelote setup": what it adds, what it refuses to touch, and that "disconnect" leaves nothing of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { program } from './programs.mjs';
import { chmodSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { firstTry, skillName } from './setup.mjs';
import { world } from './world.fixture.mjs';

const cli = join(import.meta.dirname, 'pelote.mjs');
const all = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).map(one => { const path = join(one.parentPath, one.name); return path + (one.isFile() ? ' ' + createHash('sha256').update(readFileSync(path)).digest('hex') : one.isSymbolicLink() ? ' -> ' + readlinkSync(path) : ''); }).sort();
// As npm installs it: a link called "pelote" on PATH.
function installed(t, more) {
  const w = world(t, more), link = join(w.root, 'bin', 'pelote');
  symlinkSync(cli, link);
  const run = (...args) => spawnSync(process.execPath, [link, ...args], { env: w.env, encoding: 'utf8' });
  const claude = join(w.env.CLAUDE_CONFIG_DIR, 'skills', skillName, 'SKILL.md'), codex = join(w.root, '.agents/skills', skillName, 'SKILL.md'), rules = join(w.env.CODEX_HOME, 'rules/pelote.rules');
  return { ...w, link, run, claude, codex, rules, files: [claude, codex, rules], before: all(w.root) };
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
  assert.match(stdout, /outside its sandbox/);
  assert.match(stdout, /This adds no hook/);
});

// In a real terminal: types this answer once the question is there, and gives back what was shown.
const typed = (w, answer) => {
  const code = `import os, pty, select, sys
pid, fd = pty.fork()
if pid == 0: os.execv(sys.argv[2], sys.argv[2:])
out, sent = b'', False
while select.select([fd], [], [], 20)[0]:
    try: part = os.read(fd, 65536)
    except OSError: break
    if not part: break
    out += part
    if not sent and b'Go ahead?' in out: sent = True; os.write(fd, sys.argv[1].encode())
code = os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1])
sys.stdout.write(out.decode())
sys.exit(code if code >= 0 else 128 - code)`;
  return spawnSync('python3', ['-B', '-c', code, answer, process.execPath, w.link, 'setup'], { env: { ...process.env, ...w.env, PATH: w.env.PATH + ':' + process.env.PATH }, encoding: 'utf8', timeout: 60_000 });
};

test('in a terminal, only a yes writes: not "no", nor Enter, nor Ctrl D, nor Ctrl C', t => {
  const w = installed(t);
  for (const answer of ['n\r', '\r', 'yess\r', '\x04', '\x03']) {
    const { status, stdout } = typed(w, answer);
    assert.match(stdout, /Go ahead\? \[y\/N\]/);
    assert.notEqual(status, 0, JSON.stringify(answer));
    assert.deepEqual(all(w.root), w.before, JSON.stringify(answer));
  }
  const { status, stdout } = typed(w, 'y\r');
  assert.equal(status, 0, stdout);
  for (const file of w.files) assert.equal(existsSync(file), true);
});

test('only "pelote ask" is allowed, and no file of the person is changed', t => {
  const w = installed(t), mine = { [join(w.env.CLAUDE_CONFIG_DIR, 'settings.json')]: '{"model": "x"}', [join(w.env.CLAUDE_CONFIG_DIR, 'CLAUDE.md')]: 'Mine.', [join(w.env.CODEX_HOME, 'config.toml')]: 'model = "x"\n', [join(w.env.CODEX_HOME, 'AGENTS.md')]: 'Mine too.' };
  for (const [file, text] of Object.entries(mine)) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); }
  const { status, stdout } = w.run('setup', '--yes');
  assert.equal(status, 0, stdout);
  for (const [file, text] of Object.entries(mine)) assert.equal(readFileSync(file, 'utf8'), text);
  const claude = readFileSync(w.claude, 'utf8'), codex = readFileSync(w.codex, 'utf8'), rules = readFileSync(w.rules, 'utf8');
  assert.deepEqual(claude.match(/^allowed-tools:.*$/gm), ['allowed-tools: Bash(pelote ask *)']);
  assert.doesNotMatch(codex, /allowed-tools/);
  assert.equal(rules.match(/prefix_rule\(/g).length, 1);
  assert.match(rules, /pattern = \["pelote", "ask"\],\n {4}decision = "allow"/);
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
  for (const which of ['claude', 'codex', 'rules']) for (const change of [text => text.replace('pelote', 'Pelote'), text => text + '\nMy own line.\n', text => 'Mine first.\n' + text, text => text.replace(/\((\d)-/, (_, made) => `(${+made + 1}-`)]) {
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

test('without the command "pelote", or with another program of that name, nothing is written', t => {
  const w = installed(t), other = join(w.root, 'first');
  // From a copy of the code, while nothing is installed.
  renameSync(w.link, join(w.root, 'kept'));
  const before = all(w.root), none = spawnSync(process.execPath, [cli, 'setup', '--yes'], { env: w.env, encoding: 'utf8' });
  assert.equal(none.status, 1);
  assert.match(none.stdout, /it is not installed\. Nothing was changed\. Install it, then run setup again:\n {2}npm install -g pelote-cli\n {2}pelote setup\n$/);
  assert.deepEqual(all(w.root), before);
  renameSync(join(w.root, 'kept'), w.link);
  mkdirSync(other);
  writeFileSync(join(other, 'pelote'), '#!/bin/sh\n', { mode: 0o755 });
  const taken = spawnSync(process.execPath, [w.link, 'setup', '--yes'], { env: { ...w.env, PATH: other + ':' + w.env.PATH }, encoding: 'utf8' });
  assert.equal(taken.status, 1);
  assert.ok(taken.stdout.includes(`Another command named "pelote" comes first on your PATH, so your agents would run that one:\n  ${join(other, 'pelote')}\n`));
  for (const file of w.files) assert.equal(existsSync(file), false);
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
  const decision = (...words) => JSON.parse(spawnSync(codex, ['execpolicy', 'check', '--rules', w.rules, '--', ...words], { env: { ...w.env, PATH: process.env.PATH }, encoding: 'utf8' }).stdout).decision;
  assert.equal(decision('pelote', 'ask', 'Which?', '--text', 'a', '--text', 'b'), 'allow');
  assert.equal(decision('pelote', 'ask', '--wait', '0123456789abcdef01234567'), 'allow');
  for (const words of [['pelote'], ['pelote', 'open'], ['pelote', 'connect', '--yes'], ['pelote', 'setup', '--yes'], ['pelote', 'disconnect'], ['npx', 'pelote-cli', 'ask'], ['./pelote', 'ask'], ['env', 'pelote', 'ask']]) assert.equal(decision(...words), undefined, words.join(' '));
});
