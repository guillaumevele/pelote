// "pelote ask": a question with 2 to 4 choices, one answer by a click on the page, given once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, { appendFileSync, chmodSync, closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, statSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { connect as wire } from 'node:net';
import { join } from 'node:path';
import { clearAsks, openAsk, readAsks, saveAnswer, sweepAsks, waitAnswer } from './ask.mjs';
import { jpeg, png, webp } from './ask.fixture.mjs';
import { decodeSnapshot } from './contract.mjs';
import { readWaits } from './live.mjs';
import { wording } from './notify.mjs';
import { world } from './world.fixture.mjs';

const cli = join(import.meta.dirname, 'pelote.mjs');
const mark = data => createHash('sha256').update(data).digest('hex');
const asks = w => join(w.state, 'asks');
const nameOf = id => mark(id).slice(0, 24);
const folder = (w, id) => join(asks(w), nameOf(id));
const put = (w, name, data = png()) => { writeFileSync(join(w.project, name), data); return join(w.project, name); };
const run = (w, args, more = {}) => spawnSync(process.execPath, [cli, 'ask', ...args], { env: w.env, cwd: w.project, encoding: 'utf8', ...more });
function ask(w, ...args) {
  const { status, stdout, stderr } = run(w, args);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /^[0-9a-f]{24}\n$/);
  return stdout.trim();
}
const two = w => ask(w, 'Which cover?', '--image', put(w, 'calm.png'), '--image', put(w, 'bold.png', png(4, 3, [200, 60, 20])));
const wait = (w, id, seconds = 1) => { const { status, stdout, stderr } = run(w, ['--wait', id, '--timeout', String(seconds)]); return { status, stderr, out: stdout && JSON.parse(stdout) }; };
const waitLater = (w, id, seconds) => new Promise(done => {
  const child = spawn(process.execPath, [cli, 'ask', '--wait', id, '--timeout', String(seconds)], { env: w.env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', data => { out += data; });
  child.once('exit', status => done({ status, out: out && JSON.parse(out) }));
});

// The real page server, as the person starts it.
async function open(t, w) {
  const child = spawn(process.execPath, [cli, 'open', '--no-browser', '--no-notify', '--port', '0'], { env: w.env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill('SIGKILL'));
  let out = '';
  const url = new URL(await new Promise((done, failed) => {
    child.stdout.on('data', data => { out += data; const [found] = out.match(/http:\/\/\S+/) ?? []; if (found) done(found); });
    child.once('exit', () => failed(new Error(out)));
  }));
  const own = `http://127.0.0.1:${url.port}`;
  const send = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((done, failed) => {
    const query = request({ host: '127.0.0.1', port: url.port, path, method, headers }, response => {
      const parts = [];
      response.on('data', data => parts.push(data)).on('end', () => done({ code: response.statusCode, headers: response.headers, body: Buffer.concat(parts) })).on('error', failed);
    });
    query.on('error', failed).end(body);
  });
  const page = (name, options) => send(url.pathname + name, options);
  return {
    url, own, send, page, stop: () => child.kill('SIGKILL'),
    state: async () => JSON.parse((await page('state.json')).body),
    answer: (body, headers = {}, name = 'answer') => page(name, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { origin: own, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...headers } })
  };
}
const shown = async (app, i = 0) => (await app.state()).asks[i];
const click = async (app, one, option = 'B', comment = '') => (await app.answer({ ask: one.id, token: one.token, option, comment })).code;

test('an answer goes from the page to the agent, once', async t => {
  const w = world(t), id = two(w), app = await open(t, w), one = await shown(app);
  assert.deepEqual([one.question, one.project, one.options], ['Which cover?', 'Atlas', [{ image: 'calm.png' }, { image: 'bold.png' }]]);
  const before = wait(w, id);
  assert.deepEqual([before.status, before.out], [3, { status: 'waiting' }]);
  assert.match(before.stderr, /No answer yet\. This is not a yes\./);
  assert.match(before.stderr, new RegExp(`ask --wait ${id}`));
  assert.equal(await click(app, one, 'B', 'Warmer, please'), 200);
  assert.deepEqual((await app.state()).asks, []);
  const { status, out, stderr } = wait(w, id), { at, ...rest } = out;
  assert.deepEqual([status, rest, stderr], [0, { status: 'answered', question: 'Which cover?', option: 'B', image: 'bold.png', sha256: mark(png(4, 3, [200, 60, 20])), comment: 'Warmer, please' }, '']);
  assert.ok(Math.abs(Date.now() - Date.parse(at)) < 60_000);
  const again = wait(w, id);
  assert.deepEqual([again.status, again.out], [4, { status: 'already_read' }]);
  assert.match(again.stderr, /already read/);
  // Nothing of it stays: only an empty folder that says "read".
  assert.deepEqual(readdirSync(asks(w), { recursive: true }), [nameOf(id) + '.read']);
});

test('texts keep their lines, and come back whole', async t => {
  const w = world(t), long = 'One line.\nAnother, with "quotes" <b>and</b> signs.', id = ask(w, 'Which words?', '--text', long, '--text', 'Short', '--image', put(w, 'x.png')), app = await open(t, w), one = await shown(app);
  assert.deepEqual(one.options, [{ text: long }, { text: 'Short' }, { image: 'x.png' }]);
  assert.equal(await click(app, one, 'A'), 200);
  const { out } = wait(w, id);
  assert.deepEqual([out.option, out.text, out.comment, 'image' in out], ['A', long, '', false]);
});

test('from 2 to 4 choices, a real question, and nothing else on the line', t => {
  const w = world(t), a = put(w, 'a.png'), image = ['--image', a], many = n => Array.from({ length: n }, () => image).flat();
  for (const args of [[], ['Which?'], ['Which?', ...many(1)], ['Which?', ...many(5)], [...many(2)], ['   ', ...many(2)], ['Which?', ...many(2), '--text'], ['Which?', ...many(2), '--html', 'x'], ['Which?', ...image, '--text', ' \n '],
    ['Which?', ...many(2), '--context'], ['Which?', ...many(2), '--context', ' \n '], ['Which?', ...many(2), '--context', 'a', '--context', 'b'], ['Which?', ...many(1), '--context', 'a'], ['--context', 'a', ...many(2)],
    ['--wait'], ['--wait', 'x'], ['--wait', 'a'.repeat(24), '--timeout'], ['--wait', 'a'.repeat(24), '--timeout', '0'], ['--wait', 'a'.repeat(24), '--timeout', '99999'], ['--wait', 'a'.repeat(24), '--answer', 'A'], ['--answer', 'a'.repeat(24), 'A']]) {
    const { status, stdout, stderr } = run(w, args);
    assert.deepEqual([status, stdout], [2, ''], args.join(' '));
    assert.doesNotMatch(stderr, /^Usage/, args.join(' '));
  }
  for (const [args, why] of [[[], /^After ask, give the question first, in quotes\./], [['Which?'], /^Give 2 to 4 choices: this line has 0\./], [['Which?', ...many(1)], /^Give 2 to 4 choices: this line has 1\./], [['Which?', ...many(5)], /^Give 2 to 4 choices: this line has 5\./],
    [['Which?', '--images', a, ...many(2)], /^Unknown option for ask: --images\n/], [['Which', 'cover?', ...many(2)], /^Not expected here: cover\?\. Put the question, and each text, in quotes\.\n/], [['Which?', ...many(2), '--text'], /^After --text, give words\./], [['Which?', ...many(1), '--image'], /^After --image, give a file\./],
    [['Which?', ...many(2), '--context', 'a', '--context', 'b'], /^Give --context only once\./], [['--wait', 'abcdef'], /^After --wait, give the identifier that "ask" printed: 24 characters\./], [['--wait', 'a'.repeat(24), '--timeout', '0'], /^After --timeout, give a number of seconds, from 1 to 3600\./],
    [['--wait', 'a'.repeat(24), '--answer', 'A'], /^Unknown option for ask --wait: --answer\n/], [['Which?', ...many(2), '--\x1b[2J', 'x'], /^Unknown option for ask: -- \[2J\n/]]) {
    const { stderr } = run(w, args);
    assert.match(stderr, why);
    assert.match(stderr, /\nFor every command: .* --help\n$/);
    assert.equal(stderr.trim().split('\n').length, 2);
  }
  assert.equal(run(w, ['--help']).status, 0);
  assert.equal(existsSync(w.state), false);
  for (const [args, why] of [[['x'.repeat(301), ...many(2)], /longer than 300/], [['Which?', ...many(2), '--context', 'x'.repeat(401)], /context is longer than 400/], [['Which?', ...image, '--text', 'x'.repeat(2001)], /longer than 2,000/], [['Which?', ...image, '--text', 'x\n'.repeat(41) + 'x'], /40 lines/]]) {
    const { status, stdout, stderr } = run(w, args);
    assert.deepEqual([status, stdout], [1, '']);
    assert.match(stderr, why);
  }
});

test('only a PNG, a JPEG or a WebP, known by its content, and never through a link', t => {
  const w = world(t), good = put(w, 'good.png'), refused = (name, why) => {
    const { status, stdout, stderr } = run(w, ['Which?', '--image', good, '--image', name], { timeout: 20_000 });
    assert.deepEqual([status, stdout], [1, ''], name);
    assert.match(stderr, why, name);
    assert.deepEqual(existsSync(asks(w)) ? readdirSync(asks(w)) : [], [], name);
  };
  const notImage = /not a PNG, JPEG or WebP/;
  put(w, 'page.png', '<!doctype html><script>alert(1)</script>');
  put(w, 'draw.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  put(w, 'draw.png', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  put(w, 'key.png', '-----BEGIN PRIVATE KEY-----');
  put(w, 'empty.png', '');
  put(w, 'cut.png', png().subarray(0, 20));
  put(w, 'cut.jpg', jpeg().subarray(0, 9));
  for (const name of ['page.png', 'draw.svg', 'draw.png', 'key.png', 'empty.png', 'cut.png', 'cut.jpg']) refused(name, notImage);
  put(w, 'bomb.png', png(60_000, 60_000));
  put(w, 'bomb.jpg', jpeg(60_000, 60_000));
  put(w, 'bomb.webp', webp(16_000, 16_000));
  for (const name of ['bomb.png', 'bomb.jpg', 'bomb.webp']) refused(name, /50 million/);
  put(w, 'big.png', Buffer.concat([png(), Buffer.alloc(10_000_001)]));
  refused('big.png', /larger than 10 MB/);
  symlinkSync(good, join(w.project, 'link.png'));
  refused('link.png', /a link/);
  spawnSync('mkfifo', [join(w.project, 'pipe.png')]);
  refused('pipe.png', /not a file/);
  refused('src', /not a file/);
  refused('/dev/zero', /not a file/);
  refused('missing.png', /missing\.png was not found in \/.*\. Give the whole address of the file\./);
  put(w, 'photo', jpeg());
  put(w, 'light', webp());
  // The name does not matter, and a folder above may be a link.
  symlinkSync(w.project, join(w.root, 'there'));
  ask(w, 'Which?', '--image', join(w.root, 'there', 'photo'), '--image', 'light');
});

test('the context goes to the page beside the question, on one line, and is part of what was shown', async t => {
  const w = world(t), id = ask(w, 'Which one?', '--context', 'I was drawing the map.\n\u202eThe colour\tis yours.', '--text', 'Blue', '--text', 'Green'), app = await open(t, w), one = await shown(app);
  assert.deepEqual([one.question, one.context], ['Which one?', 'I was drawing the map. The colour is yours.']);
  const file = join(folder(w, id), 'ask.json'), note = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...note, context: 'Something else.' }));
  assert.equal(await click(app, one), 409);  // Not what the person read.
  const now = await shown(app);
  assert.equal(now.context, 'Something else.');
  assert.equal(await click(app, now), 200);
  assert.equal(wait(w, id).out.question, 'Which one?');
  // Without a context, nothing is made up.
  ask(w, 'And now?', '--text', 'Blue', '--text', 'Green');
  assert.equal('context' in await shown(app), false);
});

test('the image that is shown is the one of the moment of the question', async t => {
  const w = world(t), first = png(4, 3, [1, 2, 3]), file = put(w, 'a.png', first), id = ask(w, 'Which?', '--image', file, '--text', 'None'), app = await open(t, w), one = await shown(app);
  writeFileSync(file, png(4, 3, [9, 9, 9]));
  const image = await app.page(`image-${one.id}-1`);
  assert.deepEqual([image.code, image.headers['content-type'], image.headers['x-content-type-options'], mark(image.body)], [200, 'image/png', 'nosniff', mark(first)]);
  // Changed in the folder of Pelote itself: no longer what was asked, so it is not shown.
  writeFileSync(join(folder(w, id), '1'), png(4, 3, [9, 9, 9]));
  assert.equal((await app.page(`image-${one.id}-1`)).code, 404);
});

test('only the images of an open question are served, and only to the page', async t => {
  const w = world(t), id = two(w), app = await open(t, w), { id: name } = await shown(app), good = `image-${name}-1`;
  assert.equal(name, nameOf(id));
  assert.equal((await app.page(good)).code, 200);
  for (const path of [`image-${name}-0`, `image-${name}-3`, `image-${name}-11`, `image-${name}-1.png`, `image-${'0'.repeat(24)}-1`, `image-${name}`, `image-${id}-1`, 'image-..-1', `image-${name.toUpperCase()}-1`, 'ask.json', 'asks']) assert.equal((await app.page(path)).code, 404, path);
  for (const path of [`image/${name}/1`, `../asks/${name}/1`, `image-${name}-1/..`]) assert.equal((await app.page(path)).code, 403, path);
  for (const headers of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'none' }, { host: 'evil.example' }, { origin: 'https://evil.example' }]) assert.equal((await app.page(good, { headers })).code, 403, JSON.stringify(headers));
  assert.equal((await app.send(`/x/${good}`)).code, 403);
  const text = ask(w, 'Words?', '--text', 'a', '--text', 'b');
  assert.equal((await app.page(`image-${nameOf(text)}-1`)).code, 404);
  assert.equal(await click(app, await shown(app)), 200);
  assert.equal((await app.page(good)).code, 404);  // Answered: no longer open, even if its agent did not read yet.
});

