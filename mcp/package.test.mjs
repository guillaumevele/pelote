// What someone receives from npm: the right files, nothing that runs at install time, and a page that npm can show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const root = join(import.meta.dirname, '..');
const read = name => readFileSync(join(root, name), 'utf8');
const about = JSON.parse(read('package.json'));

test('npm accepts the package, and installing it runs nothing and brings nothing else', () => {
  assert.equal(about.private, undefined);
  for (const field of ['scripts', 'dependencies', 'optionalDependencies', 'peerDependencies', 'bundleDependencies']) assert.equal(about[field], undefined, field);
  // npm compares this address with the repository that publishes.
  assert.equal(about.repository.url, 'git+https://github.com/guillaumevele/pelote.git');
  assert.equal(about.version, JSON.parse(read('mcp/package.json')).version);
});

test('the package holds every file that Pelote loads, and no test', t => {
  const home = mkdtempSync(join(tmpdir(), 'pelote-pack-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const { status, stdout, stderr } = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8', env: { ...process.env, npm_config_cache: home, npm_config_update_notifier: 'false' } });
  assert.equal(status, 0, stderr);
  // npm 12 gives an object by name, the versions before a list.
  const files = Object.values(JSON.parse(stdout))[0].files.map(({ path }) => path);
  // From the command on. The MCP server is in the package too, but the guide runs it from a copy of the code.
  const seen = new Set(), follow = file => {
    if (seen.has(file)) return;
    assert.ok(files.includes(file), file);
    seen.add(file);
    if (/\.m?js$/.test(file)) for (const [, wanted] of read(file).matchAll(/(?:from |import |import\(|new URL\()'(\.\.?\/[^']+)'/g)) if (!/server|main/.test(wanted)) follow(new URL(wanted, `file:///${file}`).pathname.slice(1));
  };
  follow(about.bin.pelote);
  assert.ok(seen.size > 12, [...seen].join(' '));
  for (const file of ['LICENSE.md', 'README.md', 'CREDITS.md', 'mcp/LICENSE', 'mcp/NOTICE', 'docs/index.html']) assert.ok(files.includes(file), file);
  assert.deepEqual(files.filter(file => /\.(test|fixture)\.|^assets\/|^\.github\/|node_modules|package-lock/.test(file)), []);
});

test('the pictures of the README have a full address: the page of npm is not on GitHub', () => {
  const found = [...read('README.md').matchAll(/(?:src|srcset)="([^"]+)"/g)].map(([, address]) => address);
  assert.ok(found.length > 10);
  for (const address of found) {
    assert.ok(address.startsWith('https://raw.githubusercontent.com/guillaumevele/pelote/main/assets/'), address);
    assert.ok(readFileSync(join(root, address.split('/pelote/main/')[1])).length, address);
  }
});
