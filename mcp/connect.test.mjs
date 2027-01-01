import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { world } from './world.fixture.mjs';

test('disconnect gives back the same bytes, through a symlink and with its rights', t => {
  const w = world(t);
  mkdirSync(join(w.root, 'dotfiles'));
  mkdirSync(join(w.root, 'claude'));
  const real = join(w.root, 'dotfiles', 'settings.json');
  const original = '{ "model":"opus",\n\t"hooks": {"Stop":[{"hooks":[{"type":"command","command":"say done"}]}]},   "n": 1.0 }';
  writeFileSync(real, original, { mode: 0o640 });
  chmodSync(real, 0o640);
  symlinkSync(real, w.file('claude'));
  assert.equal(w.run('connect', '--yes').status, 0);
  assert.equal(w.run('connect', '--yes', '--show-questions').status, 0);
  assert.equal(JSON.parse(readFileSync(real, 'utf8')).hooks.Stop.length, 2);
  assert.ok(existsSync(w.file('codex')));
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(real, 'utf8'), original);
  assert.equal(lstatSync(real).mode & 0o777, 0o640);
  assert.ok(lstatSync(w.file('claude')).isSymbolicLink());
  assert.ok(!existsSync(join(w.root, 'codex')));
  assert.ok(!existsSync(w.state));
});

test('connecting again finds the first copy: linked folder, new version of Pelote', t => {
  const w = world(t);
  mkdirSync(join(w.root, 'real'));
  symlinkSync(join(w.root, 'real'), join(w.root, 'claude'));
  const records = () => readdirSync(w.state).filter(name => name.startsWith('settings-'));
  w.run('connect', '--yes');
  assert.match(w.run('connect', '--yes').stdout, /Claude Code: already[\s\S]*Codex: already/);
  assert.equal(records().length, 2);
  w.run('disconnect');
  assert.ok(!existsSync(w.file('claude')) && !existsSync(join(w.root, 'codex')));

  const original = '{"model" : "opus"}';
  writeFileSync(w.file('claude'), original);
  w.run('connect', '--yes');
  // An older Pelote had one hook less.
  const older = JSON.parse(readFileSync(w.file('claude'), 'utf8'));
  delete older.hooks.StopFailure;
  writeFileSync(w.file('claude'), JSON.stringify(older));
  const record = join(w.state, records().find(name => name.includes('claude')));
  writeFileSync(record, JSON.stringify({ ...JSON.parse(readFileSync(record)),
    written: createHash('sha256').update(JSON.stringify(older)).digest('hex') }));
  assert.match(w.run('connect', '--yes').stdout, /Claude Code: connected/);
  w.run('disconnect');
  assert.equal(readFileSync(w.file('claude'), 'utf8'), original);
});

test('settings changed after connect keep the change and lose only Pelote', t => {
  const w = world(t);
  mkdirSync(join(w.root, 'claude'));
  writeFileSync(w.file('claude'), '{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"say done"}]}]}}');
  w.run('connect', '--yes');
  const now = JSON.parse(readFileSync(w.file('claude'), 'utf8'));
  writeFileSync(w.file('claude'), JSON.stringify({ ...now, model: 'opus' }));
  assert.match(w.run('connect', '--yes').stdout, /already/i);
  w.run('disconnect');
  assert.deepEqual(JSON.parse(readFileSync(w.file('claude'), 'utf8')),
    { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say done' }] }] }, model: 'opus' });
});

test('nothing is written without a yes, on settings it cannot read, or for an old client', t => {
  const w = world(t, { codex: 'codex-cli 0.100.0' });
  const silent = w.run('connect');
  assert.notEqual(silent.status, 0);
  assert.match(silent.stdout, /settings\.json/);
  assert.ok(!existsSync(w.file('claude')));
  mkdirSync(join(w.root, 'claude'));
  for (const text of ['{ // note\n}', '[]', '{"a":1,"a":2}', '{"hooks":[]}', '{"hooks":{"Stop":{}}}']) {
    writeFileSync(w.file('claude'), text);
    const { status, stdout } = w.run('connect', '--yes');
    assert.notEqual(status, 0, text);
    assert.match(stdout, /too old|0\.180\.0/);
    assert.equal(readFileSync(w.file('claude'), 'utf8'), text);
  }
  assert.ok(!existsSync(w.file('codex')));
  assert.ok(!existsSync(w.state));
});

const hooks = file => existsSync(file) ? readFileSync(file, 'utf8').split(/hook\.sh' (?:claude|codex)/).length - 1 : 0;

test('a hook left behind never blocks the client once Pelote is gone', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const commands = ['claude', 'codex'].flatMap(name => Object.values(JSON.parse(readFileSync(w.file(name), 'utf8')).hooks)
    .flatMap(groups => groups.flatMap(group => group.hooks.map(hook => hook.command))));
  renameSync(w.state, w.state + '-gone');
  // On Debian and Ubuntu, sh is dash: a missing script gives 2 there, which means "block".
  for (const shell of ['/bin/sh', '/bin/dash', '/bin/bash', '/bin/zsh'].filter(existsSync)) {
    for (const command of commands) {
      const { status, stdout, stderr } = spawnSync(shell, ['-c', command], { env: w.env, input: '{}', encoding: 'utf8' });
      assert.deepEqual([status, stdout, stderr], [0, '', ''], shell);
    }
  }
});

test('settings moved to a dotfiles folder after connect are cleaned there', t => {
  const w = world(t);
  mkdirSync(join(w.root, 'claude'));
  const original = '{"model" : "opus"}';
  writeFileSync(w.file('claude'), original);
  w.run('connect', '--yes');
  mkdirSync(join(w.root, 'dot'));
  const real = join(w.root, 'dot', 's.json');
  renameSync(w.file('claude'), real);
  symlinkSync(real, w.file('claude'));
  w.run('disconnect');
  assert.ok(lstatSync(w.file('claude')).isSymbolicLink());
  assert.equal(readFileSync(real, 'utf8'), original);

  // The dotfiles folder itself moves, and the link follows.
  w.run('connect', '--yes');
  renameSync(join(w.root, 'dot'), join(w.root, 'dot2'));
  unlinkSync(w.file('claude'));
  symlinkSync(join(w.root, 'dot2', 's.json'), w.file('claude'));
  assert.match(w.run('disconnect').stdout, /Claude Code: settings back/);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), original);
  assert.ok(!existsSync(w.state));
});

test('settings that disappeared leave a copy that Pelote never deletes', t => {
  const w = world(t, { codex: null });
  const original = '{"model" : "opus"}';
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  writeFileSync(w.file('claude'), original);
  w.run('connect', '--yes');
  renameSync(w.env.CLAUDE_CONFIG_DIR, join(w.root, 'away'));
  // Nothing is written in the place of the lost settings.
  const again = w.run('connect', '--yes');
  assert.equal(again.status, 1);
  assert.match(again.stdout, /moved since connect[^\n]*Run disconnect, then connect/);
  assert.ok(!existsSync(w.env.CLAUDE_CONFIG_DIR));
  const { status, stdout } = w.run('disconnect');
  assert.equal(status, 1);
  assert.match(stdout, /not found[^]*may hold a key/);
  const kept = readdirSync(w.state);
  assert.equal(kept.length, 1);
  assert.ok(stdout.includes(join(w.state, kept[0])));
  assert.equal(readFileSync(join(w.state, kept[0]), 'utf8'), original);
  assert.equal(lstatSync(join(w.state, kept[0])).mode & 0o777, 0o600);
  assert.match(w.run('disconnect').stdout, /was not connected/);
  // A new profile at the same address gets nothing from the lost one.
  assert.equal(w.run('connect', '--yes').status, 0);
  assert.equal(w.run('disconnect').status, 0);
  assert.ok(!existsSync(w.file('claude')));
  // The lost one is cleaned where it is now, and its copy stays.
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'away');
  assert.equal(w.run('disconnect').status, 0);
  assert.deepEqual(JSON.parse(readFileSync(w.file('claude'), 'utf8')), { model: 'opus' });
  assert.deepEqual(readdirSync(w.state), kept);
});