test('another site, another start or an older question never creates an answer', async t => {
  const w = world(t), id = two(w), app = await open(t, w), one = await shown(app), good = { ask: one.id, token: one.token, option: 'A', comment: '' };
  const none = async (code, body, headers, name) => {
    assert.equal((await app.answer(body, headers, name)).code, code, JSON.stringify([body, headers, name]));
    assert.equal(existsSync(join(folder(w, id), 'answer.json')), false);
  };
  for (const origin of ['https://evil.example', 'null', 'http://127.0.0.1:1', `http://localhost:${app.url.port}`]) await none(403, good, { origin });
  for (const site of ['cross-site', 'same-site', 'none']) await none(403, good, { 'sec-fetch-site': site });
  await none(403, good, { host: `evil.example:${app.url.port}` });
  // Without any origin, it is no page of a browser.
  const bare = await app.page('answer', { method: 'POST', body: JSON.stringify(good), headers: { 'content-type': 'application/json' } });
  assert.equal(bare.code, 403);
  assert.equal((await app.send('/x/answer', { method: 'POST', body: JSON.stringify(good), headers: { origin: app.own, 'content-type': 'application/json' } })).code, 403);
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', '']) await none(415, good, { 'content-type': type });
  for (const method of ['PUT', 'DELETE', 'PATCH', 'OPTIONS']) assert.equal((await app.page('answer', { method, headers: { origin: app.own } })).code, 405, method);
  assert.equal((await app.page('answer')).code, 404);
  for (const name of ['state.json', '', `image-${one.id}-1`]) await none(405, good, {}, name);
  for (const body of ['', '{', '[]', 'null', '1', { ...good, option: 'C' }, { ...good, option: 'a' }, { ...good, option: 1 }, { ...good, option: '' }, { ...good, comment: 1 }, { ...good, more: 1 }, { ask: one.id, token: one.token, option: 'A' }, { ...good, ask: '../x' }, { ...good, ask: [one.id] }, { ...good, comment: 'x'.repeat(1001) }]) await none(400, body);
  await none(413, { ...good, comment: 'x'.repeat(20_000) });
  for (const token of ['', 'x', one.token.slice(1), one.token.toLowerCase() + 'x', null]) await none(token === null ? 400 : 409, { ...good, token });
  const other = ask(w, 'Another?', '--text', 'a', '--text', 'b'), second = (await app.state()).asks.find(row => row.id === nameOf(other));
  await none(409, { ...good, token: second.token });
  // The page of before a restart: its key and its token are both over.
  const next = await open(t, w);
  assert.equal((await next.answer(good)).code, 409);
  assert.equal(await click(next, await shown(next), 'A'), 200);
});

