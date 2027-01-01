// One place holds the versions. What the guides say and what the newcomer workflow installs must be the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clientNames } from './live.mjs';
import { older, versions } from './versions.mjs';
import { world } from './world.fixture.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const label = { ...clientNames, codex: 'Codex' };

test('the guides and the newcomer workflow give the same versions', () => {
  assert.deepEqual(Object.keys(versions), Object.keys(clientNames));
  const front = read('README.md'), guide = read('mcp/README.md'), workflow = read('.github/workflows/newcomer.yml');
  const packages = { claude: '@anthropic-ai/claude-code@', codex: '@openai/codex@', vibe: 'mistral-vibe==', opencode: 'opencode-ai@' };
  for (const [id, { least, tried }] of Object.entries(versions)) {
    assert.ok(!older(tried, least), id);
    assert.ok(front.includes(`| ${label[id]} ${least} or later |`), `README.md, ${id}`);
    assert.ok(guide.includes(`| ${label[id]} | ${least} | ${tried} |`), `mcp/README.md, ${id}`);
    assert.ok(guide.match(/^- Real sessions have been tried .*$/m)[0].includes(`${label[id]} ${tried}`), `the sessions tried, ${id}`);
    assert.ok(workflow.match(/run: .*install.*/g).join(' ').split(/\s+/).includes(packages[id] + tried), `newcomer.yml, ${id}`);
  }
});

test('connect says when a tool is newer than the last version tried, and connects it', t => {
  const [major, minor] = versions.claude.tried.split('.');
  const next = `${major}.${+minor + 1}.0`, line = new RegExp(`^Claude Code ${next} is newer than ${versions.claude.tried}, the last version tried with Pelote\\.`, 'm');
  const w = world(t, { claude: `${next} (Claude Code)`, codex: `codex-cli ${versions.codex.tried}` });
  const first = w.run('connect', '--yes');
  assert.equal(first.status, 0);
  assert.match(first.stdout, line);
  assert.match(first.stdout, /Claude Code: connected\./);
  assert.doesNotMatch(first.stdout, /Codex \S+ is newer/);
  // After an update of the tool, the same command says it again.
  assert.match(w.run('connect', '--yes').stdout, line);
});

test('the diagnostic puts each tool next to the last version tried', t => {
  const w = world(t, { claude: '99.0.0 (Claude Code)', codex: 'codex-cli 0.1.0', vibe: `vibe ${versions.vibe.tried}` });
  const { stdout } = spawnSync(process.execPath, [join(import.meta.dirname, 'diagnostic.mjs')], { env: w.env, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(stdout).versions, [
    { id: 'claude', version: '99.0.0', tried: versions.claude.tried, state: 'newer' }, { id: 'codex', version: '0.1.0', tried: versions.codex.tried, state: 'too-old' },
    { id: 'vibe', version: versions.vibe.tried, tried: versions.vibe.tried, state: 'known' }, { id: 'opencode', version: null, tried: versions.opencode.tried, state: 'missing' }]);
});
