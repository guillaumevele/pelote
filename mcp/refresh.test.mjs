// "pelote refresh": the only command that lets gh ask GitHub, and only when a person runs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { imports } from './lists.mjs';
import { world } from './world.fixture.mjs';

const issue = (number, title) => ({ number, title, state: 'OPEN', stateReason: null, labels: [{ name: 'needs-decision' }] });
const load = (w, rows, name, status = 'active') => assert.equal(spawnSync(process.execPath, [join(import.meta.dirname, 'from-issues.mjs'), name.replace('/', '-'), name, status, '--add'], { env: w.env, encoding: 'utf8', input: JSON.stringify(rows) }).status, 0);

// A made-up gh: it notes its arguments, then prints the file of that repository, or fails.
function gh(w, answers) {
  const file = join(w.root, 'bin', 'gh');
  for (const [name, text] of Object.entries(answers)) writeFileSync(join(w.root, name.replace('/', '+')), text);
  writeFileSync(file, `#!/bin/sh
echo "$*" >> "$HOME/asked"
f="$HOME/$(echo "$4" | tr / +)"
[ -f "$f" ] && exec cat "$f"
echo "HTTP 404: Not Found" >&2; exit 1
`);
  chmodSync(file, 0o755);
}
// Sets the date of every import two hours back.
function older(w) {
  for (const name of readdirSync(join(w.state, 'lists'))) {
    const file = join(w.state, 'lists', name), note = JSON.parse(readFileSync(file, 'utf8'));
    if (note.snapshot) note.snapshot.at = new Date(Date.now() - 7_200_000).toISOString();
    writeFileSync(file, JSON.stringify(note));
  }
}

test('every imported repository is read again, and one that fails keeps its import and its age', t => {
  const w = world(t), plan = join(w.root, 'plan.json');
  load(w, [issue(1, 'Old cover')], 'studio/site');
  load(w, [issue(2, 'Which music')], 'studio/lost');
  load(w, [issue(3, 'Which font')], 'studio/zine');
  writeFileSync(plan, JSON.stringify({ schema: 'pelote.v1', source: 'local', at: new Date().toISOString(), projects: [] }));
  w.run('add', plan);
  older(w);
  gh(w, { 'studio/site': JSON.stringify([issue(4, 'New cover')]), 'studio/zine': '[]' });
  const { status, stdout, stderr } = w.run('refresh');
  assert.equal(status, 1);
  assert.match(stdout, /^studio\/site: 1 decision\.$/m);
  assert.match(stdout, /^studio\/zine: 0 decisions\.$/m);
  assert.match(stderr, /^studio\/lost: not refreshed, the import from 2 h ago is kept\. gh: HTTP 404: Not Found$/m);
  const shown = w.run('waiting').stdout;
  assert.match(shown, /studio\/site {2}Decide: #4 New cover {2}imported just now/);
  assert.match(shown, /studio\/lost {2}Decide: #2 Which music {2}imported 2 h ago/);
  assert.doesNotMatch(shown, /Old cover|Which font/);
  const asked = readFileSync(join(w.root, 'asked'), 'utf8').trim().split('\n');
  assert.equal(asked.length, 3);
  assert.ok(asked.every(line => /^issue list --repo studio\/\w+ --label needs-decision --state open --limit 1000 --json number,title,state,stateReason,labels$/.test(line)));
});

test('nothing else than refresh asks GitHub', t => {
  const w = world(t);
  load(w, [issue(1, 'Cover')], 'studio/site');
  gh(w, { 'studio/site': '[]' });
  w.run('waiting'); w.run('waiting', '--json'); w.run('waiting', '--short'); w.run('connect', '--yes'); w.run('disconnect');
  assert.ok(!existsSync(join(w.root, 'asked')));
});

test('without gh, with an answer it cannot use, or with nothing to refresh, it says so', t => {
  const w = world(t);
  const none = w.run('refresh');
  assert.equal(none.status, 0);
  assert.match(none.stdout, /No imported issues/);
  assert.ok(!existsSync(w.state));
  load(w, [issue(1, 'Cover')], 'studio/site');
  older(w);
  w.env.PATH = join(w.root, 'bin');  // Not the gh of this computer.
  assert.match(w.run('refresh').stderr, /studio\/site: not refreshed, the import from 2 h ago is kept\. gh is not on your PATH/);
  w.env.PATH += ':/usr/bin:/bin';
  for (const text of ['{', '[{"nope":1}]', '']) {
    gh(w, { 'studio/site': text });
    assert.match(w.run('refresh').stderr, /studio\/site: not refreshed, the import from 2 h ago is kept\. Its answer cannot be used/, text);
    assert.match(w.run('waiting').stdout, /#1 Cover {2}imported 2 h ago/);
  }
  assert.equal(w.run('refresh', 'studio/site').status, 2);
});

test('the choice made at the import stays, and a name that is not a repository is never given to gh', t => {
  const w = world(t);
  load(w, [issue(1, 'Cover')], 'studio/site', 'decision');
  load(w, [issue(2, 'Colour')], 'my-list');
  gh(w, { 'studio/site': '[]' });
  assert.match(w.run('refresh').stderr, /my-list: not refreshed.*not the name of a repository/);
  assert.equal(imports(w.state).find(list => list.name === 'studio/site').status, 'decision');
  // Without an issue to decide, no decision is made up.
  assert.doesNotMatch(w.run('waiting').stdout, /studio\/site {2}Decide/);
  assert.equal(readFileSync(join(w.root, 'asked'), 'utf8').trim().split('\n').length, 1);
  // One that can no longer be read is repaired.
  unlinkSync(join(w.root, 'asked'));
  for (const name of readdirSync(join(w.state, 'lists'))) if (/studio/.test(readFileSync(join(w.state, 'lists', name), 'utf8'))) writeFileSync(join(w.state, 'lists', name), '{"name":"studio/site","snapshot":{}}');
  assert.match(w.run('refresh').stdout, /studio\/site: 0 decisions/);
});