test('started by npx, the line to go on waiting leaves the project first, and keeps the Pelote folder', t => {
  const w = world(t, { codex: null }), copy = join(w.root, '_npx', 'x', 'node_modules', 'pelote-cli');
  cpSync(join(import.meta.dirname, '..'), copy, { recursive: true, filter: file => !/\/(?:node_modules|\.git|assets)(?:\/|$)/.test(file.slice(join(import.meta.dirname, '..').length)) });
  const fetched = (...args) => spawnSync(process.execPath, [join(copy, 'mcp/pelote.mjs'), 'ask', ...args], { env: w.env, cwd: w.project, encoding: 'utf8' });
  const asked = fetched('Which cover?', '--text', 'Blue', '--text', 'Green'), id = asked.stdout.trim();
  assert.equal(asked.status, 0, asked.stderr);
  // A variable before "cd" would be for "cd" alone: the next command would look in the usual folder, and say that the question is over.
  for (const { stderr } of [asked, fetched('--wait', id, '--timeout', '1')]) {
    const line = stderr.match(/run: (.+)$/m)[1];
    assert.match(line, /^cd && PELOTE_HOME='.+' npx /);
    const there = spawnSync('/bin/sh', ['-c', line.replace(/npx pelote-cli@[\d.]+/, () => `'${process.execPath}' "$COPY"`) + ' --timeout 1'], { env: { ...w.env, PELOTE_HOME: '', COPY: join(copy, 'mcp/pelote.mjs') }, cwd: w.project, encoding: 'utf8' });
    assert.deepEqual([there.status, there.stdout], [3, '{"status":"waiting"}\n'], there.stderr);
  }
});