test('disconnect finds the hooks of a Pelote folder that was deleted or moved', t => {
  const w = world(t);
  mkdirSync(join(w.root, 'claude'));
  writeFileSync(w.file('claude'), '{"model" : "opus"}');
  const total = () => hooks(w.file('claude')) + hooks(w.file('codex'));
  w.run('connect', '--yes');
  const all = total();
  assert.ok(all > 0);
  renameSync(w.state, w.state + '-gone');
  assert.match(w.run('disconnect').stdout, /Claude Code: Pelote removed/);
  assert.equal(total(), 0);
  assert.deepEqual(JSON.parse(readFileSync(w.file('claude'), 'utf8')), { model: 'opus' });
  const last = w.run('disconnect').stdout;
  assert.match(last, /not connected/);
  assert.match(last, /MCP server/);

  // Moved, then settings changed.
  w.run('connect', '--yes');
  renameSync(w.state, w.state + '2');
  w.env.PELOTE_HOME += '2';
  writeFileSync(w.file('claude'), JSON.stringify({ ...JSON.parse(readFileSync(w.file('claude'), 'utf8')), more: 1 }));
  w.run('disconnect');
  assert.equal(total(), 0);

  // Moved, then connected again: once each, not twice.
  w.run('connect', '--yes');
  renameSync(w.env.PELOTE_HOME, w.env.PELOTE_HOME + '3');
  w.env.PELOTE_HOME += '3';
  w.run('connect', '--yes');
  assert.equal(total(), all);
  w.run('disconnect');
  assert.equal(total(), 0);
});

test('settings that cannot be read are never emptied, and their copy stays readable', t => {
  const w = world(t, { codex: null });
  mkdirSync(join(w.root, 'claude'));
  const original = '{"model" : "opus"}';
  writeFileSync(w.file('claude'), original);
  w.run('connect', '--yes');
  const connected = readFileSync(w.file('claude'), 'utf8');
  const copy = () => readdirSync(w.state).find(name => name.startsWith('before-claude-'));
  // Half written, emptied, or edited in a way Pelote cannot follow.
  for (const text of ['{', '', '{ // mine\n' + connected.slice(1), '{"a":1,' + connected.slice(1).replace('{', '{"a":2,"a":3,')]) {
    writeFileSync(w.file('claude'), text);
    const { status, stdout } = w.run('disconnect');
    assert.notEqual(status, 0);
    assert.equal(readFileSync(w.file('claude'), 'utf8'), text);
    assert.equal(readFileSync(join(w.state, copy()), 'utf8'), original);
    assert.equal(lstatSync(join(w.state, copy())).mode & 0o077, 0);
    assert.ok(stdout.includes(copy()));
    assert.doesNotMatch(stdout, /remove the lines/i);
  }
  writeFileSync(w.file('claude'), connected);
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), original);
  assert.ok(!existsSync(w.state));
});

test('without a client or with an old Node.js, connect says what to do', t => {
  const w = world(t, { claude: null, codex: null });
  const { status, stdout } = w.run('connect', '--yes');
  assert.equal(status, 1);
  assert.match(stdout, /^Not on your PATH: Claude Code \(`claude`\), Codex \(`codex`\), Mistral Vibe \(`vibe`\), OpenCode \(`opencode`\)\.[\s\S]*run connect again/);
  const old = 'data:text/javascript,Object.defineProperty(process,"versions",{value:{...process.versions,node:"18.19.0"}})';
  for (const file of ['pelote.mjs', 'server.mjs', 'check.mjs']) {
    const out = spawnSync(process.execPath, ['--import', old, join(import.meta.dirname, file), 'waiting'], { env: w.env, encoding: 'utf8' });
    assert.equal(out.status, 1, file);
    assert.equal(out.stdout, '');
    assert.equal(out.stderr, 'Pelote needs Node.js 20.19 or later. This is 18.19.0.\n');
  }
});

test('the first connect preview offers question text only for the selected tools that provide it', t => {
  const w = world(t, { vibe: 'vibe 3.2.9', opencode: '1.16.2' });
  const first = w.run('connect');
  assert.equal(first.status, 1);
  assert.match(first.stdout, /keeps no question[\s\S]*save and show question text from Claude Code, Codex and OpenCode[\s\S]*--show-questions[\s\S]*model provider[\s\S]*Nothing was changed/);
  assert.doesNotMatch(first.stdout, /--yes/);
  const one = w.run('connect', '--claude');
  assert.match(one.stdout, /from Claude Code, rerun this command with --show-questions/);
  assert.doesNotMatch(one.stdout, /Codex|OpenCode|Mistral Vibe/);
  assert.doesNotMatch(w.run('connect', '--vibe').stdout, /--show-questions/);
  const vibe = w.run('connect', '--vibe', '--show-questions');
  assert.match(vibe.stdout, /Mistral Vibe does not give the text of its questions/);
  assert.doesNotMatch(vibe.stdout, /also keeps the text of a question/);
  const args = ['connect', '--claude', '--show-questions'];
  const preview = w.run(...args);
  assert.equal(preview.status, 1);
  assert.doesNotMatch(preview.stdout, /rerun this command/);
  assert.match(preview.stdout, /keeps the text of a question until you answer it[\s\S]*MCP server[^\n]*model provider will see these lines[\s\S]*Nothing was changed/);
  assert.doesNotMatch(preview.stdout, /keeps no question|--yes/);
  assert.ok(!existsSync(w.state) && !existsSync(w.file('claude')));
  // Reach the interactive prompt with piped input, then decline explicitly.
  const tty = 'data:text/javascript,process.stdin.isTTY=true';
  const refused = spawnSync(process.execPath, ['--import', tty, join(import.meta.dirname, 'pelote.mjs'), ...args],
    { env: w.env, input: 'n\n', encoding: 'utf8' });
  assert.equal(refused.status, 1);
  assert.match(refused.stdout, /keeps the text of a question[\s\S]*MCP server[^\n]*model provider[\s\S]*Go ahead\? \[y\/N\][\s\S]*Nothing was changed/);
  assert.doesNotMatch(refused.stdout, /keeps no question|--yes/);
  assert.ok(!existsSync(w.state));
  for (const id of ['claude', 'codex', 'vibe', 'opencode']) assert.ok(!existsSync(w.file(id)));
});

test('connect does not offer question text for disabled hooks or refused tools', t => {
  const w = world(t, { codex: 'codex-cli 0.1.0', vibe: 'vibe 3.2.9' });
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  writeFileSync(w.file('claude'), '{"disableAllHooks":true}');
  const preview = w.run('connect');
  assert.match(preview.stdout, /Hooks are turned off/);
  assert.match(preview.stdout, /too old/);
  assert.doesNotMatch(preview.stdout, /--show-questions/);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"disableAllHooks":true}');
});

test('the first connect preview separates active tools from hooks that could be enabled later', t => {
  const w = world(t);
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  writeFileSync(w.file('claude'), '{"disableAllHooks":true}');
  const preview = w.run('connect');
  assert.match(preview.stdout, /save and show question text from Codex, rerun this command with --show-questions/);
  assert.doesNotMatch(preview.stdout, /save and show question text from [^\n]*Claude Code/);
  const later = /With --show-questions, Pelote will save question text from Claude Code if you turn its hooks back on/;
  assert.match(preview.stdout, later);
  assert.match(w.run('connect', '--show-questions').stdout, later);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"disableAllHooks":true}');
  assert.ok(!existsSync(w.file('codex')));
});

test('keeping the text of questions never changes without a yes', t => {
  const w = world(t);
  const hook = () => readFileSync(w.file('claude'), 'utf8');
  const ask = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue or green?' }] } };
  w.run('connect', '--yes');
  const quiet = hook();
  const refused = w.run('connect', '--show-questions');
  assert.notEqual(refused.status, 0);
  assert.match(refused.stdout, /keeps the text of a question[\s\S]*Nothing was changed/);
  assert.equal(hook(), quiet);
  // Nothing to change, nothing to ask.
  assert.equal(w.run('connect').status, 0);
  const more = w.run('connect', '--show-questions', '--yes');
  assert.equal(more.status, 0);
  assert.match(more.stdout, /will update 1\d hooks in/);
  const text = hook();
  assert.notEqual(text, quiet);
  w.fire('claude', 'PermissionRequest', ask);
  assert.match(w.run('waiting').stdout, /Blue or green/);
  assert.notEqual(w.run('connect').status, 0);
  assert.equal(hook(), text);
  const back = w.run('connect', '--yes');
  assert.match(back.stdout, /--show-questions/);
  assert.equal(hook(), quiet);
  assert.match(w.run('waiting').stdout, /Answer a question in Claude Code/);
  assert.ok(!readdirSync(join(w.state, 'waits')).some(name => readFileSync(join(w.state, 'waits', name), 'utf8').includes('Blue')));
});

