// The settings of other people: empty, protected, or written in a way that Pelote cannot edit. Each has its own sentence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { world } from './world.fixture.mjs';

const put = (file, data) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, data); };

test('an empty settings file is connected, and is empty again after disconnect', t => {
  for (const empty of ['', '\n']) {
    const w = world(t, { vibe: 'vibe 3.2.9' });
    for (const id of ['claude', 'codex', 'vibe']) put(w.file(id), empty);
    const { status, stdout } = w.run('connect', '--yes');
    assert.equal(status, 0, stdout);
    w.fire('claude', 'UserPromptSubmit');
    assert.match(w.run('waiting').stdout, /Last heard: Claude Code just now/);
    assert.equal(w.run('connect', '--yes', '--show-questions').status, 0);
    assert.equal(w.run('disconnect').status, 0);
    for (const id of ['claude', 'codex', 'vibe']) assert.equal(readFileSync(w.file(id), 'utf8'), empty);
  }
});