test('a question that changed after it was shown takes no answer', async t => {
  const w = world(t), id = two(w), app = await open(t, w), one = await shown(app), file = join(folder(w, id), 'ask.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace('Which cover?', 'Erase all?'));
  assert.equal(await click(app, one), 409);
  assert.equal(wait(w, id).status, 3);
  // Shown again as it is now, with another token.
  const now = await shown(app);
  assert.deepEqual([now.question, now.token === one.token], ['Erase all?', false]);
});

test('"none" is an answer: the agent gets the comment, and no image nor text that it could apply', async t => {
  const w = world(t), id = two(w), app = await open(t, w), one = await shown(app);
  assert.equal(await click(app, one, 'NONE'), 400);
  assert.equal(await click(app, one, 'none', 'Warmer, please'), 200);
  assert.equal(await click(app, one, 'A'), 409);  // The first click wins, this one too.
  const { status, out } = wait(w, id);
  assert.equal(status, 0);
  assert.deepEqual([Object.keys(out).sort().join(), out.status, out.option, out.comment], ['at,comment,option,question,status', 'answered', 'none', 'Warmer, please']);
  assert.equal(wait(w, id).status, 4);
});

test('a double click, two tabs or two windows of Pelote give one answer: the first', async t => {
  const w = world(t), id = two(w), app = await open(t, w), other = await open(t, w), one = await shown(app), two2 = await shown(other);
  assert.equal(one.token, (await shown(app)).token);  // Reading again does not cancel the first tab.
  assert.notEqual(one.token, two2.token);
  const codes = await Promise.all([click(app, one, 'A'), click(app, one, 'B'), click(other, two2, 'B'), click(other, two2, 'A')]);
  assert.deepEqual([...codes].sort(), [200, 409, 409, 409]);
  const { out } = wait(w, id);
  assert.equal(out.option, ['A', 'B', 'B', 'A'][codes.indexOf(200)]);
  assert.equal(await click(app, one, 'A'), 410);  // Read since.
  assert.equal(wait(w, id).status, 4);
});

test('two agents that wait at the same time: one gets the answer, the other one learns that it was read', async t => {
  const w = world(t), id = two(w), app = await open(t, w), both = Array.from({ length: 4 }, () => waitLater(w, id, 20));
  await new Promise(done => setTimeout(done, 800));
  assert.equal(await click(app, await shown(app)), 200);
  const ends = (await Promise.all(both)).map(({ status, out }) => [status, out.status]).sort();
  assert.deepEqual(ends, [[0, 'answered'], [4, 'already_read'], [4, 'already_read'], [4, 'already_read']]);
});

test('an answer is never lost to a reader that closed, and never given twice', { skip: !existsSync('/dev/full') && 'needs /dev/full' }, async t => {
  const w = world(t), id = two(w), app = await open(t, w);
  await click(app, await shown(app));
  const full = openSync('/dev/full', 'w');
  const lost = spawnSync(process.execPath, [cli, 'ask', '--wait', id], { env: w.env, encoding: 'utf8', stdio: ['ignore', full, 'pipe'] });
  closeSync(full);
  assert.equal(lost.status, 1);
  assert.match(lost.stderr, /still there/);
  assert.equal(wait(w, id).out.option, 'B');
});

test('a question whose identifier could not be printed was never asked', async t => {
  const w = world(t);
  const child = spawn(process.execPath, [cli, 'ask', 'Which?', '--text', 'a', '--text', 'b'], { env: w.env, cwd: w.project, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  child.stderr.on('data', data => { said += data; });
  child.stdout.destroy();
  assert.equal(await new Promise(done => child.once('close', done)), 1);
  assert.match(said, /^Nothing was asked: its identifier could not be printed \(EPIPE\)/);
  assert.deepEqual(readdirSync(asks(w)), []);
});

test('the identifier goes out before the question can be seen', t => {
  const w = world(t);
  let seen;
  const id = openAsk({ question: 'Which?', options: [{ text: 'a' }, { text: 'b' }] }, w.state, { project: 'Atlas', place: '0123456789ab' }, told => { seen = [told, readAsks(w.state).length]; });
  assert.deepEqual(seen, [id, 0]);
  assert.equal(readAsks(w.state).length, 1);
});

test('a clock that goes back, even by years, erases no question and no answer', async t => {
  const w = world(t), id = two(w), app = await open(t, w), at = time => new Date(time).toISOString();
  await click(app, await shown(app));
  const set = time => { for (const name of ['ask.json', 'answer.json']) { const file = join(folder(w, id), name); writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), at: at(time) })); } };
  // The same as a clock that starts again in the past: what was written just before now comes from the future.
  for (const ahead of [25 * 3_600_000, 50 * 365 * 86_400_000]) {
    set(Date.now() + ahead);
    ask(w, 'Another?', '--text', 'a', '--text', 'b');
    assert.equal(wait(w, id).status, 3);
  }
  set(Date.now());
  assert.equal(wait(w, id).out.option, 'B');
});

test('the time to wait does not follow the clock of the computer', async t => {
  const w = world(t), id = two(w), real = Date.now, begin = performance.now();
  const moved = setTimeout(() => { Date.now = () => real() - 3000; }, 200);
  try { assert.equal(await waitAnswer(id, w.state, 1, () => {}), 'waiting'); } finally { clearTimeout(moved); Date.now = real; }
  const spent = performance.now() - begin;
  assert.ok(spent > 900 && spent < 2500, String(spent));
});