test('a link to a file that does not exist is named as such', t => {
  const w = world(t, { codex: null });
  mkdirSync(join(w.root, 'claude'));
  symlinkSync(join(w.root, 'nowhere', 's.json'), w.file('claude'));
  const { status, stdout } = w.run('connect', '--yes');
  assert.equal(status, 1);
  assert.match(stdout, /link to a file that does not exist/);
  assert.ok(lstatSync(w.file('claude')).isSymbolicLink());
});

test('disconnect removes nothing that Pelote did not write', t => {
  const w = world(t);
  const mine = { 'hook.sh': '#!/bin/sh\necho mine', 'receive.mjs': 'mine', 'heard-claude': 'mine', 'waits/claude-notes.txt': 'mine', 'waits/claude-a.json': '{}' };
  mkdirSync(join(w.state, 'waits'), { recursive: true });
  for (const [name, text] of Object.entries(mine)) writeFileSync(join(w.state, name), text);
  const intact = () => { for (const [name, text] of Object.entries(mine)) assert.equal(readFileSync(join(w.state, name), 'utf8'), text, name); };
  w.run('disconnect');
  intact();
  // It does not take over someone else's files either.
  const { status, stdout, stderr } = w.run('connect', '--yes');
  assert.equal(status, 1);
  assert.match(stdout, /not written by Pelote/);
  assert.equal(stderr, '');
  assert.ok(!existsSync(w.file('claude')));
  intact();
});

test('a change saved by an editor at the same moment wins', t => {
  const w = world(t, { codex: null });
  mkdirSync(join(w.root, 'claude'));
  const original = '{"model":"before"}';
  writeFileSync(w.file('claude'), original);
  // The editor saves just after Pelote prepared its own version.
  const editor = 'data:text/javascript,' + encodeURIComponent(`import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    const write = fs.writeFileSync; fs.writeFileSync = (file, ...rest) => { write(file, ...rest);
      if (String(file).includes('settings.json.pelote-')) write(process.env.CLAUDE_CONFIG_DIR + '/settings.json', '{"model":"after"}'); };
    syncBuiltinESMExports();`);
  const run = command => spawnSync(process.execPath, ['--import', editor, join(import.meta.dirname, 'pelote.mjs'), ...command], { env: w.env, encoding: 'utf8' });
  const first = run(['connect', '--yes']);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"model":"after"}');
  assert.equal(first.status, 1);
  assert.equal(first.stderr, '');
  assert.match(first.stdout, /changed meanwhile/);
  assert.match(w.run('waiting').stdout, /not connected yet/);
  writeFileSync(w.file('claude'), original);
  w.run('connect', '--yes');
  const second = run(['disconnect']);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"model":"after"}');
  assert.equal(second.status, 1);
  assert.match(second.stdout, /changed meanwhile/);
  assert.ok(readdirSync(w.state).some(name => name.startsWith('settings-claude-')));
  assert.deepEqual(readdirSync(join(w.root, 'claude')), ['settings.json']);
});

test('each settings folder has its own choice and its own first news', t => {
  const w = world(t);
  const ask = text => ({ tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: text }] } });
  w.run('connect', '--yes');
  w.fire('codex', 'Stop');
  const first = { ...w.env };
  w.env.CLAUDE_CONFIG_DIR += '-b';
  w.env.CODEX_HOME += '-b';
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', { ...ask('Shown?'), session_id: 'b' });
  assert.match(w.run('waiting').stdout, /Codex has not reported since connect[^\n]*codex-b/);
  assert.doesNotMatch(w.run('waiting').stdout, /not reported since connect[^\n]*codex\/hooks/);
  Object.assign(w.env, first);
  w.fire('claude', 'PermissionRequest', ask('Private?'));
  const { stdout } = w.run('waiting');
  assert.match(stdout, /Shown\?/);
  assert.doesNotMatch(stdout, /Private/);
});

test('settings that Pelote created, then moved, are cleaned at their new address', t => {
  const w = world(t, { claude: null });
  w.run('connect', '--yes');
  renameSync(join(w.root, 'codex'), join(w.root, 'moved'));
  w.env.CODEX_HOME = join(w.root, 'moved');
  assert.match(w.run('connect', '--yes').stdout, /Run disconnect, then connect/);
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(hooks(w.file('codex')), 0);
  assert.ok(!existsSync(w.state));
  assert.equal(w.run('connect', '--yes').status, 0);
  assert.equal(w.run('disconnect').status, 0);
});

test('hooks written another way by an editor are still found', t => {
  const w = world(t, { codex: null });
  mkdirSync(join(w.root, 'claude'));
  writeFileSync(w.file('claude'), '{"model":"opus"}');
  w.run('connect', '--yes');
  const same = readFileSync(w.file('claude'), 'utf8').replaceAll("'", '\\u0027').replaceAll('/', '\\/');
  assert.ok(JSON.stringify(JSON.parse(same)).includes("hook.sh'"));
  writeFileSync(w.file('claude'), same);
  const { status, stdout } = w.run('disconnect');
  assert.equal(status, 0, stdout);
  assert.deepEqual(JSON.parse(readFileSync(w.file('claude'), 'utf8')), { model: 'opus' });
});

test('a damaged record does not stop disconnect, and stays on disk', t => {
  const w = world(t);
  w.run('connect', '--yes');
  const name = readdirSync(w.state).find(row => row.startsWith('settings-claude-'));
  writeFileSync(join(w.state, name), '');
  const { status, stdout } = w.run('disconnect');
  assert.equal(status, 0, stdout);
  for (const client of ['claude', 'codex']) if (existsSync(w.file(client))) assert.ok(!readFileSync(w.file(client), 'utf8').includes('hook.sh'));
  assert.ok(existsSync(join(w.state, name)));
  assert.ok(stdout.includes(name));
});

test('a setting added after the hooks does not ask to connect again', t => {
  const w = world(t, { codex: null });
  mkdirSync(join(w.root, 'claude'));
  writeFileSync(w.file('claude'), '{"theme":"dark"}');
  w.run('connect', '--yes');
  writeFileSync(w.file('claude'), JSON.stringify({ ...JSON.parse(readFileSync(w.file('claude'), 'utf8')), model: 'opus' }));
  assert.match(w.run('connect', '--yes').stdout, /already connected/);
});

test('settings that cannot be written are named in plain words, and the other client is connected', t => {
  const w = world(t);
  mkdirSync(join(w.root, 'claude'));
  chmodSync(join(w.root, 'claude'), 0o500);
  const { status, stdout, stderr } = w.run('connect', '--yes');
  chmodSync(join(w.root, 'claude'), 0o700);
  assert.equal(status, 1);
  assert.equal(stderr, '');
  assert.match(stdout, /Claude Code: not connected, this file cannot be written/);
  assert.match(stdout, /Codex: connected/);
});

test('the terminal answers a request for help, and gives a command that works from anywhere', t => {
  const w = world(t);
  for (const word of ['--help', '-h', 'help']) {
    const { status, stdout } = w.run(word);
    assert.deepEqual([status, stdout.startsWith('Usage:')], [0, true]);
  }
  for (const word of ['connect', 'waiting', 'disconnect']) assert.equal(w.run(word, '--help').status, 0);
  assert.match(w.run('connect').stdout, /will add/);  // Asking for help changed nothing.
  assert.equal(w.run('waiting', '--watch', '--json').status, 2);
  const { stdout } = w.run('connect', '--yes');
  assert.ok(stdout.includes(`node '${join(import.meta.dirname, 'pelote.mjs')}' waiting`));
  assert.match(stdout, /full copy of the current settings, with any key/);
});

