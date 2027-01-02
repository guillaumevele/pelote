// "pelote demo --ask": a real choice on the real page, and nothing left of it whatever its end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { imageKind } from './ask.mjs';
import { world } from './world.fixture.mjs';

const cli = join(import.meta.dirname, 'pelote.mjs'), rest = ms => new Promise(done => setTimeout(done, ms));
// Every file and folder of this made-up home, and what is in it.
const all = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).map(one => { const path = join(one.parentPath, one.name); return path + (one.isFile() ? ' ' + createHash('sha256').update(readFileSync(path)).digest('hex') : ''); }).sort();

async function start(t, w, args = ['demo', '--ask', '--no-browser'], env = {}) {
  const child = spawn(process.execPath, args[0] === '-e' ? args : [cli, ...args], { env: { ...w.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill('SIGKILL'));
  const app = { child, out: '', err: '' };
  child.stdout.on('data', data => { app.out += data; });
  child.stderr.on('data', data => { app.err += data; });
  app.ended = new Promise(done => child.once('close', done));
  for (let i = 0; i < 200 && !/Ctrl C to stop/.test(app.out) && child.exitCode === null; i++) await rest(50);
  app.url = app.out.match(/http:\/\/\S+/)?.[0];
  return app;
}
const state = url => fetch(url + 'state.json').then(answer => answer.json());
const click = async (url, option, comment = '', from) => {
  const one = (from ?? await state(url)).asks.find(({ question }) => question.includes('Le large'));
  return (await fetch(url + 'answer', { method: 'POST', headers: { origin: new URL(url).origin, 'content-type': 'application/json' }, body: JSON.stringify({ ask: one.id, token: one.token, option, comment }) })).status;
};

test('the three pictures are images that "ask" takes, and light', () => {
  for (const name of ['dawn', 'night', 'wave']) {
    const data = readFileSync(join(import.meta.dirname, 'demo', name + '.webp'));
    assert.deepEqual(imageKind(data), { type: 'image/webp', width: 1440, height: 1920 });
    assert.ok(data.length < 20_000, name);
  }
});

test('a click gives the letter, the picture, the comment and the line of an agent, and leaves nothing', async t => {
  const w = world(t), before = all(w.root), app = await start(t, w), now = await state(app.url);
  // The page opens on the question itself.
  assert.equal(now.only, now.asks[0].id);
  assert.equal(now.asks[0].project, 'short-film');
  assert.equal(now.asks[0].options.length, 3);
  for (const number of [1, 2, 3]) assert.equal((await fetch(`${app.url}image-${now.only}-${number}`)).headers.get('content-type'), 'image/webp');
  assert.equal(await click(app.url, 'B', 'The lighthouse.\x1b[2J', now), 200);
  assert.equal(await app.ended, 0);
  assert.match(app.out, /\nYou chose B, night\.webp\.\nYour comment: The lighthouse\.[^\x1b]*\nAn agent would get this line, once:\n {2}(\{.*\})\n\nTo let your own agents ask you like this:\n {2}npm install -g pelote-cli && pelote setup\n$/);
  const line = JSON.parse(app.out.match(/\{.*\}/)[0]);
  assert.deepEqual([line.status, line.option, line.image], ['answered', 'B', 'night.webp']);
  assert.equal(line.sha256, createHash('sha256').update(readFileSync(join(import.meta.dirname, 'demo/night.webp'))).digest('hex'));
  assert.equal(app.err, '');
  assert.deepEqual(all(w.root), before);
});

test('"None of these" is an answer, and has its own words', async t => {
  const w = world(t), before = all(w.root), app = await start(t, w);
  assert.equal(await click(app.url, 'none'), 200);
  assert.equal(await app.ended, 0);
  assert.match(app.out, /You chose none of these\./);
  assert.deepEqual(all(w.root), before);
});

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) test(`stopped by ${signal}: no answer is made up, and the question is taken back`, async t => {
  const w = world(t), before = all(w.root), app = await start(t, w);
  app.child.kill(signal);
  assert.equal(await app.ended, 130);
  assert.match(app.out, /\nStopped before a choice\. The question was taken back\.\n$/);
  assert.doesNotMatch(app.out, /You chose/);
  assert.deepEqual(all(w.root), before);
});

test('when the time is over, it says that this is not a yes, and takes the question back', async t => {
  const w = world(t), before = all(w.root);
  const code = `import(${JSON.stringify(new URL('demo-ask.mjs', import.meta.url).href)}).then(async ({ demoAsk }) => process.exit(await demoAsk({ home: process.env.PELOTE_HOME, command: 'x', line: JSON.stringify, browser: false, seconds: 1 })))`;
  const app = await start(t, w, ['-e', code]);
  assert.equal(await app.ended, 3);
  assert.match(app.out, /there is no answer: that is never taken for a yes\. The question was taken back\.\n$/);
  assert.deepEqual(all(w.root), before);
});

test('a page that is already open is used, and another question stays where it is', async t => {
  const w = world(t), other = w.run('ask', 'Another one?', '--text', 'Blue', '--text', 'Green').stdout.trim();
  const page = await start(t, w, ['open', '--no-browser', '--no-notify', '--port', '0']);
  const asking = setInterval(() => { state(page.url).catch(() => {}); }, 500);
  t.after(() => clearInterval(asking));
  await rest(2500);
  const app = await start(t, w);
  assert.match(app.out, /on the page of Pelote that is already open in your browser/);
  assert.equal(app.url, undefined);
  const now = await state(page.url);
  assert.deepEqual([now.only, now.asks.length], [undefined, 2]);
  assert.equal(await click(page.url, 'C'), 200);
  assert.equal(await app.ended, 0);
  assert.match(app.out, /You chose C, wave\.webp\./);
  assert.deepEqual((await state(page.url)).asks.map(one => one.question), ['Another one?']);
  assert.equal(JSON.parse(w.run('ask', '--wait', other, '--timeout', '1').stdout).status, 'waiting');
  assert.equal(readdirSync(join(w.state, 'asks')).length, 1);
});

test('a page that was closed a moment ago is not waited for: this command opens its own', async t => {
  const w = world(t);
  w.run('ask', 'Another one?', '--text', 'Blue', '--text', 'Green');
  const page = await start(t, w, ['open', '--no-browser', '--no-notify', '--port', '0']);
  await state(page.url);
  await rest(1500);
  const app = await start(t, w);
  assert.ok(app.url && app.url !== page.url);
  assert.equal(await click(app.url, 'A'), 200);
  assert.equal(await app.ended, 0);
});

test('the browser gets an address that works once, and never the key', { skip: process.platform === 'darwin' && 'macOS opens the real browser' }, async t => {
  const w = world(t), bin = join(w.root, 'browser'), seen = join(w.root, 'seen');
  mkdirSync(bin);
  writeFileSync(join(bin, 'xdg-open'), `#!/bin/sh\nprintf %s "$1" > "$SEEN"\n`, { mode: 0o755 });
  const app = await start(t, w, ['demo', '--ask'], { PATH: bin + ':' + w.env.PATH, DISPLAY: ':0', SEEN: seen });
  for (let i = 0; i < 100 && !(existsSync(seen) && readFileSync(seen, 'utf8')); i++) await rest(50);
  const given = readFileSync(seen, 'utf8');
  assert.notEqual(given, app.url);
  assert.equal((await fetch(given)).url, app.url);
});

test('a folder that cannot be used is said, and no other option is taken', t => {
  const w = world(t);
  writeFileSync(w.state, 'a file');
  const { status, stderr } = w.run('demo', '--ask', '--no-browser');
  assert.equal(status, 1);
  assert.match(stderr, /not a folder/);
  assert.equal(readFileSync(w.state, 'utf8'), 'a file');
  for (const args of [['--no-browser'], ['--ask', '--yes'], ['--ask', '--port', '1']]) assert.equal(w.run('demo', ...args).status, 2, args.join(' '));
});
