// The status bar setups of extras/README.md, run the way each bar runs them, in a made-up home.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { world } from './world.fixture.mjs';

const folder = join(import.meta.dirname, 'extras'), script = join(folder, 'pelote.10s.sh');
const guide = () => readFileSync(join(folder, 'README.md'), 'utf8');
const block = name => guide().split('```' + name + '\n')[1].split('\n```')[0];

// tmux shows the last line that the command prints, whatever its status, and cuts the right side at status-right-length.
function tmux(env) {
  const width = +block('tmux').match(/^set -g status-right-length (\d+)$/m)[1];
  const [, command] = block('tmux').match(/^set -g status-right '#\((.*)\) %H:%M'$/m);
  return spawnSync('/bin/sh', ['-c', command], { env, encoding: 'utf8' }).stdout.trimEnd().split('\n').at(-1).slice(0, width - ' 12:34'.length);
}
// Waybar shows the first line, and hides the module when the command fails or prints nothing.
function waybar(env) {
  const { 'custom/pelote': module } = JSON.parse(`{${block('jsonc')}}`);
  assert.deepEqual([module.escape, module.interval > 0], [true, true]);  // Without "escape", Pango reads "&" and "<" in the text.
  const { status, stdout } = spawnSync('/bin/sh', ['-c', module.exec], { env, encoding: 'utf8' });
  return status === 0 && stdout ? stdout.split('\n')[0] : 'hidden';
}
// SwiftBar and xbar show an error when the script fails, and cycle the lines before the first "---".
function menu(env) {
  const { status, stdout } = spawnSync(script, [], { env, encoding: 'utf8' });
  assert.equal(status, 0);
  const lines = stdout.trimEnd().split('\n'), cut = lines.indexOf('---');
  assert.equal(cut, 1, stdout);
  return { title: lines[0], list: lines.slice(2).filter(line => line !== '---') };
}

// "pelote" and "node" as the terminal of the person finds them.
function bars(t) {
  const w = world(t);
  symlinkSync(process.execPath, join(w.root, 'bin', 'node'));
  symlinkSync(join(import.meta.dirname, 'pelote.mjs'), join(w.root, 'bin', 'pelote'));
  return { ...w, all: () => [tmux(w.env), waybar(w.env), menu(w.env).title] };
}
const ask = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue | bash=/bin/sh param1=x | or green?' }] } };

test('each status bar shows the count with its doubt, and looks calm only when Pelote is sure', t => {
  const w = bars(t);
  assert.deepEqual(w.all(), Array(3).fill('Pelote: not connected'));
  w.run('connect', '--yes');
  assert.deepEqual(w.all(), Array(3).fill('Claude Code not heard, Codex not heard'));
  w.fire('claude', 'PermissionRequest', ask);
  assert.deepEqual(w.all(), Array(3).fill('1 answer, Codex not heard'));
  w.fire('codex', 'Stop');
  w.fire('claude', 'PostToolUse', ask);
  assert.equal(w.run('waiting', '--short').stdout, '');
  assert.deepEqual(w.all(), ['', 'hidden', 'Pelote']);
  // Waybar hides a command that fails: alone, this one would look calm.
  chmodSync(join(w.state, 'waits'), 0o000);
  try {
    assert.equal(w.run('waiting', '--short').status, 1);
    assert.deepEqual(w.all(), ['Pelote: error', 'Pelote: cannot read', 'Pelote: cannot read']);
  } finally { chmodSync(join(w.state, 'waits'), 0o700); }
});

test('a command that is missing or broken never looks calm', t => {
  const w = world(t), bin = join(w.root, 'bin');
  writeFileSync(join(bin, 'pelote'), '#!/bin/sh\necho "env: node: No such file or directory" >&2\nexit 127\n');  // First on PATH: a real one may be installed here.
  chmodSync(join(bin, 'pelote'), 0o755);
  const { title, list } = menu(w.env);
  assert.deepEqual([tmux(w.env), waybar(w.env), title], Array(3).fill('Pelote: error'));
  assert.match(list[0], /^env: node: No such file/);
});

test('in the menu bar, no text of a question or a list becomes an order', t => {
  const w = bars(t);
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', ask);
  const style = ' | font=Menlo size=12 length=120 trim=false ansi=false emojize=false';
  const { list } = menu(w.env);
  assert.ok(list.some(line => line.includes('Blue / bash=/bin/sh param1=x / or green?')), list.join('\n'));
  for (const line of list) assert.deepEqual([line.endsWith(style), line.split('|').length], [true, 2], line);
  // The name of a list that cannot be read is in the title.
  const plan = join(w.root, 'a | bash=x.json');
  writeFileSync(plan, JSON.stringify({ ...JSON.parse(readFileSync(join(import.meta.dirname, 'demo.json'), 'utf8')), source: 'local' }));
  assert.equal(w.run('add', plan).status, 0);
  writeFileSync(plan, '{');
  assert.match(w.run('waiting', '--short').stdout, /a \| bash=x\.json not read/);
  assert.match(menu(w.env).title, /a \/ bash=x\.json not read/);
});

test('the folder written at the top of the script is where it looks first', t => {
  const w = bars(t), copy = join(w.root, 'pelote.1m.sh'), other = join(w.root, 'other bin');
  mkdirSync(other);
  writeFileSync(join(other, 'pelote'), '#!/bin/sh\necho "the other one"\n');
  chmodSync(join(other, 'pelote'), 0o755);
  writeFileSync(copy, readFileSync(script, 'utf8').replace(/^folder=$/m, `folder="${other}"`), { mode: 0o755 });
  assert.match(spawnSync(copy, [], { env: w.env, encoding: 'utf8' }).stdout, /^the other one\n---\n/);
});

test('the installed command brings the script that the guide copies', t => {
  const root = join(import.meta.dirname, '..');
  const { files } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.ok(files.includes('mcp/extras/*.sh'));
  for (const [, file] of guide().matchAll(/\$\(npm root -g\)\/pelote-cli\/([^"]+)"/g)) assert.ok(existsSync(join(root, file)), file);
  assert.equal([...guide().matchAll(/^install -m 755 /gm)].length, 2);
});
