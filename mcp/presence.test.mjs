// Whether someone can see a question: "pelote ask" says it on standard error, and never changes what a script reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lastPage, present, presence } from './presence.mjs';
import { world } from './world.fixture.mjs';

const cli = join(import.meta.dirname, 'pelote.mjs'), rest = ms => new Promise(done => setTimeout(done, ms));
const none = /^No running Pelote was found, so nobody may see this question\. Ask the person to run this in a terminal, and do not run it yourself: (.*)$/m, closed = /^Pelote runs, but no page asked it anything/m;
const ask = w => w.run('ask', 'Which one?', '--text', 'Blue', '--text', 'Green');
const notes = w => existsSync(w.state) ? readdirSync(w.state).filter(name => name.startsWith('open-')) : [];
async function open(t, w, env = {}) {
  const child = spawn(process.execPath, [cli, 'open', '--no-browser', '--no-notify', '--port', '0'], { env: { ...w.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill('SIGKILL'));
  let out = '';
  const url = await new Promise((done, failed) => {
    child.stdout.on('data', data => { out += data; const [found] = out.match(/http:\/\/\S+/) ?? []; if (found) done(found); });
    child.once('exit', () => failed(new Error(out)));
  });
  return { child, url, page: () => fetch(url + 'state.json').then(answer => answer.json()), end: signal => new Promise(done => { child.once('exit', done); child.kill(signal); }) };
}

test('without any Pelote, the question is asked, and the command to open one is given', t => {
  const w = world(t), { status, stdout, stderr } = ask(w);
  assert.equal(status, 0);
  assert.match(stdout, /^[0-9a-f]{24}\n$/);
  const [, command] = stderr.match(none);
  // The same folder of Pelote, or the page would show another list.
  assert.match(command, /PELOTE_HOME=.*state.* open$/);
});

test('the first question of a new home finds the Pelote that runs, even without notifications', async t => {
  const w = world(t), app = await open(t, w);
  await app.page();
  assert.equal(existsSync(w.state), false);  // Nothing was written before.
  const { stderr } = ask(w);
  assert.doesNotMatch(stderr, none);
  assert.doesNotMatch(stderr, closed);
});

test('Pelote that runs without a page is another case, and says so', async t => {
  const w = world(t);
  await open(t, w);
  const { stderr } = ask(w);
  assert.match(stderr, closed);
  assert.doesNotMatch(stderr, none);
});

test('"--wait" says it too, and neither its line nor its code changes', async t => {
  const w = world(t), id = ask(w).stdout.trim(), wait = () => w.run('ask', '--wait', id, '--timeout', '1');
  const alone = wait();
  assert.deepEqual([alone.status, alone.stdout], [3, '{"status":"waiting"}\n']);
  assert.equal(alone.stderr.match(new RegExp(none, 'gm')).length, 1);
  const app = await open(t, w);
  const { asks: [one] } = await app.page();
  await rest(1200);
  const seen = wait();
  assert.deepEqual([seen.status, seen.stdout], [3, '{"status":"waiting"}\n']);
  assert.doesNotMatch(seen.stderr, none);
  const sent = await fetch(app.url + 'answer', { method: 'POST', headers: { origin: new URL(app.url).origin, 'content-type': 'application/json' }, body: JSON.stringify({ ask: one.id, token: one.token, option: 'B', comment: '' }) });
  assert.equal(sent.status, 200);
  await app.end('SIGINT');
  // The answer is there: whether a page is open does not matter any more.
  const given = wait();
  assert.deepEqual([given.status, JSON.parse(given.stdout).option, given.stderr], [0, 'B', '']);
});

test('a page that opens while an agent waits is said at the end', async t => {
  const w = world(t), id = ask(w).stdout.trim();
  const child = spawn(process.execPath, [cli, 'ask', '--wait', id, '--timeout', '6'], { env: w.env, stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  child.stderr.on('data', data => { err += data; });
  for (let i = 0; i < 50 && !none.test(err); i++) await rest(100);
  const app = await open(t, w);
  await app.page();
  const code = await new Promise(done => child.once('exit', done));
  assert.equal(code, 3);
  assert.match(err, /A page of Pelote is open now\.\n$/);
});

test('the note says nothing that leads to the page, and goes away with its Pelote', async t => {
  const w = world(t), app = await open(t, w);
  await app.page();
  ask(w);
  await rest(1200);
  const [name, ...more] = notes(w), file = join(w.state, name);
  assert.equal(more.length, 0);
  assert.match(readFileSync(file, 'utf8'), /^\{"page":\d{13}\}$/);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const { port } = new URL(app.url);
  assert.ok(!name.includes(port) && !readFileSync(file, 'utf8').includes(port));
  await app.end('SIGTERM');
  assert.deepEqual(notes(w), []);
});

test('a Pelote that was killed is soon not taken for one that runs, and the next one clears its note', async t => {
  const w = world(t), app = await open(t, w);
  ask(w);
  await rest(1200);
  await app.end('SIGKILL');
  const [left] = notes(w), long = new Date(Date.now() - 90_000);
  utimesSync(join(w.state, left), long, long);
  assert.equal(present(w.state), undefined);
  assert.match(ask(w).stderr, none);
  await open(t, w);
  for (let i = 0; i < 30 && notes(w).includes(left); i++) await rest(100);
  assert.equal(notes(w).includes(left), false);
});

test('"disconnect" takes the note with the folder, even while Pelote runs', async t => {
  const w = world(t);
  await open(t, w);
  ask(w);
  await rest(1200);
  assert.equal(notes(w).length, 1);
  assert.equal(w.run('disconnect').status, 0);
  await rest(1500);
  assert.equal(existsSync(w.state), false);
});

test('a note that was cut is not an absence, and a file of the person with such a name stays', t => {
  const w = world(t), cut = join(w.state, 'open-0000000a.json'), mine = join(w.state, 'open-0000000b.json');
  mkdirSync(w.state, { mode: 0o700 });
  for (const text of ['', '{"pa', '{"page":17']) { writeFileSync(cut, text); assert.equal(present(w.state), 'unknown', text); }
  writeFileSync(cut, '{"page":null}');
  assert.equal(present(w.state), 'open');
  writeFileSync(cut, JSON.stringify({ page: Date.now() - 80_000 }));
  assert.deepEqual([present(w.state), lastPage(w.state) > 0], ['open', true]);
  writeFileSync(mine, '{"mine": true}');
  const long = new Date(Date.now() - 90_000);
  for (const file of [cut, mine]) utimesSync(file, long, long);
  const seat = presence(() => w.state, () => true);
  seat.beat();
  assert.deepEqual([existsSync(cut), readFileSync(mine, 'utf8'), present(w.state)], [false, '{"mine": true}', 'open']);
  seat.asked();
  seat.beat();
  assert.equal(present(w.state), 'page');
  seat.leave();
  assert.equal(present(w.state), undefined);
});

// Versions 1.5.0 to 1.5.2 leave only the note of the one that notifies. It does not say whether a page is open.
test('a Pelote of before these notes is not called absent, and the number of a program that ended is', t => {
  const w = world(t), file = join(w.state, 'notifier.json');
  mkdirSync(w.state, { mode: 0o700 });
  const before = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  t.after(() => before.kill('SIGKILL'));
  const started = spawnSync('/bin/ps', ['-o', 'lstart=', '-p', String(before.pid)], { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' } }).stdout.trim().replace(/\s+/g, ' ');
  writeFileSync(file, JSON.stringify({ pid: before.pid, started, level: 2 }));
  assert.equal(present(w.state), 'unknown');
  const { stderr } = ask(w);
  assert.doesNotMatch(stderr, none);
  assert.doesNotMatch(stderr, closed);
  writeFileSync(file, JSON.stringify({ pid: before.pid, started: 'Thu Jan 1 00:00:01 1970', level: 2 }));
  assert.match(ask(w).stderr, none);
});