test('the same when the reader of a pipe is gone', async t => {
  const w = world(t), id = two(w), app = await open(t, w);
  await click(app, await shown(app));
  const child = spawn(process.execPath, [cli, 'ask', '--wait', id], { env: w.env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.destroy();
  assert.equal(await new Promise(done => child.once('exit', done)), 1);
  assert.equal(wait(w, id).out.option, 'B');
});

test('the agent gets what was on the screen, whatever happens to the question after the click', async t => {
  const w = world(t), id = ask(w, 'Which?', '--text', 'Blue', '--text', 'Green'), app = await open(t, w), file = join(folder(w, id), 'ask.json');
  assert.equal(await click(app, await shown(app)), 200);
  writeFileSync(file, readFileSync(file, 'utf8').replace('Which?', 'Erase?').replace('Green', 'Red'));
  const { out } = wait(w, id);
  assert.deepEqual([out.question, out.option, out.text], ['Which?', 'B', 'Green']);
});

test('while another reader prints the answer, nobody is told that it was read', async t => {
  const w = world(t), id = two(w), app = await open(t, w), dir = folder(w, id);
  await click(app, await shown(app));
  renameSync(dir, dir + '.read');  // Taken, and not printed yet.
  const second = waitLater(w, id, 20);
  await new Promise(done => setTimeout(done, 800));
  renameSync(dir + '.read', dir);  // It could not be printed: put back.
  const { status, out } = await second;
  assert.deepEqual([status, out.option], [0, 'B']);
});

test('the same when the time of the second reader is over at that very moment', async t => {
  const w = world(t), id = two(w), app = await open(t, w), dir = folder(w, id);
  await click(app, await shown(app));
  renameSync(dir, dir + '.read');
  const second = waitLater(w, id, 1);
  await new Promise(done => setTimeout(done, 2000));
  renameSync(dir + '.read', dir);
  assert.equal((await second).status, 0);
});

// Another reader takes the folder just before the first look at the answer, and puts it back just before, or just after, the call named "until".
async function putBack(dir, until, run) {
  const real = { readFileSync: fs.readFileSync, existsSync: fs.existsSync };
  let step = 0;
  const back = () => { step = 2; renameSync(dir + '.read', dir); };
  fs.readFileSync = (path, ...rest) => {
    if (step || path !== join(dir, 'answer.json')) return real.readFileSync(path, ...rest);
    step = 1; renameSync(dir, dir + '.read');
    try { return real.readFileSync(path, ...rest); } finally { if (until === 'after the first look') back(); }
  };
  fs.existsSync = path => { if (step === 1 && until === 'before the second look' && path === join(dir + '.read', 'answer.json')) back(); return real.existsSync(path); };
  syncBuiltinESMExports();
  try { return await run(); } finally { Object.assign(fs, real); syncBuiltinESMExports(); assert.equal(step, 2, until); }
}
const moments = ['after the first look', 'before the second look'];
test('an answer put back between two looks, when the time is over: it is given, and never "waiting"', async t => {
  for (const until of moments) {
    const w = world(t), id = two(w), given = [];
    assert.equal(saveAnswer(w.state, nameOf(id), { option: 'B', comment: '' }, () => true), 'saved');
    // A slow computer: the second time that Pelote looks at the clock, five seconds have passed.
    let looks = 0;
    const clock = t.mock.method(performance, 'now', () => looks++ ? 5000 : 0);
    const status = await putBack(folder(w, id), until, () => waitAnswer(id, w.state, 1, note => given.push(note.option)));
    clock.mock.restore();
    assert.deepEqual([status, given], ['answered', ['B']], until);
  }
  const w = world(t), id = two(w);
  assert.equal(await waitAnswer(id, w.state, 0, () => assert.fail('nobody answered')), 'waiting');
});
test('a question whose answer is being taken is not shown as waiting', async t => {
  const w = world(t), id = two(w);
  assert.equal(readAsks(w.state).length, 1);
  assert.equal(saveAnswer(w.state, nameOf(id), { option: 'A', comment: '' }, () => true), 'saved');
  assert.deepEqual(await putBack(folder(w, id), moments[0], () => readAsks(w.state)), []);
});

test('the same when its agent takes it while the names in the folder are read', t => {
  const w = world(t), id = two(w), dir = folder(w, id), { readFileSync: read, readdirSync: names } = fs;
  assert.equal(saveAnswer(w.state, nameOf(id), { option: 'A', comment: '' }, () => true), 'saved');
  let step = 0;
  fs.readFileSync = (path, ...rest) => {
    if (step || path !== join(dir, 'answer.json')) return read(path, ...rest);
    step = 1;
    throw Object.assign(new Error('taken, and put back'), { code: 'ENOENT' });
  };
  // Names are read one after the other: the answer is gone by the time its turn comes.
  fs.readdirSync = (path, ...rest) => {
    if (step !== 1 || path !== dir) return names(path, ...rest);
    step = 2;
    const seen = names(path).filter(name => name !== 'answer.json');
    renameSync(dir, dir + '.read');
    return seen;
  };
  syncBuiltinESMExports();
  try { assert.deepEqual(readAsks(w.state), []); } finally { Object.assign(fs, { readFileSync: read, readdirSync: names }); syncBuiltinESMExports(); }
  assert.equal(step, 2);
});

test('an answer of today to a question of yesterday is not swept away while an agent puts it back', async t => {
  const w = world(t), id = two(w), dir = folder(w, id), given = [];
  assert.equal(saveAnswer(w.state, nameOf(id), { option: 'B', comment: '' }, () => true), 'saved');
  for (const [name, hours] of [['ask.json', 25], ['answer.json', 2]]) {
    const file = join(dir, name);
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), at: new Date(Date.now() - hours * 3_600_000).toISOString() }));
  }
  await putBack(dir, moments[0], () => sweepAsks(w.state));
  assert.deepEqual([await waitAnswer(id, w.state, 0, note => given.push(note.option)), given], ['answered', ['B']]);
});

test('while "disconnect" erases an answered question, no second click is saved', t => {
  const w = world(t), id = two(w), real = fs.unlinkSync, said = [], click = option => saveAnswer(w.state, nameOf(id), { option, comment: '' }, () => true);
  assert.equal(click('A'), 'saved');
  let busy = false;
  fs.unlinkSync = path => {
    real(path);
    if (busy) return;
    busy = true;
    try { said.push(click('B')); } finally { busy = false; }
  };
  syncBuiltinESMExports();
  try { assert.equal(clearAsks(w.state), true); } finally { fs.unlinkSync = real; syncBuiltinESMExports(); }
  assert.ok(said.length >= 4);
  assert.deepEqual([...new Set(said)], ['over']);
  assert.equal(existsSync(asks(w)), false);
});

