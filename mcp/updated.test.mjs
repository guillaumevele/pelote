// Pelote was updated, and connect was not run again: the hooks still use the copy of the version before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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
