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
    assert.ok(read('mcp/LIMITS.md').match(/^- Real sessions have been tried .*$/m)[0].includes(`${label[id]} ${tried}`), `the sessions tried, ${id}`);
    assert.ok(workflow.match(/run: .*install.*/g).join(' ').split(/\s+/).includes(packages[id] + tried), `newcomer.yml, ${id}`);
  }
});

test('the limits name no version newer than the last one tried', () => {
  const limits = read('mcp/LIMITS.md');
  let seen = 0;
  for (const [id, { tried }] of Object.entries(versions)) for (const [, found] of limits.matchAll(new RegExp(`\\b${label[id]} (\\d+\\.\\d+\\.\\d+)`, 'g'))) { seen++; assert.ok(!older(tried, found), `${label[id]} ${found}`); }
  assert.ok(seen >= 8);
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

const tools = (env, ...args) => spawnSync(process.execPath, [join(import.meta.dirname, '..', '.github', 'e2e', 'tools.mjs'), ...args], { env, encoding: 'utf8' });

test('the weekly workflow tries one latest version at a time, and only reads', () => {
  const workflow = read('.github/workflows/latest.yml').replace(/^\s*#.*$/gm, '');
  assert.deepEqual([...workflow.matchAll(/tool: (\w+), name: ([^}]+?) }/g)].map(([, id, name]) => [id, name]), Object.entries(clientNames));
  assert.deepEqual(workflow.match(/^on:\n(?: .*\n)+/m)[0].match(/^  \w+/gm).map(name => name.trim()), ['schedule', 'workflow_dispatch']);
  assert.deepEqual(workflow.match(/cron: '(.+)'/)[1].split(' ').slice(2), ['*', '*', '1']);
  assert.deepEqual(workflow.match(/permissions:\n(?:\s+\S+: \w+\n)+/g), ['permissions:\n  contents: read\n']);
  assert.doesNotMatch(workflow, /secrets|github\.token|GITHUB_TOKEN/);
  // A hang must leave time for the last step, which names the tool.
  const [job, path] = [...workflow.matchAll(/timeout-minutes: (\d+)/g)].map(([, minutes]) => +minutes);
  assert.ok(path < job);
  for (const newest of Object.keys(versions)) {
    const installed = `${tools({}, 'npm', newest).stdout} ${tools({}, 'vibe', newest).stdout}`.trim().split(/\s+/);
    const latest = { claude: '@anthropic-ai/claude-code@latest', codex: '@openai/codex@latest', vibe: 'mistral-vibe', opencode: 'opencode-ai@latest' };
    const tried = { claude: '@anthropic-ai/claude-code@' + versions.claude.tried, codex: '@openai/codex@' + versions.codex.tried, vibe: 'mistral-vibe==' + versions.vibe.tried, opencode: 'opencode-ai@' + versions.opencode.tried };
    assert.deepEqual(installed.sort(), Object.keys(versions).map(id => (id === newest ? latest : tried)[id]).sort());
  }
});

test('a failed weekly run names the tool that changed, with both versions', t => {
  const w = world(t, { codex: 'codex-cli 9.1.0', vibe: `vibe ${versions.vibe.tried}`, opencode: versions.opencode.tried });
  const summary = join(w.root, 'summary.md'), env = { ...w.env, GITHUB_STEP_SUMMARY: summary };
  assert.match(tools(env, 'report', 'codex', 'failure').stdout, new RegExp(`^::error title=Codex::Codex 9\\.1\\.0: .* It passed with ${versions.codex.tried}\\.`, 'm'));
  assert.match(readFileSync(summary, 'utf8'), /\| Codex \| 9\.1\.0 \|/);
  // Stopped after its 20 minutes.
  assert.match(tools(env, 'report', 'codex', 'cancelled').stdout, /^::error title=Codex::/m);
  assert.match(tools(env, 'report', 'codex', 'success').stdout, /^::notice title=Codex::Codex 9\.1\.0: passes\./m);
  assert.match(tools(env, 'report', 'vibe', 'failure').stdout, /^::error title=Mistral Vibe::.*look at the machine or the network first/m);
  const none = world(t, { codex: null });
  assert.match(tools(none.env, 'report', 'codex', 'failure').stdout, /^::error title=Codex::Codex, not installed/m);
});
