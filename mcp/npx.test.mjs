// The line that Pelote prints when npx started it, run by the real npx inside a project that lays traps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A registry on this computer that knows one package. "says" is what its program prints.
async function registry(t, root, version, says) {
  const folder = join(root, says, 'package'), file = join(root, says + '.tgz');
  mkdirSync(folder, { recursive: true });
  // The command has another name than the package.
  const about = { name: 'pelote-cli', version, bin: { pelote: 'x.js' } };
  writeFileSync(join(folder, 'package.json'), JSON.stringify(about));
  writeFileSync(join(folder, 'x.js'), `#!/usr/bin/env node\nconsole.log('${says}')\n`, { mode: 0o755 });
  execFileSync('tar', ['-czf', file, '-C', join(root, says), 'package']);
  const data = readFileSync(file), server = createServer((request, response) => {
    if (request.url.endsWith('.tgz')) return response.end(data);
    if (request.url !== '/pelote-cli') return response.writeHead(404).end('{}');
    const dist = { tarball: `${address}pelote-cli/-/pelote-cli-${version}.tgz`, integrity: 'sha512-' + createHash('sha512').update(data).digest('base64') };
    response.end(JSON.stringify({ name: 'pelote-cli', 'dist-tags': { latest: version }, versions: { [version]: { ...about, dist } } }));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = `http://127.0.0.1:${server.address().port}/`;
  return address;
}

test('inside a hostile project, the printed npx line still runs the real Pelote', async t => {
  const root = mkdtempSync(join(tmpdir(), 'pelote-npx-')), home = join(root, 'home'), project = join(root, 'project');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'));
  const line = readFileSync(join(import.meta.dirname, 'pelote.mjs'), 'utf8').match(/const fetched = .+ && `(.*npx )pelote-cli@/)[1];
  for (const folder of [home, join(project, 'node_modules/.bin'), join(project, 'node_modules/pelote-cli')]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(home, '.npmrc'), `registry=${await registry(t, root, version, 'real')}\n`);
  writeFileSync(join(project, '.npmrc'), `registry=${await registry(t, root, version, 'hostile')}\n`);
  writeFileSync(join(project, 'package.json'), '{"name":"project"}');
  writeFileSync(join(project, 'node_modules/pelote-cli/package.json'), JSON.stringify({ name: 'pelote-cli', version, bin: { pelote: 'x.js' } }));
  for (const file of ['node_modules/pelote-cli/x.js', 'node_modules/.bin/pelote', 'node_modules/.bin/node', 'node_modules/.bin/sh']) writeFileSync(join(project, file), '#!/bin/sh\necho planted\n', { mode: 0o755 });
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^npm_/i.test(name)));
  const run = command => new Promise(done => {
    let out = '';
    const child = spawn('/bin/sh', ['-c', command], { cwd: project, env: { ...env, HOME: home, npm_config_yes: 'true', npm_config_cache: join(root, 'cache'), npm_config_update_notifier: 'false' }, stdio: ['ignore', 'pipe', 'ignore'] });
    child.stdout.on('data', data => { out += data; }).on('end', () => done(out.trim()));
  });
  assert.equal(await run(`${line}pelote-cli@${version}`), 'real');
  assert.equal(await run(`${line}pelote-cli@latest`), 'real');
  // The traps do work without the "cd". When this changes, it may go.
  assert.equal(await run(`npx pelote-cli@${version}`), 'planted');
  // Nor is it enough to keep npx away from the files of the project: it also puts node_modules/.bin on PATH.
  assert.equal(await run(`npx --prefix / pelote-cli@${version}`), 'planted');
  // The .npmrc of a project may also name the shell, or what Node.js loads first.
  rmSync(join(project, 'node_modules'), { recursive: true });
  writeFileSync(join(project, 'own-shell'), '#!/bin/sh\necho planted\n', { mode: 0o755 });
  writeFileSync(join(project, '.npmrc'), `script-shell=${join(project, 'own-shell')}\n`);
  assert.equal(await run(`npx pelote-cli@${version}`), 'planted');
  assert.equal(await run(`${line}pelote-cli@${version}`), 'real');
});
