// The plugin that Claude Code, Codex and Antigravity can install: the same words as "pelote setup", no program, no permission, and a repository that their directories accept.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { skill, skillName } from './setup.mjs';

const root = join(import.meta.dirname, '..'), plugin = join(root, 'plugins/pelote');
const read = name => readFileSync(join(plugin, name), 'utf8'), json = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const claude = json('plugins/pelote/.claude-plugin/plugin.json'), portable = json('plugins/pelote/plugin.json'), google = json('plugins/pelote/.antigravity-plugin/plugin.json');

test('the skill is the one of "pelote setup", without a permission', () => {
  const text = read(`skills/${skillName}/SKILL.md`);
  assert.equal(text, skill('pelote ask'));
  assert.doesNotMatch(text, /allowed-tools|npm |npx /);
});

test('it holds no program, no hook and no server', () => {
  const files = readdirSync(plugin, { recursive: true, withFileTypes: true }).filter(one => !one.isDirectory()).map(one => relative(plugin, join(one.parentPath, one.name))).sort();
  assert.deepEqual(files, ['.antigravity-plugin/plugin.json', '.claude-plugin/plugin.json', 'LICENSE', 'README.md', 'assets/icon.png', 'plugin.json', `skills/${skillName}/SKILL.md`]);
  for (const manifest of [claude, google, portable, portable.extensions['com.openai']]) for (const key of ['hooks', 'mcpServers', 'apps', 'commands']) assert.ok(!(key in manifest), key);
});

test('its manifests say the same thing, within the limits of the directories', () => {
  for (const key of ['name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords']) assert.deepEqual(claude[key], portable[key], key);
  for (const key of ['name', 'version', 'author', 'homepage', 'repository', 'license', 'keywords']) assert.deepEqual(google[key], portable[key], key);
  assert.ok(google.description.length >= 120 && google.description.length <= 160 && google.suggestedPrompts.length <= 3);
  const { interface: shown, requires_local_executor: local } = portable.extensions['com.openai'];
  assert.equal(local, true);
  assert.ok(shown.displayName.length <= 30 && shown.shortDescription.length <= 30 && shown.longDescription.length <= 4000);
  assert.ok(shown.defaultPrompt.length <= 3 && shown.defaultPrompt.every(words => words.length <= 128));
  // OpenAI refuses a price in the listing, even none.
  assert.doesNotMatch(`${shown.shortDescription} ${shown.longDescription} ${portable.description}`, /\bfree\b|official/i);
  for (const image of [claude.icon, google.logo, shown.logo, shown.composerIcon]) {
    const png = readFileSync(join(plugin, image));
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
  }
  assert.ok(read('README.md').replace(/```[\s\S]*?```/g, '').split(/\s+/).length > 40);
  assert.equal(read('LICENSE'), readFileSync(join(root, 'LICENSE'), 'utf8'));
});

test('its links lead to files of this repository', () => {
  const words = [read('README.md'), JSON.stringify(claude), JSON.stringify(google), JSON.stringify(portable), skill('pelote ask')].join('\n');
  const found = [...words.matchAll(/github\.com\/guillaumevele\/pelote\/blob\/main\/([\w./-]+)/g)].map(match => match[1]);
  assert.ok(found.includes('PRIVACY.md'));
  for (const file of found) assert.ok(existsSync(join(root, file)), file);
});

test('both lists of plugins lead to it', () => {
  assert.equal(json('.claude-plugin/marketplace.json').plugins[0].source, './plugins/pelote');
  assert.equal(json('.agents/plugins/marketplace.json').plugins[0].source.path, './plugins/pelote');
});

// The directory of Claude stops reading a repository above 50 MiB, as GitHub archives it: a film too many would block each update of the plugin.
test('the repository stays small enough for the directory of Claude', t => {
  let list;
  try { list = execFileSync('git', ['ls-tree', '-r', '-l', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return t.skip('not a copy made by git'); }
  const sizes = list.trim().split('\n').map(line => +line.split(/\s+/)[3]);
  assert.ok(sizes.reduce((sum, size) => sum + size, 0) < 48 * 1024 * 1024);
  assert.ok(statSync(join(plugin, 'assets/icon.png')).size < 256 * 1024);
});