test('a reader that is killed while it gives the answer: the next one is told that it may be lost, and never gets it twice', async t => {
  for (const printed of [false, true]) {
    const w = world(t), id = two(w), app = await open(t, w);
    await click(app, await shown(app));
    const code = `import { writeSync } from 'node:fs'; import { waitAnswer } from ${JSON.stringify(join(import.meta.dirname, 'ask.mjs'))};
      await waitAnswer(${JSON.stringify(id)}, ${JSON.stringify(w.state)}, 1, note => { if (${printed}) writeSync(1, JSON.stringify(note)); process.kill(process.pid, 'SIGKILL'); });`;
    const killed = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
    assert.deepEqual([killed.signal, killed.stdout.includes('"option":"B"')], ['SIGKILL', printed]);
    const { status, out, stderr } = wait(w, id);
    assert.deepEqual([status, out], [4, { status: 'already_read' }]);
    assert.match(stderr, /may have been stopped before it showed it/);
  }
});

test('an answer that went out in part is not given again', async t => {
  const w = world(t), id = two(w), app = await open(t, w);
  await click(app, await shown(app));
  const cut = () => { throw Object.assign(new Error('closed'), { code: 'EPIPE', partly: true }); };
  await assert.rejects(waitAnswer(id, w.state, 1, cut), error => error.partly && !error.kept);
  assert.deepEqual(wait(w, id).out, { status: 'already_read' });
});

test('the one that comes after a reader that was killed waits for three seconds, whatever its own time', async t => {
  const w = world(t), id = two(w), app = await open(t, w);
  await click(app, await shown(app));
  const code = `import { waitAnswer } from ${JSON.stringify(join(import.meta.dirname, 'ask.mjs'))}; await waitAnswer(${JSON.stringify(id)}, ${JSON.stringify(w.state)}, 1, () => process.kill(process.pid, 'SIGKILL'));`;
  spawnSync(process.execPath, ['--input-type=module', '-e', code]);
  const from = performance.now();
  assert.deepEqual(wait(w, id, 60).out, { status: 'already_read' });
  assert.ok(performance.now() - from < 10_000);
});

test('the spaces that begin a line stay, and two choices that are the same are refused', async t => {
  const w = world(t), app = await open(t, w), id = ask(w, 'Which one?', '--text', '\n  if (a)\n\tgo()  \n', '--text', 'if (a)\ngo()');
  assert.deepEqual((await shown(app)).options.map(one => one.text), ['  if (a)\n    go()', 'if (a)\ngo()']);
  assert.ok(id);
  const twice = run(w, ['Which price?', '--text', '10', '--text', '0', '--text', '0']);
  assert.notEqual(twice.status, 0);
  assert.match(twice.stderr, /choices B and C are the same.*single quotes/s);
  const image = put(w, 'one.png');
  assert.match(run(w, ['Which?', '--image', image, '--image', image]).stderr, /choices A and B are the same/);
});

test('an image that is cut short is refused', t => {
  const w = world(t);
  for (const [name, data] of [['cut.png', png().subarray(0, 50)], ['head.png', png().subarray(0, 33)], ['cut.webp', webp(4, 3).subarray(0, -2)]]) assert.notEqual(run(w, ['Which?', '--image', put(w, name, data), '--text', 'b']).status, 0, name);
});

test('an image that moves is not one image', t => {
  const w = world(t);
  for (const [name, data] of [['moves.png', png(4, 3, [1, 2, 3], true)], ['moves.webp', webp(4, 3, true)]]) {
    const { status, stderr } = run(w, ['Which?', '--image', put(w, name, data), '--text', 'b']);
    assert.equal(status, 1, name);
    assert.match(stderr, /is an animation/);
  }
});

test('a question that is damaged is an error, and never something to wait for', t => {
  for (const harm of [file => writeFileSync(file, '{"question":'), unlinkSync]) {
    const w = world(t), id = two(w);
    harm(join(folder(w, id), 'ask.json'));
    const start = Date.now(), { status, out, stderr } = wait(w, id, 30);
    assert.ok(Date.now() - start < 15_000, 'said at once');
    assert.deepEqual([status, out], [1, '']);
    assert.match(stderr, /\(damaged\)\. This is not a yes\./);
  }
});

test('a click in the last second of a question is not swept away by another agent that asks', t => {
  const w = world(t), id = two(w), file = join(folder(w, id), 'ask.json');
  const old = minutes => writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), at: new Date(Date.now() - 86_400_000 - minutes * 60_000).toISOString() }));
  old(0.2);
  ask(w, 'Next?', '--text', 'a', '--text', 'b');
  assert.equal(existsSync(file), true);
  old(2);
  ask(w, 'Next?', '--text', 'a', '--text', 'b');
  assert.equal(existsSync(file), false);
});

test('stopped halfway: a question or an answer is whole or absent', async t => {
  const w = world(t), id = two(w), app = await open(t, w), one = await shown(app), dir = folder(w, id);
  // What a stop leaves: a folder in preparation, and an answer in preparation.
  mkdirSync(join(asks(w), 'a'.repeat(24) + '.new-' + 'b'.repeat(8)));
  writeFileSync(join(asks(w), 'a'.repeat(24) + '.new-' + 'b'.repeat(8), 'ask.json'), '{"question":"Ha');
  writeFileSync(join(dir, 'answer-' + 'c'.repeat(8) + '.new'), '{"option":"A');
  assert.deepEqual((await app.state()).asks.map(row => row.id), [one.id]);
  assert.equal(wait(w, id).status, 3);
  assert.equal(await click(app, one), 200);
  // Taken, then stopped before it was printed: lost, said, and never an answer.
  renameSync(dir, dir + '.read');
  const { status, out } = wait(w, id);
  assert.deepEqual([status, out], [4, { status: 'already_read' }]);
});

