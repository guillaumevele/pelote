// Pelote was updated, and connect was not run again: the hooks still use the copy of the version before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReader } from './sessions.mjs';
import { snapshot } from './open.mjs';
import { world } from './world.fixture.mjs';

const said = /^The hooks are those of another version of Pelote\. To use this one, run: (.+)$/m;

test('after an update, waiting says to connect again, with the same choice about texts', t => {
  for (const [name, older] of [
    ['receive.mjs', text => text + '\n// As the version before had it.\n'],
    ['hook.sh', text => text.replace('unset NODE_OPTIONS\n', '')]
  ]) {
    const w = world(t, { codex: null });
    w.run('connect', '--yes', '--show-questions');
    w.fire('claude', 'UserPromptSubmit');
    assert.doesNotMatch(w.run('waiting').stdout, said);
    const file = join(w.state, name);
    writeFileSync(file, older(readFileSync(file, 'utf8')));
    // Version 1.2.0 did not note the address as the terminal gives it.
    const record = join(w.state, readdirSync(w.state).find(row => row.startsWith('settings-claude-')));
    const { asked: _, ...earlier } = JSON.parse(readFileSync(record, 'utf8'));
    writeFileSync(record, JSON.stringify(earlier));
    const { stdout } = w.run('waiting');
    assert.match(stdout, said, name);
    assert.match(stdout, /Nothing reported\. Last heard: Claude Code just now/, 'the tool is still heard');
    assert.equal(w.run('waiting', '--short').stdout, '');
    const command = stdout.match(said)[1].replace(/(^| )node /, `$1'${process.execPath.replaceAll("'", "'\\''")}' `);
    assert.match(command, /connect --claude --show-questions$/);
    assert.equal(spawnSync('/bin/sh', ['-c', command + ' --yes'], { env: w.env, encoding: 'utf8' }).status, 0);
    assert.doesNotMatch(w.run('waiting').stdout, said);
  }
});

test('a broken or absent Pelote folder is not called another version', t => {
  const w = world(t, { codex: null });
  assert.doesNotMatch(w.run('waiting').stdout, said);
  w.run('connect', '--yes');
  appendFileSync(w.file('claude'), '\n');
  assert.doesNotMatch(w.run('waiting').stdout, said);
  w.run('disconnect');
  assert.doesNotMatch(w.run('waiting').stdout, said);
});

test('the plugin of OpenCode is asked for too, once the other tools are connected again', t => {
  const w = world(t, { codex: null, opencode: '1.16.2' });
  w.run('connect', '--yes');
  assert.doesNotMatch(w.run('waiting').stdout, said);
  const receiver = join(w.state, 'receive.mjs'), older = file => writeFileSync(file, readFileSync(file, 'utf8') + '\n// As the version before had it.\n');
  older(receiver);
  older(w.file('opencode'));
  assert.equal(w.run('connect', '--yes', '--claude').status, 0);
  // The receiver is new, and the plugin is still the earlier one.
  assert.match(w.run('waiting').stdout.match(said)?.[1] ?? '', /connect --opencode$/);
  assert.equal(w.run('connect', '--yes', '--opencode').status, 0);
  assert.doesNotMatch(w.run('waiting').stdout, said);
  // The choice about texts makes another plugin, of the same version.
  assert.equal(w.run('connect', '--yes', '--show-questions').status, 0);
  assert.doesNotMatch(w.run('waiting').stdout, said);
});

test('"open" says it too, in the terminal and on the page: many people never look at "waiting"', async t => {
  const w = world(t, { codex: null });
  w.run('connect', '--yes');
  const look = () => new Promise(done => {
    const child = spawn(process.execPath, [join(import.meta.dirname, 'pelote.mjs'), 'open', '--no-browser', '--no-notify', '--port', '0'], { env: w.env, stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '', page;
    child.stdout.on('data', data => { out += data; });
    child.stdout.on('data', async () => { const [address] = out.match(/http:\/\/\S+/) ?? []; if (address && !page) page = fetch(address + 'state.json').then(answer => answer.json()).catch(() => undefined); });
    // The line comes right after the last one of every start.
    child.stdout.on('data', () => { if (/Notifications are off/.test(out)) Promise.all([page, new Promise(rest => setTimeout(rest, 300))]).then(() => child.kill()); });
    child.on('close', async () => done({ out, update: (await page)?.hooks.update }));
  });
  const before = await look();
  assert.doesNotMatch(before.out, said);
  assert.equal(before.update, undefined);
  const receiver = join(w.state, 'receive.mjs');
  writeFileSync(receiver, readFileSync(receiver, 'utf8') + '\n// As the version before had it.\n');
  const { out, update } = await look();
  assert.match(out, said);
  // The page gives the line to copy: without connect, neither the notification of an approval nor a correction is at work.
  assert.match(update, /pelote\.mjs' connect --claude$/);
});

test('the page shows that line even while every tool is heard', () => {
  const read = { ...createReader({ folders: { claude: [], codex: [] } }).sessions(), at: Date.now() };
  const hooks = { listening: [{ tool: 'claude', folders: ['/x'], state: 'heard' }], update: 'pelote connect --claude' };
  assert.equal(snapshot({ read, hooks, folders: {}, command: 'pelote', home: '/home/x' }).hooks.update, 'pelote connect --claude');
  const view = readFileSync(join(import.meta.dirname, 'open-view.js'), 'utf8');
  assert.match(view, /deafOnes\(\)\.length \|\| S\.hooks\.update/);
});
