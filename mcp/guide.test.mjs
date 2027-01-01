// The guides: every link leads somewhere, and every command exists.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '..'), read = file => readFileSync(join(root, file), 'utf8');
const guides = ['README.md', 'PHONE.md', 'AGENTS.md', 'LICENSE.md', 'CREDITS.md', 'CHANGELOG.md', 'SECURITY.md', 'mcp/README.md', 'mcp/LIMITS.md', 'mcp/extras/README.md'];
const outside = text => text.replace(/^```[^]*?^```$/gm, '');
// The way GitHub names a title.
const slug = title => title.replace(/`/g, '').toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').trim().replaceAll(' ', '-');
const places = file => [...outside(read(file)).matchAll(/^#+ (.+)$|<a name="([^"]+)">/gm)].map(([, title, name]) => name ?? slug(title));

test('every link of the guides leads to a file and a title that exist', () => {
  for (const file of guides) for (const [, link] of outside(read(file)).matchAll(/(?:\]\(|(?:href|src|srcset)=")([^)"\s]+)[)"]/g)) {
    if (/^https?:/.test(link)) continue;
    const [path, place] = link.split('#'), to = path ? relative(root, resolve(root, dirname(file), path)) : file;
    assert.ok(existsSync(join(root, to)), `${file}: ${link}`);
    if (place) assert.ok(places(to).includes(place), `${file}: ${link}`);
  }
  // Copies of Pelote that are already installed print these addresses.
  const printed = [...read('mcp/pelote.mjs').matchAll(/\$\{guide\}#([a-z-]+)/g)].map(([, place]) => place);
  assert.ok(printed.length > 3);
  for (const place of printed) assert.ok(places('mcp/README.md').includes(place), place);
});

test('every command of the guides is one that Pelote knows', () => {
  const help = spawnSync(process.execPath, [join(import.meta.dirname, 'pelote.mjs'), '--help'], { encoding: 'utf8' }).stdout;
  let seen = 0;
  for (const file of guides) for (const [, command, rest] of read(file).matchAll(/(?<=[\n`'($] ?|pelote\.mjs |github:guillaumevele\/)pelote(?:\.mjs)? ([a-z]+)([^\n`|)]*)/g)) {
    assert.match(help, new RegExp(`^ {2}${command}\\b`, 'm'), `${file}: ${command}`);
    for (const [option] of rest.matchAll(/--[a-z-]+/g)) { seen++; assert.ok(help.includes(option), `${file}: ${command} ${option}`); }
  }
  assert.ok(seen > 15, String(seen));
});