test('leaving several settings folders says that each needs its own connect', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  assert.doesNotMatch(w.run('disconnect').stdout, /once for each/);
  w.run('connect', '--yes');
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'work');
  w.run('connect', '--yes');
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'third');
  assert.doesNotMatch(w.run('connect', '--yes').stdout, /still keeps the text/);
  w.run('connect', '--yes', '--show-questions');
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'fourth');
  assert.match(w.run('connect', '--yes').stdout, /Another connected settings folder still keeps the text/);
  writeFileSync(w.file('claude'), readFileSync(w.file('claude'), 'utf8').replace('{', '{"disableAllHooks":true,'));
  assert.match(w.run('connect', '--yes').stdout, /already connected\.\n {2}Hooks are turned off/);
  assert.match(w.run('disconnect').stdout, /left several settings folders[^\n]*connect once for each/);
  // Only the folders that Pelote really left count.
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'third');
  w.run('connect', '--yes');
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'fourth');
  w.run('connect', '--yes');
  writeFileSync(w.file('claude'), readFileSync(w.file('claude'), 'utf8') + '// note');
  assert.doesNotMatch(w.run('disconnect').stdout, /left several settings folders/);
});

test('a connect that ends inside another one never leaves hooks without their note', t => {
  const w = world(t, { codex: null }), cli = join(import.meta.dirname, 'pelote.mjs');
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  writeFileSync(w.file('claude'), '{"model" : "opus"}');
  // Another connect runs whole, just before this one puts its settings in place: after its last look, and before the rename.
  const between = 'data:text/javascript,' + encodeURIComponent(`import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { syncBuiltinESMExports } from 'node:module';
    const rename = fs.renameSync;
    let once = false;
    fs.renameSync = (from, to) => {
      if (!once && to.endsWith('settings.json')) { once = true; if (spawnSync(process.execPath, [${JSON.stringify(cli)}, 'connect', '--yes']).status) process.exit(9); }
      rename(from, to);
    };
    syncBuiltinESMExports();`);
  assert.equal(spawnSync(process.execPath, ['--import', between, cli, 'connect', '--yes'], { env: w.env }).status, 0);
  w.fire('claude', 'UserPromptSubmit');
  assert.match(w.run('waiting').stdout, /Last heard: Claude Code just now/);
  assert.equal(readdirSync(w.state).filter(name => name.startsWith('settings-')).length, 1);
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"model" : "opus"}');
  assert.ok(!existsSync(w.state));
});

test('three connects at the same instant leave Pelote connected', async t => {
  const w = world(t);
  await Promise.all([1, 2, 3].map(() => new Promise(done => spawn(process.execPath,
    [join(import.meta.dirname, 'pelote.mjs'), 'connect', '--yes'], { env: w.env, stdio: 'ignore' }).on('close', done))));
  assert.doesNotMatch(w.run('waiting').stdout, /not connected|cannot|missing/);
  assert.equal(readdirSync(w.state).filter(name => name.startsWith('settings-')).length, 2, 'one note for each tool');
  assert.match(w.run('connect', '--yes').stdout, /Claude Code: already connected[^]*Codex: already connected/);
  assert.equal(w.run('disconnect').status, 0);
  assert.ok(!existsSync(w.file('claude')) && !existsSync(w.state));
});

test('settings that moved are given back at their new address, never to another profile', t => {
  const w = world(t, { codex: null });
  const original = '{ "model" : "opus", "key" : "secret" }';
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  writeFileSync(w.file('claude'), original);
  w.run('connect', '--yes');
  // The folder is renamed, and a new profile starts at the old address.
  const first = w.env.CLAUDE_CONFIG_DIR, moved = join(w.root, 'personal');
  renameSync(first, moved);
  mkdirSync(first);
  assert.match(w.run('connect', '--yes').stdout, /Run disconnect, then connect/);
  writeFileSync(w.file('claude'), '{}');
  assert.match(w.run('waiting').stdout, /no longer has the Pelote hooks/);
  assert.equal(w.run('connect', '--yes').status, 0);
  w.env.CLAUDE_CONFIG_DIR = moved;
  assert.equal(w.run('connect', '--yes').status, 0);  // Two profiles now, each with its own name.
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(join(first, 'settings.json'), 'utf8'), '{}');
  assert.deepEqual(JSON.parse(readFileSync(w.file('claude'), 'utf8')), JSON.parse(original));
  // Only the first settings are left: they had moved, so nobody could tell where they belong.
  const [kept, ...others] = readdirSync(w.state);
  assert.deepEqual([readFileSync(join(w.state, kept), 'utf8'), others], [original, []]);
  unlinkSync(join(w.state, kept));
  // Only renamed: the first bytes come back.
  writeFileSync(w.file('claude'), original);
  w.run('connect', '--yes');
  renameSync(moved, moved + '2');
  w.env.CLAUDE_CONFIG_DIR = moved + '2';
  assert.match(w.run('disconnect').stdout, /settings back as they were/);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), original);
});

for (const leaves of [true, false]) test(`hooks that moved away never speak for the profile that took their place, ${leaves ? 'after disconnect' : 'connected again at once'}`, t => {
  const w = world(t), first = { CLAUDE_CONFIG_DIR: w.env.CLAUDE_CONFIG_DIR, CODEX_HOME: w.env.CODEX_HOME };
  for (const dir of Object.values(first)) mkdirSync(dir);
  writeFileSync(w.file('claude'), '{"model":"opus"}');
  w.run('connect', '--yes');
  for (const [name, dir] of Object.entries(first)) { renameSync(dir, dir + '-moved'); mkdirSync(dir); w.env[name] = dir; }
  for (const id of ['claude', 'codex']) writeFileSync(w.file(id), '{}');
  if (leaves) {
    const { stdout, status } = w.run('disconnect');
    assert.equal(status, 1);
    assert.match(stdout, /Claude Code: this file has no hook of Pelote any more/);
    assert.equal(readFileSync(stdout.match(/Your settings from before connect: (.+)/)[1], 'utf8'), '{"model":"opus"}');
  }
  const again = w.run('connect', '--yes', '--show-questions');
  assert.equal(again.status, 0);
  if (!leaves) assert.equal(readFileSync(again.stdout.match(/Its settings from before the earlier connect: (.+)/)[1], 'utf8'), '{"model":"opus"}');
  const all = () => readdirSync(join(w.state, 'waits')).map(name => readFileSync(join(w.state, 'waits', name), 'utf8')).join();
  for (const [name, dir] of Object.entries(first)) w.env[name] = dir + '-moved';
  for (const id of ['claude', 'codex']) w.fire(id, 'Stop', { last_assistant_message: 'Is the private name Zelda?', background_tasks: [] });
  assert.doesNotMatch(all(), /Zelda/);
  Object.assign(w.env, first);
  for (const id of ['claude', 'codex']) w.fire(id, 'Stop', { last_assistant_message: 'Is the chosen name Link?', background_tasks: [] });
  assert.equal(all().match(/Link/g).length, 2);
});

test('two connected profiles that swap their names keep their own settings', t => {
  const w = world(t, { codex: null });
  const [a, b] = ['a', 'b'].map(name => join(w.root, name));
  for (const dir of [a, b]) {
    mkdirSync(dir);
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ key: dir }));
    w.env.CLAUDE_CONFIG_DIR = dir;
    w.run('connect', '--yes', '--show-questions');
  }
  renameSync(a, a + '-'); renameSync(b, a); renameSync(a + '-', b);
  assert.match(w.run('waiting').stdout, /moved since connect[^]*moved since connect/);
  assert.match(w.run('connect', '--yes').stdout, /Run disconnect, then connect[^]*no longer kept/);
  assert.equal(w.run('disconnect').status, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(a, 'settings.json'), 'utf8')), { key: b });
  assert.deepEqual(JSON.parse(readFileSync(join(b, 'settings.json'), 'utf8')), { key: a });
  assert.ok(!existsSync(w.state));
});