test('a full or closed disk: nothing half done, and the page is told', { skip: process.getuid?.() === 0 && 'rights do not stop root' }, async t => {
  const w = world(t), id = two(w), app = await open(t, w), one = await shown(app);
  chmodSync(folder(w, id), 0o500);
  try { assert.equal(await click(app, one), 500); } finally { chmodSync(folder(w, id), 0o700); }
  assert.equal(wait(w, id).status, 3);
  assert.equal(await click(app, one), 200);  // The same page tries again.
  chmodSync(asks(w), 0o500);
  try {
    const { status, stdout, stderr } = run(w, ['Which?', '--text', 'a', '--text', 'b']);
    assert.deepEqual([status, stdout], [1, '']);
    assert.match(stderr, /^Nothing was asked: Pelote cannot write in .+\(EACCES\)/);
  } finally { chmodSync(asks(w), 0o700); }
  chmodSync(asks(w), 0);
  try {
    assert.deepEqual([wait(w, id).status, wait(w, id).out], [1, '']);
    assert.match(w.run('waiting').stdout, /cannot be read/);
    assert.equal((await app.state()).hooks.doubt, true);
  } finally { chmodSync(asks(w), 0o700); }
});

test('a question that nobody answers goes away after a day, and its images with it', async t => {
  const w = world(t), id = two(w), app = await open(t, w), one = await shown(app), file = join(folder(w, id), 'ask.json');
  const old = hours => writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), at: new Date(Date.now() - hours * 3_600_000).toISOString() }));
  old(23);
  assert.equal((await app.state()).asks.length, 1);
  assert.match(w.run('waiting').stdout, /^Needs your answer\n {2}Atlas {2}Choose on the page of "pelote open": Which cover\? {2}23 h ago/);
  const late = await shown(app);
  old(24.1);
  assert.deepEqual((await app.state()).asks, []);
  assert.equal(await click(app, late), 410);
  assert.equal((await app.page(`image-${one.id}-1`)).code, 404);
  assert.match(w.run('waiting').stdout, /^Nothing reported/);
  const { status, out } = wait(w, id);
  assert.deepEqual([status, out], [4, { status: 'unknown' }]);
  const next = ask(w, 'Next?', '--text', 'a', '--text', 'b');
  assert.deepEqual(readdirSync(asks(w)), [nameOf(next)]);
});

test('an answer waits a day for its agent, from the click', async t => {
  const w = world(t), id = two(w), app = await open(t, w), at = hours => new Date(Date.now() - hours * 3_600_000).toISOString();
  const set = (name, hours) => { const file = join(folder(w, id), name); writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), at: at(hours) })); };
  await click(app, await shown(app));
  set('ask.json', 40);
  set('answer.json', 20);
  ask(w, 'Another?', '--text', 'a', '--text', 'b');
  assert.equal(wait(w, id).out.option, 'B');
  const late = two(w);
  await click(app, (await app.state()).asks.find(row => row.id === nameOf(late)));
  const file = join(folder(w, late), 'answer.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), at: at(24.1) }));
  assert.equal(wait(w, late).status, 4);
});

test('Pelote only erases what it wrote', t => {
  const w = world(t), mine = [join(asks(w), 'holiday'), join(asks(w), 'd'.repeat(24)), join(asks(w), 'note.txt')];
  mkdirSync(mine[0], { recursive: true });
  mkdirSync(mine[1]);
  writeFileSync(join(mine[1], 'photo.jpg'), 'mine');
  writeFileSync(mine[2], 'mine');
  for (const file of mine) utimesSync(file, 1, 1);
  const id = two(w), other = join(w.root, 'kept');
  mkdirSync(other);
  writeFileSync(join(other, 'ask.json'), 'mine');
  symlinkSync(other, join(asks(w), 'e'.repeat(24)));
  assert.match(w.run('disconnect').stdout, /^Questions: erased\.\n/);
  assert.equal(existsSync(folder(w, id)), false);
  assert.ok(mine.every(file => existsSync(file)) && existsSync(join(mine[1], 'photo.jpg')) && existsSync(join(other, 'ask.json')));
  const clean = world(t);
  two(clean);
  assert.match(clean.run('disconnect').stdout, /^Questions: erased\.\n/);
  assert.equal(existsSync(clean.state), false);
});

test('twenty open questions at most, and 200 MB of images in all', t => {
  const w = world(t);
  const first = ask(w, 'Which?', '--text', 'a', '--text', 'b');
  for (let i = 1; i < 20; i++) ask(w, 'Which ' + i, '--text', 'a', '--text', 'b');
  assert.match(run(w, ['One more?', '--text', 'a', '--text', 'b']).stderr, /20 questions are already open/);
  const heavy = world(t), id = two(heavy), file = join(folder(heavy, id), '1');
  unlinkSync(file);
  spawnSync('truncate', ['-s', '199999990', file]);
  if (!existsSync(file)) spawnSync('mkfile', ['-n', '199999990', file]);
  assert.match(run(heavy, ['One more?', '--image', put(heavy, 'a.png'), '--text', 'b']).stderr, /200 MB/);
  assert.ok(first);
});

test('names and texts of an agent stay words: no path, no sign that hides or turns text', async t => {
  const w = world(t), odd = 'co\u202egnp.\u001b[31mver\u0007.png', id = ask(w, 'Blue\u202e or \u001b[2Jgreen?\nSend now', '--image', put(w, odd), '--text', 'a\r\nb\u202e\u0007c\tfamily \u{1F468}\u200D\u{1F469}'), app = await open(t, w);
  const body = (await app.page('state.json')).body.toString(), one = JSON.parse(body).asks[0];
  assert.deepEqual(one.options[1], { text: 'a\nb c family \u{1F468}\u200D\u{1F469}' });
  for (const text of [one.question, one.options[0].image]) assert.doesNotMatch(text, /[\p{Cc}\u202e]/u);
  // Nobody but the agent that asked knows its identifier, and the path is nowhere.
  const files = readFileSync(join(folder(w, id), 'ask.json'), 'utf8'), list = w.run('waiting').stdout + w.run('waiting', '--json').stdout;
  for (const text of [body, files, list]) { assert.equal(text.includes(id), false); assert.equal(text.includes(w.project), false); }
  assert.equal(await click(app, one, 'A', 'ok\u001b[2J\u202e\u0000 \nsecond line'), 200);
  const { stdout } = run(w, ['--wait', id]);
  assert.equal(JSON.parse(stdout).comment, 'ok [2J \nsecond line');
  assert.doesNotMatch(stdout.slice(0, -1), /[\p{Cc}\u202e]/u);
});