test('a link to the settings that is replaced by a file is said, and both are cleaned', t => {
  const w = world(t, { codex: null });
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  const real = join(w.root, 'dot.json');
  writeFileSync(real, '{}');
  symlinkSync(real, w.file('claude'));
  w.run('connect', '--yes');
  w.fire('claude', 'UserPromptSubmit');
  assert.equal(w.run('waiting', '--short').stdout.trim(), '');
  for (const text of [readFileSync(real, 'utf8'), '{"model":"opus"}']) {
    unlinkSync(w.file('claude'));
    writeFileSync(w.file('claude'), text);
    assert.equal(w.run('waiting', '--short').stdout.trim(), 'Claude Code not heard');
    assert.match(w.run('waiting').stdout, /moved since connect/);
    assert.match(w.run('connect', '--yes').stdout, /Run disconnect, then connect/);
  }
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(real, 'utf8'), '{}');
  assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"model":"opus"}');
});

test('a note without the earlier settings never deletes the file', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  const note = join(w.state, readdirSync(w.state).find(name => name.startsWith('settings-')));
  const { original, ...rest } = JSON.parse(readFileSync(note, 'utf8'));
  assert.equal(original, null);
  writeFileSync(note, JSON.stringify(rest));
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(w.file('claude'), 'utf8').trim(), '{}');
});

test('settings that a rewrite would change are refused, and leftovers with a key are removed', t => {
  const w = world(t, { codex: null });
  const file = w.file('claude');
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  for (const bytes of ['{"id":1234567890123456789}', '{"n":0.12345678901234567}', Buffer.from('{"a":"Café"}', 'latin1')]) {
    writeFileSync(file, bytes);
    assert.match(w.run('connect', '--yes').stdout, /not plain JSON/);
    assert.deepEqual(readFileSync(file), Buffer.from(bytes));
  }
  writeFileSync(file, '{"id":"1234567890123456789","n":1.5}');
  writeFileSync(file + '.pelote-99999999', '{"key":"secret"}');
  assert.equal(w.run('connect', '--yes').status, 0);
  assert.ok(!existsSync(file + '.pelote-99999999'));
  // Bytes that are not UTF-8 are not rewritten either on the way out.
  const bytes = Buffer.from(readFileSync(file, 'utf8').replace('1.5', '1.5,"t":"Café"'), 'latin1');
  writeFileSync(file, bytes);
  assert.equal(w.run('disconnect').status, 1);
  assert.deepEqual(readFileSync(file), bytes);
});

test('an address that cannot be followed for Codex does not keep Claude Code connected', t => {
  const w = world(t);
  w.run('connect', '--yes');
  renameSync(w.env.CODEX_HOME, w.env.CODEX_HOME + '-old');
  writeFileSync(w.env.CODEX_HOME, 'a file');
  assert.match(w.run('disconnect').stdout, /Claude Code: settings back as they were/);
  assert.ok(!existsSync(w.file('claude')));
});

test('a file with a second name is left alone', t => {
  const w = world(t, { codex: null });
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  writeFileSync(w.file('claude'), '{}');
  linkSync(w.file('claude'), join(w.root, 'dotfile'));
  assert.match(w.run('connect', '--yes').stdout, /hard link/);
  assert.equal(readFileSync(join(w.root, 'dotfile'), 'utf8'), '{}');
  assert.equal(lstatSync(w.file('claude')).nlink, 2);
});

test('a link that was moved, or a file that was protected, while the question was on the screen: nothing is written', { skip: process.getuid?.() === 0 && 'rights do not stop root' }, t => {
  for (const change of ["fs.unlinkSync(file); fs.symlinkSync(other, file)", "fs.chmodSync(real, 0o444)", "fs.linkSync(real, other + '.twin')"]) {
    const w = world(t, { codex: null }), real = join(w.root, 'real.json'), other = join(w.root, 'other.json');
    mkdirSync(w.env.CLAUDE_CONFIG_DIR);
    for (const file of [real, other]) writeFileSync(file, '{}');
    symlinkSync(real, w.file('claude'));
    // The plan is what the person saw. The change comes before the yes.
    const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', `import fs from 'node:fs';
      import { apply, installReceiver, planAll } from ${JSON.stringify(new URL('./connect.mjs', import.meta.url).href)};
      const [file, real, other] = ${JSON.stringify([w.file('claude'), real, other])}, [step] = planAll({ only: ['claude'] });
      installReceiver(); ${change};
      try { apply(step); console.log('written'); } catch (error) { console.log(error.constructor.name); }`], { env: w.env, encoding: 'utf8' });
    assert.equal(stdout, 'Changed\n', change + stderr);
    for (const file of [real, other]) assert.equal(readFileSync(file, 'utf8'), '{}', change);
    assert.match(w.run('waiting').stdout + w.run('waiting').stderr, /not connected yet/, change);
  }
});

test('texts stop being kept even when the settings cannot be edited or the client is gone', t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions');
  const ask = n => w.fire('codex', 'PreToolUse', { tool_name: 'request_user_input', tool_use_id: n, tool_input: { questions: [{ question: `Secret ${n}?` }] } });
  ask('one');
  assert.match(w.run('waiting').stdout, /Secret one/);
  const settings = readFileSync(w.file('codex'), 'utf8');
  writeFileSync(w.file('codex'), settings.replace('{', '{ // mine\n'));
  assert.match(w.run('connect').stdout, /Codex: until now Pelote kept the text[^]*Nothing was changed/);
  assert.match(w.run('waiting').stdout, /Secret one/);
  assert.match(w.run('connect', '--yes').stdout, /Codex: the text of its questions is no longer kept/);
  assert.doesNotMatch(w.run('waiting').stdout, /Secret/);
  writeFileSync(w.file('codex'), settings);
  ask('two');
  assert.match(w.run('waiting').stdout, /Answer a question in Codex/);
  for (const name of readdirSync(join(w.state, 'waits'))) assert.doesNotMatch(readFileSync(join(w.state, 'waits', name), 'utf8'), /Secret/);
  // The client left the PATH.
  w.run('connect', '--yes', '--show-questions');
  unlinkSync(join(w.root, 'bin', 'claude'));
  assert.match(w.run('connect', '--yes').stdout, /Claude Code: the text of its questions is no longer kept/);
});

test('a missing hook is said, and connect puts it back', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('codex', 'UserPromptSubmit');
  w.fire('claude', 'UserPromptSubmit');
  assert.equal(w.run('waiting', '--short').stdout.trim(), '');
  const data = JSON.parse(readFileSync(w.file('codex'), 'utf8'));
  delete data.hooks.PreToolUse;
  writeFileSync(w.file('codex'), JSON.stringify(data));
  assert.match(w.run('waiting').stdout, /Some Pelote hooks are missing from the settings of Codex/);
  assert.equal(w.run('waiting', '--short').stdout.trim(), 'Codex not heard');
  w.run('connect', '--yes');
  w.fire('codex', 'UserPromptSubmit');
  assert.equal(w.run('waiting', '--short').stdout.trim(), '');
});

test('settings that report to another Pelote folder are said, with the command to use', t => {
  const w = world(t);
  w.env.PELOTE_HOME = join(w.root, "it's work");
  assert.match(w.run('connect', '--yes').stdout, /PELOTE_HOME='.*work' node .* waiting/);
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'x' } });
  delete w.env.PELOTE_HOME;  // Another terminal.
  const waiting = w.run('waiting').stdout;
  assert.match(waiting, /Claude Code reports to another Pelote folder/);
  assert.equal(w.run('waiting', '--short').stdout.trim(), 'Claude Code reports elsewhere, Codex reports elsewhere');
  assert.match(w.run('waiting', '--json').stderr, /report to another Pelote folder\. The user can run: node pelote\.mjs waiting/);
  const { status, stdout } = w.run('disconnect');
  assert.equal(status, 1);
  assert.doesNotMatch(stdout, /was not connected/);
  assert.equal(hooks(w.file('claude')), 13);
  const follow = line => spawnSync('/bin/sh', ['-c', line.replace(/ node /, ` '${process.execPath}' `)], { env: w.env, encoding: 'utf8' });
  assert.match(follow(waiting.match(/PELOTE_HOME=.*waiting/)[0]).stdout, /Needs an approval/);
  assert.equal(follow(stdout.match(/PELOTE_HOME=.*disconnect/)[0]).status, 0);
  assert.equal(hooks(w.file('claude')) + hooks(w.file('codex')), 0);
  const last = w.run('disconnect').stdout;
  assert.match(last, /^Pelote was not connected\. It looked here:/);
  assert.ok(last.includes(w.file('claude')) && last.includes(w.file('codex')));
});

test('another Pelote folder is said even when this one is connected and calm', t => {
  const w = world(t);
  const work = join(w.root, 'work'), away = join(w.root, 'away');
  w.env.PELOTE_HOME = away;
  w.run('connect', '--yes');  // The usual settings report to the other folder.
  const usual = w.env.CLAUDE_CONFIG_DIR;
  Object.assign(w.env, { CLAUDE_CONFIG_DIR: work, CODEX_HOME: join(work, 'codex'), PELOTE_HOME: w.state });
  w.run('connect', '--yes');
  for (const client of ['claude', 'codex']) w.fire(client, 'UserPromptSubmit');
  assert.equal(w.run('waiting', '--short').stdout, '');
  assert.doesNotMatch(w.run('waiting').stdout, /another Pelote folder/);
  w.env.CLAUDE_CONFIG_DIR = usual;
  assert.equal(w.run('waiting', '--short').stdout.trim(), 'Claude Code reports elsewhere');
  assert.match(w.run('waiting').stdout, /Claude Code reports to another Pelote folder\. Run: PELOTE_HOME=.*\/away' .* waiting/);
  assert.match(w.run('waiting', '--json').stderr, /Claude Code in use here report to another Pelote folder/);
});

test('two Pelote folders keep two sets of settings apart', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes', '--show-questions');
  const personal = { ...w.env };
  Object.assign(w.env, { CLAUDE_CONFIG_DIR: join(w.root, 'work'), PELOTE_HOME: join(w.root, 'work-state') });
  w.run('connect', '--yes');
  Object.assign(w.env, personal);
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Private draft?' }] } });
  assert.match(w.run('waiting').stdout, /Private draft/);
  Object.assign(w.env, { CLAUDE_CONFIG_DIR: join(w.root, 'work'), PELOTE_HOME: join(w.root, 'work-state') });
  assert.doesNotMatch(w.run('waiting').stdout, /Atlas|Private/);
  assert.equal(w.run('disconnect').status, 0);
  Object.assign(w.env, personal);
  assert.match(w.run('waiting').stdout, /Private draft/);
});

const secretQuestion = n => ({ tool_name: 'AskUserQuestion', tool_use_id: n, tool_input: { questions: [{ question: `Secret ${n}?` }] } });

test('texts stop being kept when the settings cannot be written, and when disconnect cannot finish', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', secretQuestion('one'));
  chmodSync(w.env.CLAUDE_CONFIG_DIR, 0o500);
  try {
    const again = w.run('connect', '--yes');
    assert.equal(again.status, 1);
    assert.match(again.stdout, /cannot be written/);
    assert.match(w.run('waiting').stdout, /Answer a question in Claude Code/);
    const out = w.run('disconnect');
    assert.equal(out.status, 1);
    assert.match(out.stdout, /cannot be written/);
  } finally { chmodSync(w.env.CLAUDE_CONFIG_DIR, 0o700); }
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', secretQuestion('two'));
  assert.match(w.run('waiting').stdout, /Secret two/);
  writeFileSync(w.file('claude'), readFileSync(w.file('claude'), 'utf8').replace('{', '{ // mine\n'));
  assert.equal(w.run('disconnect').status, 1);
  assert.doesNotMatch(w.run('waiting').stdout, /Secret/);
});

test('a record that cannot be read is said, and never looks calm', t => {
  const w = world(t);
  w.run('connect', '--yes');
  w.fire('codex', 'UserPromptSubmit');
  w.fire('claude', 'PermissionRequest', secretQuestion('one'));
  const record = readdirSync(w.state).find(row => row.startsWith('settings-claude-'));
  writeFileSync(join(w.state, record), '{"id":');
  assert.match(w.run('waiting').stdout, /Pelote cannot read its note about Claude Code/);
  assert.equal(w.run('waiting', '--short').stdout.trim(), 'Claude Code not heard');
  assert.match(w.run('waiting', '--json').stderr, /cannot read its note/);
  w.run('disconnect');
  assert.match(w.run('waiting').stdout, /not connected yet/);
});

test('disconnect leaves a file with a second name alone, and leftovers of a failed write go', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  linkSync(w.file('claude'), join(w.root, 'second.json'));
  const before = readFileSync(w.file('claude'), 'utf8');
  const out = w.run('disconnect');
  assert.equal(out.status, 1);
  assert.match(out.stdout, /second name/);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), before);
  unlinkSync(join(w.root, 'second.json'));
  const gone = spawnSync(process.execPath, ['-e', '']).pid;
  writeFileSync(join(w.state, `before-claude-0123456789ab.json.pelote-${gone}`), 'key');
  assert.equal(w.run('disconnect').status, 0);
  assert.ok(!existsSync(w.state));
});

test('a Pelote folder that cannot be written is said in one sentence', t => {
  const w = world(t);
  mkdirSync(w.state, { mode: 0o500 });
  const { status, stdout, stderr } = w.run('connect', '--yes');
  chmodSync(w.state, 0o700);
  assert.deepEqual([status, stderr], [1, '']);
  assert.match(stdout, /Pelote cannot write in/);
});

test('hooks replaced by another tool, moved to another Pelote folder or left without Node.js are said', t => {
  const w = world(t, { codex: null });
  const calm = () => w.run('waiting', '--short').stdout.trim();
  w.run('connect', '--yes');
  w.fire('claude', 'UserPromptSubmit');
  assert.equal(calm(), '');
  const settings = readFileSync(w.file('claude'), 'utf8'), data = JSON.parse(settings);
  data.hooks.PermissionRequest = [{ hooks: [{ type: 'command', command: 'true' }] }];
  writeFileSync(w.file('claude'), JSON.stringify(data));
  assert.match(w.run('waiting').stdout, /Some Pelote hooks are missing/);
  writeFileSync(w.file('claude'), settings);
  const hook = join(w.state, 'hook.sh'), script = readFileSync(hook, 'utf8');
  writeFileSync(hook, script.replace(/^node=.*$/m, "node='/gone/it'\\''s/node'"));
  assert.match(w.run('waiting').stdout, /The Node.js that Pelote used is gone/);
  writeFileSync(hook, script);
  assert.equal(calm(), '');
  writeFileSync(w.file('claude'), settings.replaceAll('/state/', '/other/'));
  assert.match(w.run('waiting').stdout, /now reports to another Pelote folder/);
  assert.equal(calm(), 'Claude Code not heard');
});

test('settings moved behind a link are said, and disconnect gives back the first bytes', t => {
  const w = world(t, { codex: null });
  mkdirSync(w.env.CLAUDE_CONFIG_DIR);
  writeFileSync(w.file('claude'), '{"model" : "opus"}');
  w.run('connect', '--yes');
  w.fire('claude', 'UserPromptSubmit');
  renameSync(w.file('claude'), join(w.root, 'dot.json'));
  symlinkSync(join(w.root, 'dot.json'), w.file('claude'));
  assert.match(w.run('waiting').stdout, /moved since connect/);
  assert.match(w.run('connect', '--yes').stdout, /Run disconnect, then connect/);
  assert.match(w.run('disconnect').stdout, /settings back as they were/);
  assert.equal(readFileSync(w.file('claude'), 'utf8'), '{"model" : "opus"}');
  assert.ok(lstatSync(w.file('claude')).isSymbolicLink());
  assert.equal(w.run('connect', '--yes').status, 0);
});

test('a Pelote folder that became read-only does not keep the second client connected', t => {
  const w = world(t);
  for (const client of ['claude', 'codex']) { mkdirSync(w.env[client === 'claude' ? 'CLAUDE_CONFIG_DIR' : 'CODEX_HOME']); writeFileSync(w.file(client), '{}'); }
  w.run('connect', '--yes');
  chmodSync(w.state, 0o500);
  const out = w.run('disconnect');
  chmodSync(w.state, 0o700);
  assert.deepEqual([out.status, out.stderr], [1, '']);
  assert.match(out.stdout, /could not be removed/);
  for (const client of ['claude', 'codex']) assert.equal(readFileSync(w.file(client), 'utf8'), '{}');
  assert.equal(w.run('disconnect').status, 0);
  assert.ok(!existsSync(w.state));
});

test('settings already used by another Pelote folder are left to it', t => {
  const w = world(t, { claude: null });
  const shared = { ...w.env };
  w.run('connect', '--yes');
  const settings = readFileSync(w.file('codex'), 'utf8');
  w.env.PELOTE_HOME = join(w.root, 'other');
  const second = w.run('connect', '--yes');
  assert.equal(second.status, 1);
  assert.match(second.stdout, /already reports to another Pelote folder, .*state/);
  w.run('disconnect');
  assert.equal(readFileSync(w.file('codex'), 'utf8'), settings);
  Object.assign(w.env, shared);
  w.fire('codex', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' } });
  assert.equal(w.run('waiting', '--short').stdout.trim(), '1 approval');
});

test('a text that cannot be erased is said, and the next connect tries again', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes', '--show-questions');
  w.fire('claude', 'PermissionRequest', secretQuestion('one'));
  const waits = join(w.state, 'waits'), held = () => readdirSync(waits).some(name => readFileSync(join(waits, name), 'utf8').includes('Secret'));
  chmodSync(waits, 0o500);
  const first = w.run('connect', '--yes');
  chmodSync(waits, 0o700);
  assert.equal(first.status, 1);
  assert.match(first.stdout, /could not be erased/);
  assert.ok(held());
  assert.equal(w.run('connect', '--yes').status, 0);
  assert.ok(!held());
});

test('a file made by Pelote, then moved behind a link, is not deleted', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  mkdirSync(join(w.root, 'dotfiles'));
  renameSync(w.file('claude'), join(w.root, 'dotfiles', 's.json'));
  symlinkSync(join(w.root, 'dotfiles', 's.json'), w.file('claude'));
  assert.equal(w.run('disconnect').status, 0);
  assert.equal(readFileSync(w.file('claude'), 'utf8').trim(), '{}');
});

test('a link to the Pelote folder is the same folder', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  w.fire('claude', 'UserPromptSubmit');
  symlinkSync(w.state, join(w.root, 'alias'));
  w.env.PELOTE_HOME = join(w.root, 'alias');
  assert.equal(w.run('waiting', '--short').stdout.trim(), '');
  assert.match(w.run('connect', '--yes').stdout, /already connected/);
  assert.equal(w.run('disconnect').status, 0);
});

test('a link used as the Pelote folder still leads somewhere after disconnect', t => {
  const w = world(t);
  const target = join(w.root, 'notes');
  mkdirSync(target);
  w.env.PELOTE_HOME = join(w.root, 'link');
  symlinkSync(target, w.env.PELOTE_HOME);
  for (let i = 0; i < 2; i++) {
    assert.equal(w.run('connect', '--yes').status, 0);
    assert.equal(w.run('disconnect').status, 0);
    assert.deepEqual(readdirSync(target), []);
  }
});

test('a file in the place of the Pelote folder is named, and nothing changes', t => {
  const w = world(t);
  w.env.PELOTE_HOME = join(w.root, 'file');
  writeFileSync(w.env.PELOTE_HOME, 'mine');
  for (const args of [['connect', '--yes'], ['disconnect'], ['waiting'], ['waiting', '--short']]) {
    const { status, stdout, stderr } = w.run(...args);
    assert.equal(status, 1);
    assert.match(stderr, /^This is not a folder[^\n]*file\nCorrect PELOTE_HOME, then try again\.\n$/);
    assert.equal(stdout, args.includes('--short') ? 'Pelote: cannot read\n' : '');
  }
  assert.equal(readFileSync(w.env.PELOTE_HOME, 'utf8'), 'mine');
  assert.ok(!existsSync(w.file('claude')));
});

test('following the advice for a copy of connected settings connects both', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  const [first, copy] = [w.env.CLAUDE_CONFIG_DIR, join(w.root, 'copy')];
  mkdirSync(copy);
  writeFileSync(join(copy, 'settings.json'), readFileSync(w.file('claude')));
  w.env.CLAUDE_CONFIG_DIR = copy;
  assert.match(w.run('connect', '--yes').stdout, /are a copy of connected ones\. Keep CLAUDE_CONFIG_DIR as it is now/);
  assert.equal(w.run('disconnect').status, 0);
  for (const folder of [copy, first]) {
    w.env.CLAUDE_CONFIG_DIR = folder;
    assert.equal(w.run('connect', '--yes').status, 0);
  }
  assert.match(w.run('waiting').stdout, /^Nothing reported/m);
});

test('a connection that cannot be updated is not called missing', t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  linkSync(w.file('claude'), join(w.root, 'copy'));
  const { status, stdout } = w.run('connect', '--yes', '--show-questions');
  assert.equal(status, 1);
  assert.match(stdout, /^Claude Code: not updated, this file has a second name.*The hooks from an earlier connect are still there\./);
  assert.doesNotMatch(stdout, /not connected/);
});

test('the hooks never depend on a folder that fnm makes for one terminal', t => {
  const w = world(t, { codex: null });
  const session = join(w.root, 'fnm_multishells', '123_456', 'bin');
  mkdirSync(session, { recursive: true });
  symlinkSync(process.execPath, join(session, 'node'));
  w.env.PATH = session + ':' + w.env.PATH;
  w.run('connect', '--yes');
  assert.doesNotMatch(readFileSync(join(w.state, 'hook.sh'), 'utf8'), /fnm_multishells/);
});

// Only connect has the temporary launcher on PATH. The next shell starts in another project.
function temporaryLauncher(t) {
  const w = world(t, { codex: null });
  const bin = join(w.root, 'bin'), temporary = join(w.root, 'node_modules', '.bin');
  mkdirSync(temporary, { recursive: true });
  const launcher = join(temporary, 'pelote');
  symlinkSync(join(import.meta.dirname, 'pelote.mjs'), launcher);
  symlinkSync(process.execPath, join(bin, 'node'));
  writeFileSync(join(w.project, 'pelote.mjs'), 'process.exit(42);');
  const fresh = { ...w.env, PATH: bin };
  delete fresh.PELOTE_HOME;
  const follow = command => spawnSync('/bin/sh', ['-c', command],
    { cwd: w.project, env: fresh, encoding: 'utf8' });
  function connect() {
    const connected = spawnSync(process.execPath, [launcher, 'connect', '--yes', '--claude'],
      { cwd: w.root, env: { ...w.env, PATH: temporary + ':' + bin }, encoding: 'utf8' });
    assert.equal(connected.status, 0, connected.stderr || connected.stdout);
    const [, waiting] = connected.stdout.match(/from any folder:\n +(.+ waiting)$/m);
    const [, disconnect] = connected.stdout.match(/until "(.+ disconnect)" puts them back/);
    return { waiting, disconnect };
  }
  return { w, fresh, follow, connect };
}

test('commands from a temporary npx launcher work in a new terminal', t => {
  const { w, follow, connect } = temporaryLauncher(t);
  const { waiting, disconnect } = connect();
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'x' } });
  const result = follow(waiting);
  assert.equal(result.status, 0, result.stderr || waiting);
  assert.match(result.stdout, /Needs an approval/);
  const undone = follow(disconnect);
  assert.equal(undone.status, 0, undone.stderr || disconnect);
  assert.ok(!existsSync(w.file('claude')));
});

test('a temporary npx launcher keeps the default folder even after switching profiles', t => {
  const { w, fresh, follow, connect } = temporaryLauncher(t);
  const report = w.run('report', '--waiting', 'Keep this decision', '--project', 'other');
  assert.equal(report.status, 0);
  const file = join(w.state, 'reports', report.stdout.trim() + '.json');
  const before = readFileSync(file);
  fresh.PELOTE_HOME = w.state;
  delete w.env.PELOTE_HOME;
  const { waiting, disconnect } = connect();
  const result = follow(waiting);
  const undone = follow(disconnect);
  assert.equal(undone.status, 0, undone.stderr);
  assert.deepEqual(readFileSync(file), before);
  assert.ok(!existsSync(w.file('claude')));
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /Keep this decision/);
  assert.match(result.stdout, /Connected: Claude Code/);
});

test('a temporary npx launcher keeps a linked folder usable after disconnect', t => {
  const { w, follow, connect } = temporaryLauncher(t);
  const target = join(w.root, 'notes');
  mkdirSync(target);
  symlinkSync(target, w.state);
  const { disconnect } = connect();
  const undone = follow(disconnect);
  assert.equal(undone.status, 0, undone.stderr);
  assert.ok(!existsSync(w.file('claude')));
  assert.deepEqual(readdirSync(w.state), []);
});

test('a temporary npx launcher refuses a switched link until its original target is back', t => {
  const { w, fresh, follow, connect } = temporaryLauncher(t);
  const a = join(w.root, 'one'), b = join(w.root, 'two');
  mkdirSync(a);
  symlinkSync(a, w.state);
  const { waiting, disconnect } = connect();
  fresh.PELOTE_HOME = a;
  w.env.PELOTE_HOME = b;
  const report = w.run('report', '--waiting', 'Other decision', '--project', 'other');
  assert.equal(report.status, 0);
  const file = join(b, 'reports', report.stdout.trim() + '.json');
  const before = readFileSync(file);
  unlinkSync(w.state);
  symlinkSync(b, w.state);
  for (const command of [waiting, disconnect]) {
    const result = follow(command);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /now points elsewhere/);
    assert.equal(result.stdout, '');
  }
  assert.deepEqual(readFileSync(file), before);
  assert.ok(existsSync(w.file('claude')));
  unlinkSync(w.state);
  symlinkSync(a, w.state);
  assert.equal(follow(waiting).status, 0);
  assert.equal(follow(disconnect).status, 0);
  assert.deepEqual(readFileSync(file), before);
  assert.ok(!existsSync(w.file('claude')));
  assert.deepEqual(readdirSync(w.state), []);
});

test('a temporary npx launcher stops watching when a real directory becomes a link', async t => {
  const { w, fresh, follow, connect } = temporaryLauncher(t);
  const { waiting, disconnect } = connect();
  const original = join(w.root, 'original'), other = join(w.root, 'other');
  w.env.PELOTE_HOME = other;
  const report = w.run('report', '--waiting', 'Other decision', '--project', 'other');
  assert.equal(report.status, 0);
  const file = join(other, 'reports', report.stdout.trim() + '.json');
  const before = readFileSync(file);
  const child = spawn('/bin/sh', ['-c', 'exec /usr/bin/env ' + waiting + ' --watch'],
    { cwd: w.project, env: fresh, timeout: 8000 });
  t.after(() => child.kill());
  let out = '', switched = false;
  child.stdout.on('data', data => {
    out += data;
    if (!switched && out.includes('Connected: Claude Code')) {
      switched = true;
      renameSync(w.state, original);
      symlinkSync(other, w.state);
    }
    if (out.includes('Other decision')) child.kill();
  });
  const status = await new Promise(resolve => child.on('close', resolve));
  assert.ok(switched);
  assert.doesNotMatch(out, /Other decision/);
  assert.match(out, /now points elsewhere/);
  assert.equal(status, 1);
  assert.equal(follow(disconnect).status, 1);
  assert.deepEqual(readFileSync(file), before);
  unlinkSync(w.state);
  renameSync(original, w.state);
  assert.equal(follow(disconnect).status, 0);
});

test('the command shown for lost hooks repairs them, from any terminal', t => {
  const w = world(t, { codex: null });
  const pro = join(w.root, "it's pro"), usual = w.env.CLAUDE_CONFIG_DIR;
  for (const [folder, state, options] of [[usual, join(w.root, '.pelote'), []], [pro, join(w.root, '.pelote'), ['--show-questions']], [join(w.root, 'third'), join(w.root, 'other pelote'), []]]) {
    Object.assign(w.env, { CLAUDE_CONFIG_DIR: folder, PELOTE_HOME: state });
    w.run('connect', '--yes', ...options);
    w.fire('claude', 'Stop');
    writeFileSync(w.file('claude'), '{}');
    w.env.CLAUDE_CONFIG_DIR = join(w.root, 'nowhere');  // Another terminal.
    if (state.endsWith('.pelote')) delete w.env.PELOTE_HOME;
    const said = w.run('waiting').stdout;
    assert.match(said, /no longer has the Pelote hooks/);
    const command = said.match(/Run: (.* connect.*)$/m)[1];
    assert.match(command, / connect --claude/);
    assert.equal(command.includes('PELOTE_HOME='), !state.endsWith('.pelote'));
    assert.equal(command.includes('--show-questions'), options.length > 0);
    if (state.endsWith('.pelote')) delete w.env.PELOTE_HOME;
    const env = { ...w.env };
    delete env.PELOTE_HOME;  // The command alone is enough.
    assert.equal(spawnSync('/bin/sh', ['-c', command.replace(/(^| )node /, `$1'${process.execPath}' `) + ' --yes'], { env, encoding: 'utf8' }).status, 0);
    assert.doesNotMatch(w.run('waiting').stdout, /no longer has/);
  }
});

test('after the Pelote folder was lost, a profile not connected again does not pass for heard', t => {
  const w = world(t, { codex: null });
  const usual = w.env.CLAUDE_CONFIG_DIR, pro = join(w.root, 'pro');
  const use = folder => { w.env.CLAUDE_CONFIG_DIR = folder; };
  for (const folder of [usual, pro]) { use(folder); w.run('connect', '--yes'); }
  renameSync(w.state, w.state + ' lost');
  use(usual);
  assert.equal(w.run('connect', '--yes').status, 0);
  w.fire('claude', 'Stop');
  use(pro);  // Its hooks are still in its settings, and nobody reads them.
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'x' } });
  for (const folder of [pro, usual]) {
    use(folder);
    const said = w.run('waiting').stdout;
    assert.doesNotMatch(said, /Needs an approval/);
    assert.match(said, /^Connected: Claude Code \(~\/claude\)\. Not connected: Codex\./m);
  }
  use(pro);
  w.run('connect', '--yes');
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'x' } });
  assert.match(w.run('waiting').stdout, /Needs an approval[^]*^Connected: Claude Code \(~\/claude, ~\/pro\)\./m);
});

test('repairing one client leaves the settings and the texts of the other alone', t => {
  const w = world(t);
  w.run('connect', '--yes', '--show-questions', '--claude');
  assert.equal(existsSync(w.file('codex')), false);
  w.run('connect', '--yes', '--codex');
  const codex = readFileSync(w.file('codex'), 'utf8');
  assert.doesNotMatch(codex, / text"/);
  writeFileSync(w.file('claude'), '{}');
  const [, command] = w.run('waiting').stdout.match(/Run: .* connect (--claude --show-questions)$/m);
  assert.equal(w.run('connect', '--yes', ...command.split(' ')).status, 0);
  assert.equal(readFileSync(w.file('codex'), 'utf8'), codex);
  assert.match(readFileSync(w.file('claude'), 'utf8'), / text"/);
});

test('the approval hook of another program stays as it is, next to the one of Pelote: after connect, connect again and disconnect', t => {
  const w = world(t), other = { matcher: 'Bash', hooks: [{ type: 'command', command: '/opt/other/bin/answer --from "my phone"', timeout: 120 }] };
  const before = JSON.stringify({ hooks: { PermissionRequest: [other], Stop: [{ hooks: [{ type: 'command', command: 'true' }] }] } }, null, 2) + '\n';
  for (const name of ['claude', 'codex']) { mkdirSync(dirname(w.file(name)), { recursive: true }); writeFileSync(w.file(name), before); }
  const theirs = name => JSON.parse(readFileSync(w.file(name), 'utf8')).hooks.PermissionRequest.filter(group => JSON.stringify(group) === JSON.stringify(other)).length;
  const all = name => JSON.parse(readFileSync(w.file(name), 'utf8')).hooks.PermissionRequest.length;
  for (const options of [[], ['--show-questions'], []]) {
    assert.equal(w.run('connect', '--yes', ...options).status, 0);
    for (const name of ['claude', 'codex']) assert.deepEqual([theirs(name), all(name) > 1], [1, true], name + options);
  }
  assert.equal(w.run('disconnect').status, 0);
  for (const name of ['claude', 'codex']) assert.equal(readFileSync(w.file(name), 'utf8'), before);
});