test('the files can only be read by the person, and "ask" says nothing of the page', t => {
  const w = world(t), id = two(w), dir = folder(w, id);
  for (const [file, mode] of [[asks(w), 0o700], [dir, 0o700], [join(dir, 'ask.json'), 0o600], [join(dir, '1'), 0o600]]) assert.equal(statSync(file).mode & 0o777, mode, file);
  const { stderr } = run(w, ['Which?', '--text', 'a', '--text', 'b']);
  assert.match(stderr, /on the page of "pelote open"/);
  // Without a page, a second line says how the person opens one. It never holds an address either.
  assert.match(stderr, /ask --wait [0-9a-f]{24}\nNo running Pelote was found[^\n]* open\n$/);
  assert.doesNotMatch(stderr, /http|127\.0\.0\.1/);
});

test('the question is in every list like another wait, and counts as one', async t => {
  const w = world(t), id = two(w);
  assert.equal(w.run('waiting', '--short').stdout, '1 answer\n');
  const { projects: [row, ...others] } = decodeSnapshot(w.run('waiting', '--json').stdout);
  assert.deepEqual([row.name, row.status, row.next, others], ['Atlas', 'decision', 'Choose on the page of "pelote open": Which cover?', []]);
  const app = await open(t, w), state = await app.state(), [project] = state.projects;
  assert.deepEqual([project.state, project.waits.map(({ kind, ask, text }) => [kind, ask, text])], ['waiting', [['ask', nameOf(id), 'Which cover?']]]);
  await click(app, await shown(app));
  assert.match(w.run('waiting').stdout, /^Nothing reported/);
});

test('the notification says that a choice waits on the page, and never what is asked', t => {
  const w = world(t), id = two(w), [row] = readWaits(w.state), said = wording([row]);
  assert.deepEqual([said.project, said.body], ['Atlas', 'A choice is waiting for you on the page of Pelote.']);
  for (const text of ['Which cover', 'calm.png', id]) assert.equal(JSON.stringify(said).includes(text), false);
});

test('a body that never ends does not hold the page', async t => {
  const w = world(t), app = await open(t, w), line = wire(app.url.port, '127.0.0.1');
  two(w);
  let out = '';
  line.on('error', () => {}).on('data', data => { out += data; });
  line.write(`POST ${app.url.pathname}answer HTTP/1.1\r\nHost: 127.0.0.1:${app.url.port}\r\nOrigin: ${app.own}\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n`);
  for (let i = 0; i < 40; i++) line.write('400\r\n' + 'x'.repeat(1024) + '\r\n');
  await new Promise(done => line.once('close', done));
  assert.match(out, /^HTTP\/1\.1 413 /);
  assert.equal((await app.state()).asks.length, 1);
});

test('no command answers a question', t => {
  const w = world(t), id = two(w);
  for (const args of [['ask', '--answer', id, 'A'], ['ask', id, 'A'], ['answer', id, 'A'], ['ask', '--wait', id, 'A'], ['ask', '--choose', 'A'], ['report', '--done', id]]) assert.notEqual(w.run(...args).status, 0, args.join(' '));
  assert.equal(wait(w, id).status, 3);
  const code = readdirSync(import.meta.dirname).filter(name => /\.(mjs|js)$/.test(name) && !/\.(test|fixture)\.mjs$/.test(name)).filter(name => /\bsaveAnswer\b/.test(readFileSync(join(import.meta.dirname, name), 'utf8')));
  assert.deepEqual(code.sort(), ['ask.mjs', 'open.mjs']);
  appendFileSync(join(folder(w, id), 'ask.json'), ' ');  // Still one question, whatever is around it.
  assert.equal(wait(w, id).status, 3);
});

test('what an image shows goes to the page and not into the answer, and a wrong place for it is said', async t => {
  const w = world(t), a = put(w, 'calm.png'), b = put(w, 'bold.png', png(4, 3, [200, 60, 20]));
  const id = ask(w, 'Which cover?', '--image', a, '--alt', ' A calm\n sea\u202e ', '--image', b), app = await open(t, w);
  const [one] = (await app.state()).asks;
  assert.deepEqual(one.options, [{ image: 'calm.png', alt: 'A calm sea' }, { image: 'bold.png' }]);
  assert.equal((await app.answer({ ask: one.id, token: one.token, option: 'A', comment: '' })).code, 200);
  const { out } = wait(w, id);
  assert.deepEqual([out.option, out.image, 'alt' in out], ['A', 'calm.png', false]);
  for (const args of [['--alt', 'x', '--image', a, '--image', b], ['--image', a, '--image', b, '--alt', 'x', '--alt', 'y'], ['--text', 'a', '--alt', 'x', '--text', 'b']]) {
    const { status, stderr } = run(w, ['Which?', ...args]);
    assert.equal(status, 2);
    assert.match(stderr, /^Give --alt right after the --image that it describes, and only once\./);
  }
  const long = run(w, ['Which?', '--image', a, '--alt', 'a'.repeat(201), '--image', b]);
  assert.equal(long.status, 1);
  assert.match(long.stderr, /longer than 200 characters/);
});

test('a question that the page hides, after the clock went back, is said to the one that waits', t => {
  const w = world(t), id = w.run('ask', 'Which?', '--text', 'Blue', '--text', 'Green').stdout.trim(), [name] = readdirSync(join(w.state, 'asks')), file = join(w.state, 'asks', name, 'ask.json');
  const wait = () => { const { status, stdout, stderr } = w.run('ask', '--wait', id, '--timeout', '1'); assert.deepEqual([status, JSON.parse(stdout).status], [3, 'waiting']); return stderr; };
  assert.doesNotMatch(wait(), /clock/);
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), at: new Date(Date.now() + 25 * 3_600_000).toISOString() }));
  assert.match(wait(), /The page does not show this question now: the clock of this computer may have gone back/);
  // Another folder of Pelote: the identifier is not there.
  w.env.PELOTE_HOME = join(w.root, 'other');
  assert.match(w.run('ask', '--wait', id).stderr, /If you set PELOTE_HOME to ask, set it the same way to wait/);
});
