// The server and the page of "pelote open". The browser itself is checked by hand: these tests need Node.js only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { request as ask } from 'node:http';
import { connect, createServer } from 'node:net';
import { join, relative } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { add, claudeSession, codexSession, secret, spread } from './sessions.fixture.mjs';
import { clean, quote } from './live.mjs';
import { createApp, loadPage, openPage, policy, snapshot } from './open.mjs';
import { createReader } from './sessions.mjs';
import { world } from './world.fixture.mjs';

const cli = join(import.meta.dirname, 'pelote.mjs'), demo = join(import.meta.dirname, '../docs/index.html');
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');

// Starts the real command and waits for its address.
async function start(t, w, ...args) {
  const program = args[0]?.cli ? args.shift().cli : cli;
  const child = spawn(process.execPath, [program, 'open', '--no-browser', '--no-notify', ...args.length ? args : ['--port', '0']], { env: w.env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill('SIGKILL'));
  let out = '', err = '';
  child.stderr.on('data', data => { err += data; });
  const address = await new Promise((done, failed) => {
    child.stdout.on('data', data => { out += data; const [found] = out.match(/http:\/\/\S+/) ?? []; if (found) done(found); });
    child.once('exit', () => failed(new Error('stopped: ' + err)));
  });
  return { child, address, url: new URL(address), get out() { return out; }, get err() { return err; } };
}
// http.request, because fetch does not let a test choose Host.
const get = (url, { headers = {}, method = 'GET', path = url.pathname } = {}) => new Promise((done, failed) => {
  const query = ask({ host: '127.0.0.1', port: url.port, path, method, headers }, response => {
    let body = '';
    response.setEncoding('utf8');
    response.on('data', data => { body += data; }).on('end', () => done({ code: response.statusCode, headers: response.headers, body }));
  });
  query.on('error', failed).end();
});
async function settled(app) {
  for (let i = 0; i < 100; i++) {
    const answer = await get(app.url, { path: app.url.pathname + 'state.json' });
    assert.equal(answer.code, 200, answer.body);
    const state = JSON.parse(answer.body);
    if (!state.reading) return { state, body: answer.body };
    await new Promise(done => setTimeout(done, 50));
  }
  assert.fail('It never finished reading.');
}

test('only the exact address of this start answers: rebinding, other sites, no key, other methods', async t => {
  const w = world(t), app = await start(t, w), { url } = app, state = url.pathname + 'state.json', own = `127.0.0.1:${url.port}`;
  assert.match(url.pathname, /^\/[\w-]{32}\/$/);
  assert.equal(url.hostname, '127.0.0.1');
  const code = async (options, path) => (await get(url, { path, ...options })).code;
  assert.equal(await code({}, state), 200);
  assert.equal(await code({ headers: { origin: 'http://' + own, 'sec-fetch-site': 'same-origin' } }, state), 200);
  for (const host of ['evil.example', `evil.example:${url.port}`, `localhost:${url.port}`, '127.0.0.1', `127.0.0.1.evil.example:${url.port}`, `[::1]:${url.port}`]) for (const path of [url.pathname, state]) {
    assert.equal(await code({ headers: { host } }, path), 403, host);
  }
  for (const origin of ['https://evil.example', 'null', `http://localhost:${url.port}`, `https://${own}`, 'http://127.0.0.1:1']) assert.equal(await code({ headers: { origin } }, state), 403, origin);
  for (const site of ['cross-site', 'same-site', 'none']) assert.equal(await code({ headers: { 'sec-fetch-site': site } }, state), 403, site);
  for (const path of ['/', '/state.json', '//', '/x/', '/x/state.json', url.pathname.slice(0, -1), url.pathname.toLowerCase().replace(/^\/./, '/_'), `${url.pathname}../state.json`, `/%2e%2e${url.pathname}`]) assert.equal(await code({}, path), 403, path);
  for (const path of ['package.json', '%2e%2e', 'x']) assert.equal(await code({}, url.pathname + path), 404, path);
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH']) assert.equal(await code({ method }, state), 405, method);
  const head = await get(url, { method: 'HEAD' });
  assert.deepEqual([head.code, head.body], [200, '']);
  const refused = await get(url, { path: '/', headers: { origin: 'https://evil.example' } });
  for (const answer of [refused, head, await get(url, { path: state })]) assert.equal(Object.keys(answer.headers).some(name => name.startsWith('access-control-')), false);
  assert.doesNotMatch(refused.body, new RegExp(url.pathname.slice(1, -1)));
});

test('the browser is started with an address that works once, never with the key', async t => {
  const app = createApp({ page: '<script>1</script>', state: async () => ({}) });
  await new Promise(done => app.server.listen(0, '127.0.0.1', done));
  t.after(() => app.server.close());
  const first = new URL(app.launch()), again = new URL(app.launch());
  assert.equal([first, again].some(({ href }) => href.includes(app.key)), false);
  assert.equal((await get(first)).code, 403);  // Only the last one counts.
  assert.equal((await get(again, { method: 'HEAD' })).code, 403);
  assert.equal((await get(again, { path: again.pathname + 'state.json' })).code, 403);
  assert.equal((await get(again, { headers: { host: 'evil.example' } })).code, 403);
  const sent = await get(again);
  assert.deepEqual([sent.code, sent.headers.location], [302, `/${app.key}/`]);
  assert.equal((await get(again)).code, 403);
  assert.equal((await get(new URL(app.address()))).code, 200);
  const late = new URL(app.launch());
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 61_000 });
  assert.equal((await get(late)).code, 403);
});

test('the real command gives the browser no key, and the page still opens', { skip: process.platform === 'darwin' && 'macOS opens the real browser' }, async t => {
  const w = world(t), bin = join(w.root, 'browser'), seen = join(w.root, 'seen');
  mkdirSync(bin);
  writeFileSync(join(bin, 'xdg-open'), `#!/bin/sh\nprintf %s "$1" > "$SEEN"\n`, { mode: 0o755 });
  const child = spawn(process.execPath, [cli, 'open', '--no-notify', '--port', '0'], { env: { ...w.env, PATH: bin + ':' + w.env.PATH, DISPLAY: ':0', SEEN: seen }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill('SIGKILL'));
  let out = '';
  child.stdout.on('data', data => { out += data; });
  for (let i = 0; i < 100 && !(existsSync(seen) && readFileSync(seen, 'utf8') && /\n$/.test(out)); i++) await new Promise(done => setTimeout(done, 50));
  const [printed] = out.match(/http:\/\/\S+/), given = readFileSync(seen, 'utf8');
  assert.notEqual(given, printed);
  assert.equal((await get(new URL(given))).headers.location, new URL(printed).pathname);
});

test('a request that is not HTTP does not stop the server', async t => {
  const w = world(t), app = await start(t, w);
  await new Promise(done => { const wire = connect(app.url.port, '127.0.0.1', () => wire.end('\0\x16\x03nonsense\r\n\r\n')); wire.on('error', done).on('close', done).resume(); });
  assert.equal((await get(app.url)).code, 200);
});

test('two starts have two keys, and the usual port gives way when it is taken', async t => {
  const w = world(t), one = await start(t, w, '--port', '0'), taken = createServer().listen(0, '127.0.0.1');
  await new Promise(done => taken.once('listening', done));
  t.after(() => taken.close());
  const two = await start(t, w);
  assert.notEqual(one.url.pathname, two.url.pathname);
  const { port } = taken.address(), refused = w.run('open', '--no-browser', '--port', String(port));
  assert.deepEqual([refused.status, refused.stdout], [1, '']);
  assert.equal(refused.stderr, `The port ${port} is already in use. Leave out --port to let Pelote choose.\n`);
  for (const args of [['--port'], ['--port', 'x'], ['--port', '65536'], ['--yes']]) assert.equal(w.run('open', ...args).status, 2, args.join(' '));
});

test('Ctrl C closes at once, even with a page connected', async t => {
  const w = world(t), app = await start(t, w), wire = connect(app.url.port, '127.0.0.1');
  wire.on('error', () => {});
  await new Promise(done => wire.once('connect', done));
  const began = Date.now(), ended = new Promise(done => app.child.once('exit', (code, signal) => done([code, signal])));
  app.child.kill('SIGINT');
  assert.deepEqual(await ended, [0, null]);
  assert.ok(Date.now() - began < 2000);
  assert.match(app.out, /Pelote is closed\.\n$/);
  assert.equal(app.err, '');
});

// The signal comes with the very first line, before anything else can run.
test('Ctrl C as soon as the address appears still closes cleanly', t => {
  const w = world(t), code = `import(${JSON.stringify(new URL('open.mjs', import.meta.url).href)}).then(({ open }) => open({ browser: false, notify: false, port: 0, command: 'x', say: text => { console.log(text); if (text.includes('http')) process.kill(process.pid, 'SIGINT'); } }))`;
  const { status, signal, stdout } = spawnSync(process.execPath, ['-e', code], { env: w.env, encoding: 'utf8', timeout: 20_000 });
  assert.deepEqual([status, signal], [0, null]);
  assert.match(stdout, /Pelote is closed\.\n$/);
});

// Pelote as npx keeps it.
function fetched(w) {
  const copy = join(w.root, '_npx', 'x', 'node_modules', 'pelote-cli');
  for (const folder of ['mcp', 'docs']) mkdirSync(join(copy, folder), { recursive: true });
  for (const name of readdirSync(import.meta.dirname).filter(name => /\.(mjs|js|css)$/.test(name) && !/\.(test|fixture)\./.test(name))) copyFileSync(join(import.meta.dirname, name), join(copy, 'mcp', name));
  copyFileSync(demo, join(copy, 'docs/index.html'));
  writeFileSync(join(copy, 'package.json'), readFileSync(join(import.meta.dirname, '../package.json')));
  return join(copy, 'mcp/pelote.mjs');
}

test('started through npx, the lines to copy name this version, and do not obey the current folder', async t => {
  const w = world(t);
  // A folder given from here would be another one after the "cd".
  w.env.CODEX_HOME = relative(process.cwd(), join(w.root, 'codex'));
  const { state } = await settled(await start(t, w, { cli: fetched(w) }));
  assert.ok(state.run.includes(`CODEX_HOME=${quote(join(w.root, 'codex'))} `), state.run);
  assert.match(state.run, /^cd && [^&]*npx pelote-cli@\d+\.\d+\.\d+$/);
  assert.match(state.command, /^cd && [^&]*npx pelote-cli@\d+\.\d+\.\d+ connect$/);
});

test('without any session: an empty list, the folders looked at and the command to connect', async t => {
  const w = world(t), { state } = await settled(await start(t, w));
  assert.deepEqual(state.projects, []);
  assert.deepEqual(state.tools.map(({ id, found, sessions }) => [id, found, sessions]), [['claude', false, 0], ['codex', false, 0]]);
  assert.deepEqual([state.hooks.rows, state.hooks.doubt], [[], false]);
  assert.match(state.command, /^PELOTE_HOME='.+' CLAUDE_CONFIG_DIR='.+' CODEX_HOME='.+' node '.+pelote\.mjs' connect$/);
  // The folder of the test has an apostrophe: the line must still be one safe command.
  const parsed = spawnSync('/bin/sh', ['-n', '-c', state.command]);
  assert.equal(parsed.status, 0);
  assert.equal(existsSync(w.state), false);  // Reading creates nothing.
});

test('sessions and waits meet in one project, without any text, path or file name', async t => {
  const w = world(t);
  const claude = claudeSession(w.env.CLAUDE_CONFIG_DIR, join(w.project, 'src'), spread(30, 6));
  codexSession(w.env.CODEX_HOME, w.project, spread(12, 1), { end: false });
  assert.equal(w.run('connect', '--yes').status, 0);
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: secret }] } });
  const { state, body } = await settled(await start(t, w));
  assert.equal(state.projects.length, 1);
  const [atlas] = state.projects;
  assert.deepEqual([atlas.name, atlas.state, atlas.count, atlas.waits.length], ['Atlas', 'waiting', 2, 1]);
  assert.deepEqual([atlas.waits[0].tool, atlas.waits[0].kind, atlas.waits[0].text], ['claude', 'question', undefined]);
  assert.deepEqual(atlas.sessions.map(({ tool, state: is }) => [tool, is]), [['codex', 'active'], ['claude', 'ended']]);
  assert.equal(atlas.day.length, 144);
  assert.equal(atlas.day.reduce((a, b) => a + b), atlas.minutes);
  assert.ok(atlas.day.every(n => Number.isInteger(n) && n >= 0 && n <= 10));
  assert.match(atlas.id, /^p[0-9a-f]{12}$/);
  assert.doesNotMatch(body, new RegExp(secret));
  assert.equal(body.includes(claude.id), false);
  assert.equal(body.replace(JSON.stringify(state.command), '').includes(w.root), false);
  // Claude Code was heard above. Codex was not yet: nothing is wrong, and its silence is no zero.
  assert.deepEqual([state.hooks.rows, state.hooks.doubt], [[{ tool: 'claude', state: 'heard' }, { tool: 'codex', state: 'unheard' }], false]);
});

test('the page keeps up: a small first reading is followed by others', async t => {
  const w = world(t), first = claudeSession(w.env.CLAUDE_CONFIG_DIR, w.project, spread(9, 1), { end: false });
  const app = await start(t, w), shown = ({ state }) => state.projects.map(row => [row.name, row.state]).sort();
  assert.deepEqual(shown(await settled(app)), [['Atlas', 'active']]);
  add(first.file, { parentUuid: null, type: 'assistant', cwd: w.project, timestamp: new Date().toISOString(), message: { role: 'assistant', stop_reason: 'end_turn' } });
  const other = join(w.root, 'Boreal');
  mkdirSync(join(other, '.git'), { recursive: true });
  claudeSession(w.env.CLAUDE_CONFIG_DIR, other, spread(9, 1), { end: false });
  await new Promise(done => setTimeout(done, 3300));  // It lists the files again after three seconds.
  assert.deepEqual(shown(await settled(app)), [['Atlas', 'ended'], ['Boreal', 'active']]);
});

test('each settings folder is heard or not on its own, and the command connects the right one', async t => {
  const w = world(t), first = w.env.CLAUDE_CONFIG_DIR, second = join(w.root, 'second');
  claudeSession(first, w.project, spread(9, 6));
  assert.equal(w.run('connect', '--claude', '--yes').status, 0);
  w.fire('claude', 'Stop');
  claudeSession(second, w.project, spread(9, 6));
  w.env.CLAUDE_CONFIG_DIR = second;
  const { state } = await settled(await start(t, w));
  assert.deepEqual(state.hooks.rows, [{ tool: 'claude', state: 'heard', folder: '~/claude' }, { tool: 'claude', state: 'deaf', folder: '~/second' }]);
  assert.match(state.command, /CLAUDE_CONFIG_DIR='[^']*(?:'\\''[^']*)*\/second' .* connect$/);
  // The other usual folder of Claude Code: without the variable, connect would change ~/.claude.
  delete w.env.CLAUDE_CONFIG_DIR;
  claudeSession(join(w.root, '.config', 'claude'), w.project, spread(9, 6));
  const { state: usual } = await settled(await start(t, w));
  assert.deepEqual(usual.hooks.rows.map(row => [row.state, row.folder]), [['heard', '~/claude'], ['deaf', '~/.config/claude']]);
  assert.match(usual.command, /^CLAUDE_CONFIG_DIR='.*\/\.config\/claude' PELOTE_HOME=/);
  assert.match(usual.run, /^PELOTE_HOME=.*pelote\.mjs'$/);
  const { state: npx } = await settled(await start(t, w, { cli: fetched(w) }));
  assert.match(npx.command, /^cd && CLAUDE_CONFIG_DIR='.*\/\.config\/claude' PELOTE_HOME=[^&]* npx pelote-cli@[\d.]+ connect$/);
});

test('hooks that were taken out are a doubt, a tool that is only silent is not', async t => {
  const w = world(t);
  claudeSession(w.env.CLAUDE_CONFIG_DIR, w.project, spread(9, 6));
  assert.equal(w.run('connect', '--claude', '--yes').status, 0);
  const app = await start(t, w), hooks = async () => (await settled(app)).state.hooks;
  assert.deepEqual(await hooks(), { rows: [{ tool: 'claude', state: 'unheard' }], unreadable: false, doubt: false });
  unlinkSync(w.file('claude'));
  assert.deepEqual(await hooks(), { rows: [{ tool: 'claude', state: 'broken' }], unreadable: false, doubt: true });
});

test('a decision of a list is never a wait of this moment', async t => {
  const w = world(t), file = join(w.root, 'list.json');
  claudeSession(w.env.CLAUDE_CONFIG_DIR, w.project, spread(9, 6));
  writeFileSync(file, JSON.stringify({ schema: 'pelote.v1', source: 'local', at: '2026-12-01T10:00:00Z', projects: [{ id: 'x', name: 'Listed', status: 'decision', next: 'Blue or green?', tasks: [] }] }));
  assert.equal(w.run('add', file).status, 0);
  const { state } = await settled(await start(t, w)), [listed] = state.projects.filter(row => row.name === 'Listed');
  assert.deepEqual([listed.state, listed.waits, listed.decisions.map(({ text, at }) => [text, at])], ['listed', [], [['Blue or green?', Date.parse('2026-12-01T10:00:00Z')]]]);
  assert.ok(state.projects.every(row => row.state !== 'waiting'));
});

test('beyond the latest files, the answer says that some are not counted', t => {
  const w = world(t), folders = { claude: [w.env.CLAUDE_CONFIG_DIR], codex: [w.env.CODEX_HOME] };
  for (let i = 0; i < 6; i++) claudeSession(folders.claude[0], w.project, spread(100 + i, 90 + i));
  const read = max => { const reader = createReader({ folders, max }); while (!reader.step(500)); return snapshot({ read: reader.sessions(), folders, command: 'x' }); };
  assert.deepEqual([{}, { sessions: 4 }, { files: 4 }].map(read).map(({ projects, older, unlisted }) => [projects[0].count, older, unlisted]), [[6, 0, false], [4, 2, false], [4, 0, true]]);
});

test('a sure wait is never pushed out by many old ones without news', t => {
  const w = world(t), row = (i, more) => ({ key: 'k' + i, client: 'claude', kind: 'question', place: w.project, name: 'Atlas', at: new Date(Date.now() - 1e7 + i * 1000).toISOString(), ...more });
  const waits = [...Array.from({ length: 60 }, (_, i) => row(i, { quiet: true })), row(99, {})];
  const [project] = snapshot({ read: createReader({ folders: { claude: [], codex: [] } }).sessions(), waits, folders: {}, command: 'x' }).projects;
  assert.deepEqual([project.state, project.waits.length, project.waits.filter(one => !one.quiet).length, Boolean(project.waits[0].quiet)], ['waiting', 50, 1, false]);
});

test('a question is never pushed out by many approvals, and what is left out is counted', async t => {
  const w = world(t), row = (i, more) => ({ key: 'k' + i, client: 'claude', kind: 'approval', place: 'one', project: 'Atlas', name: 'Claude Code', at: new Date(Date.now() - 1e7 + i * 1000).toISOString(), ...more });
  const shown = waits => snapshot({ read: createReader({ folders: { claude: [], codex: [] } }).sessions(), waits, hooks: { listening: [{ tool: 'claude', folders: [w.root], state: 'heard' }] }, folders: {}, command: 'x', run: 'x' });
  const state = shown([...Array.from({ length: 50 }, (_, i) => row(i)), row(99, { kind: 'question' })]), [project] = state.projects;
  assert.deepEqual([project.waits[0].kind, project.waits.length, project.more, project.moreSure], ['question', 50, 1, 1]);
  const view = await screen(state);
  assert.match(view.text, /51 attentes/);
  assert.match(view.text, /Et 31 de plus, pas affichées ici/);
  assert.match(view.go(project.id), /Et 1 de plus, pas affichées ici/);
  // Twenty old waits without news, in more recent projects, come after the only sure one.
  const old = await screen(shown([...Array.from({ length: 20 }, (_, i) => row(50 + i, { quiet: true, place: 'p' + i, project: 'Old ' + i })), row(0, { kind: 'question', place: 'last', project: 'Sure' })]));
  assert.ok(old.text.indexOf('Sure') < old.text.indexOf('Old 0'));
});

test('a long list of decisions says how many are not shown', async t => {
  const waits = Array.from({ length: 60 }, (_, i) => ({ key: 'd' + i, client: 'list', kind: 'list', place: 'one', project: 'Atlas', name: 'Your file', text: 'Decision ' + i, at: new Date(Date.now() - 1e7 + i * 1000).toISOString() }));
  const state = snapshot({ read: createReader({ folders: { claude: [], codex: [] } }).sessions(), waits, folders: {}, command: 'x', run: 'x' }), view = await screen(state);
  assert.match(view.text, /Et 40 de plus, pas affichées ici/);
  assert.match(view.go(state.projects[0].id), /Et 40 de plus, pas affichées ici/);
});

test('a wait that cannot be read is never shown as calm', async t => {
  const w = world(t);
  claudeSession(w.env.CLAUDE_CONFIG_DIR, w.project, spread(9, 6));
  w.run('connect', '--yes', '--claude');
  w.fire('claude', 'PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' } });
  const app = await start(t, w), folder = join(w.state, 'waits'), [name] = readdirSync(folder);
  assert.match((await screen((await settled(app)).state)).text, /1 attente/);
  writeFileSync(join(folder, name), '{');
  const view = await screen((await settled(app)).state);
  assert.match(view.text, /Attentes non connues/);
  assert.doesNotMatch(view.text, /0 attente|Rien de signalé/);
  assert.match(view.page.document.title, /^\(\?\) /);
});

test('behind another tab, the count in the title still follows', async t => {
  const w = world(t), state = waits => snapshot({ read: createReader({ folders: { claude: [], codex: [] } }).sessions(), waits, hooks: { listening: [{ tool: 'claude', folders: [w.root], state: 'heard' }] }, folders: {}, command: 'x', run: 'x' });
  const view = await screen(state([])), later = [];
  view.page.setTimeout = (act, time) => { later.push([act, time]); };
  view.page.peloteOpen.ask = async () => ({ ok: true, json: async () => state([{ key: 'a', client: 'claude', kind: 'question', place: 'a', project: 'Atlas', name: 'Claude Code', at: new Date().toISOString() }]) });
  view.page.document.hidden = false;
  view.fire('visibilitychange', {});
  view.page.document.hidden = true;
  for (let i = 0; i < 9; i++) await new Promise(setImmediate);
  assert.match(view.page.document.title, /^\(1\) /);
  assert.deepEqual(later.map(([, time]) => time), [15000]);
});

test('a question read in chat is said to be a guess, after the sure ones, and a lost page keeps no count', async t => {
  const w = world(t), at = new Date().toISOString(), one = (key, kind) => ({ key, client: 'claude', kind, asks: true, place: key, project: key, name: 'Claude Code', at });
  const state = snapshot({ read: createReader({ folders: { claude: [], codex: [] } }).sessions(), waits: [one('Chat', 'turn'), one('Picker', 'question')], hooks: { listening: [{ tool: 'claude', folders: [w.root], state: 'heard' }] }, folders: {}, command: 'x', run: 'x' });
  const view = await screen(state);
  assert.match(view.text, /Picker[^]*Chat[^]*peut-être pas de réponse/);
  assert.match(view.text, /à l’instant/);
  assert.equal(view.text.match(/peut-être pas de réponse/g).length, 1);
  assert.match(view.page.document.title, /^\(2\) /);
  view.page.peloteOpen.ask = async () => { throw new Error('gone'); };
  view.fire('visibilitychange', {});
  view.page.document.hidden = false;
  view.fire('visibilitychange', {});
  for (let i = 0; i < 9; i++) await new Promise(setImmediate);
  assert.match(view.page.document.title, /^\(\?\) /);
});

test('projects of the same name show the folders that tell them apart', t => {
  const w = world(t), folders = { claude: [w.env.CLAUDE_CONFIG_DIR], codex: [] };
  const made = ['lyon/clients/site', 'nice/clients/site', 'alone'].map(path => { const dir = join(w.root, 'dev', path); mkdirSync(join(dir, '.git'), { recursive: true }); return dir; });
  for (const dir of made) claudeSession(folders.claude[0], dir, spread(20, 10));
  const reader = createReader({ folders });
  while (!reader.step(500));
  const rows = snapshot({ read: reader.sessions(), folders, command: 'x' }).projects.map(({ name, twin }) => [name, twin]);
  assert.deepEqual(rows.sort((a, b) => String(a).localeCompare(String(b))), [['alone', undefined], ['site', 'lyon/clients'], ['site', 'nice/clients']]);
});

// The real script of the page, with just enough of a page around it to read what it writes in French, and what it does of an event.
async function screen(state) {
  const heard = {}, removed = [], drawn = {}, nothing = () => '';
  const element = id => ({ id, dataset: {}, content: { querySelector: () => null }, remove: () => removed.push(id) });
  const on = (type, act) => { (heard[type] ??= []).push(act); };
  const page = createContext({ console, Intl, URL, clearTimeout: nothing, setTimeout: nothing, scrollTo: nothing, scrollY: 0, addEventListener: on, getSelection: () => '', navigator: { platform: 'Mac', language: 'fr', languages: ['fr'] }, location: { pathname: '/', hash: '' }, history: { pushState: nothing },
    localStorage: { getItem: () => null, setItem: nothing }, matchMedia: () => ({ matches: false, addEventListener: nothing }), peloteOpen: { ask: async () => ({ ok: true, json: async () => state }) }, marquePixel: nothing, peloteLangue: 'fr',
    document: { documentElement: { lang: 'fr', dataset: {} }, hidden: true, addEventListener: on, getElementById: element, querySelector: () => null, querySelectorAll: () => [], createElement: key => ({ ...element(key), setAttribute() {} }), body: { append() {} } },
    eBrut: value => String(value).replace(/[&<>"']/g, sign => `&#${sign.charCodeAt()};`), V: { reglages: nothing }, ecrans: {}, haut: {}, page: '', m: { id: 'm' }, D: {}, CHAT: {}, $: name => ({ id: name }), ic: nothing, tuile: nothing, irisFil: { ciel: nothing, projets: () => [], trame: nothing }, heuresEnsemble: () => null,
    rendre: (where, html) => { drawn[where.id] = html; }, menus: nothing, dessine: nothing, va: nothing, lit: nothing, frais: nothing, pose1: nothing, entre: nothing, reveil: nothing, ecris: () => 'demo' });
  page.window = page;
  runInContext(readFileSync(join(import.meta.dirname, 'open-view.js'), 'utf8'), page);
  for (let i = 0; i < 9 && !drawn.m; i++) await new Promise(setImmediate);
  const text = () => drawn.m.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  return { page, removed, get text() { return text(); }, go(name) { page.va(name); return text(); },
    fire(type, event) { const did = []; for (const act of heard[type] ?? []) act({ type, preventDefault: () => did.push('refused'), stopImmediatePropagation: () => did.push('kept'), ...event }); return did; } };
}

test('a file that is dropped or pasted goes nowhere, a text may still be pasted', async t => {
  const view = await screen((await settled(await start(t, world(t)))).state), file = { files: [{}], types: ['Files'] };
  for (const type of ['dragenter', 'dragover', 'drop']) assert.deepEqual(view.fire(type, { dataTransfer: { ...file } }), ['kept', 'refused'], type);
  assert.deepEqual(view.fire('paste', { clipboardData: { ...file } }), ['kept']);
  assert.deepEqual(view.fire('paste', { clipboardData: { files: [], types: ['text/plain'] } }), []);
  assert.ok(view.removed.includes('ecr'), 'the form of the demo is out of the page');
  assert.equal(view.page.ecris('all'), undefined);
});

test('just after connect, the page says that it does not know, without a zero and without an alarm', async t => {
  const w = world(t);
  claudeSession(w.env.CLAUDE_CONFIG_DIR, w.project, spread(20, 10));
  assert.equal(w.run('connect', '--yes').status, 0);
  const { text } = await screen((await settled(await start(t, w))).state);
  assert.match(text, /Attentes non connues/);
  assert.match(text, /Connecté, rien entendu encore/);
  assert.doesNotMatch(text, /0 attente|a changé/);
});

test('without any session, the page speaks of the tools that are connected', async t => {
  for (const [tools, yes, no] of [
    [{ claude: null, codex: null, opencode: '1.19.6' }, [/Pour OpenCode, Pelote ne lit pas les sessions/, /Connecté, rien entendu encore/], /Aucune session trouvée|lance « claude »|Mistral Vibe/],
    [{ claude: null, codex: null, opencode: '1.19.6', vibe: 'vibe 3.2.10' }, [/Pour Mistral Vibe, OpenCode, Pelote/], /lance « claude »/],
    [{ codex: null, opencode: '1.19.6' }, [/Aucune session trouvée/, /lance « claude »/, /Pour OpenCode, Pelote/], /Mistral Vibe/],
    [{ codex: null }, [/Aucune session trouvée/, /lance « claude »/], /ne lit pas les sessions/]
  ]) {
    const w = world(t, tools);
    assert.equal(w.run('connect', '--yes').status, 0);
    const { text } = await screen((await settled(await start(t, w))).state);
    for (const words of yes) assert.match(text, words);
    assert.doesNotMatch(text, no);
  }
  const { text } = await screen((await settled(await start(t, world(t)))).state);
  assert.match(text, /lance « claude »/);
  assert.doesNotMatch(text, /ne lit pas les sessions/);
});

test('beyond the latest files, the page says that projects may be missing', async t => {
  const w = world(t), folders = { claude: [w.env.CLAUDE_CONFIG_DIR], codex: [] };
  for (let i = 0; i < 6; i++) claudeSession(folders.claude[0], w.project, spread(100 + i, 90 + i));
  const reader = createReader({ folders, max: { sessions: 4 } });
  while (!reader.step(500));
  const view = await screen(snapshot({ read: reader.sessions(), folders, command: 'x connect', run: 'x' }));
  assert.match(view.text, /4 sessions récentes/);
  assert.match(view.go('projets'), /2 fichiers de session plus anciens ne sont pas ouverts/);
});

test('the settings say whether a notification will come, and when one comes later', async t => {
  const settled = notify => snapshot({ read: createReader({ folders: { claude: [], codex: [] } }).sessions(), folders: {}, command: 'x', run: 'x', notify });
  const text = async notify => (await screen(settled(notify))).go('reglages');
  assert.match(await text('on'), /Notifications Une notification arrive[^]*trente pour une demande d’accord de Codex ou de Mistral Vibe[^]*Éditeur de script/);
  assert.match(await text('off'), /lancée avec --no-notify/);
  assert.match(await text('none'), /Aucune notification ne peut s’afficher ici/);
});

test('every text of the page exists in the eight languages', () => {
  const view = readFileSync(join(import.meta.dirname, 'open-view.js'), 'utf8'), from = view.indexOf('const words = {'), to = view.indexOf('\n  };', from);
  const words = new Function(view.slice(from, to + 5) + 'return words')(), used = [...view.matchAll(/\b(?:say|tr)\('(\w+)'/g)].map(([, key]) => key);
  for (const [key, list] of Object.entries(words)) {
    assert.equal(list.length, 8, key);
    const holes = list.map(text => [...new Set(text.match(/\{\w\}/g))].sort().join());
    assert.equal(new Set(holes).size, 1, key);
  }
  for (const key of [...used, 'heard', 'unheard', 'trust', 'deaf', 'away', 'changed']) assert.ok(words[key], key);
});

test('the question is shown only after "connect --show-questions"', async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes', '--show-questions').status, 0);
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue or green?' }] } });
  const { state } = await settled(await start(t, w));
  assert.deepEqual(state.projects.map(row => [row.name, row.state, row.count, row.waits[0].text]), [['Atlas', 'waiting', 0, 'Blue or green?']]);
});

test('a folder with a hostile name stays a name', async t => {
  const w = world(t), names = ['<img src=x onerror=alert(1)>', 'a\u202egnp.exe', '</script><script>alert(1)</script>'.replaceAll('/', '\u2215'), '"\'`${7*7}', 'line\nbreak\u001b[31m', 'é'.repeat(100)];
  for (const name of names) {
    const dir = join(w.root, name);
    mkdirSync(join(dir, '.git'), { recursive: true });
    claudeSession(w.env.CLAUDE_CONFIG_DIR, dir, spread(9, 6));
  }
  const app = await start(t, w), { state } = await settled(app);
  assert.equal(state.projects.length, names.length);
  for (const { name } of state.projects) {
    assert.doesNotMatch(name, /[\p{Cc}\p{Cf}]/u);
    assert.ok([...name].length <= 80);
  }
  assert.ok(state.projects.some(row => row.name === names[0]));  // Escaped by the page, never changed here.
  const page = (await get(app.url)).body;
  for (const { name } of state.projects) assert.equal(page.includes(name), false);  // The page holds no data at all.
  assert.equal(clean('a\u0000b\u200bc\ud800'), 'a b c');
});

test('two projects with the same name are told apart', async t => {
  const w = world(t);
  for (const client of ['one', 'two']) {
    const dir = join(w.root, client, 'site');
    mkdirSync(join(dir, '.git'), { recursive: true });
    codexSession(w.env.CODEX_HOME, dir, spread(9, 6));
  }
  const { state } = await settled(await start(t, w));
  assert.deepEqual(state.projects.map(row => [row.name, row.twin]).sort(), [['site', 'one'], ['site', 'two']]);
  assert.equal(new Set(state.projects.map(row => row.id)).size, 2);
});

test('reading changes nothing in the folders of the agents', async t => {
  const w = world(t);
  claudeSession(w.env.CLAUDE_CONFIG_DIR, w.project, spread(9, 6));
  codexSession(w.env.CODEX_HOME, w.project, spread(9, 6));
  const look = () => ['claude', 'codex'].flatMap(name => readdirSync(join(w.root, name), { recursive: true }).sort().map(file => { const { mtimeMs, size, mode } = statSync(join(w.root, name, file)); return [file, mtimeMs, size, mode]; }));
  const before = look();
  await settled(await start(t, w));
  assert.deepEqual(look(), before);
});

test('nothing goes out: the program opens no other connection and the page may ask only this address', async t => {
  const w = world(t), spy = join(w.root, 'spy.mjs'), log = join(w.root, 'out.log');
  claudeSession(w.env.CLAUDE_CONFIG_DIR, w.project, spread(9, 6));
  writeFileSync(log, '');
  // Every way out of Node.js goes through one of these.
  writeFileSync(spy, `import net from 'node:net'; import dns from 'node:dns'; import dgram from 'node:dgram'; import { appendFileSync } from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    const note = what => appendFileSync(${JSON.stringify(log)}, what + '\\n');
    const connect = net.Socket.prototype.connect; net.Socket.prototype.connect = function (...args) { note('connect'); return connect.apply(this, args); };
    const lookup = dns.lookup; dns.lookup = (...args) => { note('lookup ' + args[0]); return lookup(...args); };
    const socket = dgram.createSocket; dgram.createSocket = (...args) => { note('udp'); return socket(...args); };
    globalThis.fetch = () => { note('fetch'); throw new Error('no'); }; syncBuiltinESMExports();`);
  w.env.NODE_OPTIONS = `--import ${JSON.stringify(new URL('file://' + spy).href)}`;
  const app = await start(t, w);
  const { state } = await settled(app);
  assert.equal(state.projects.length, 1);
  assert.deepEqual(readFileSync(log, 'utf8').split('\n').filter(line => line && line !== 'lookup 127.0.0.1'), []);

  const { headers, body } = await get(app.url), rules = Object.fromEntries(headers['content-security-policy'].split('; ').map(rule => [rule.split(' ')[0], rule.split(' ').slice(1).join(' ')]));
  assert.equal(rules['default-src'], "'none'");
  assert.equal(rules['connect-src'], "'self'");
  assert.equal(rules['img-src'], 'data: blob:');
  for (const name of ['base-uri', 'form-action', 'frame-ancestors']) assert.equal(rules[name], "'none'");
  assert.doesNotMatch(rules['script-src'], /unsafe|http|\*/);
  assert.doesNotMatch(body, /<(?:script|link|img|iframe|source)\b[^>]*\b(?:src|href)=["']?(?:https?:)?\/\//);
  assert.doesNotMatch(body.replace(/<script>[^]*?<\/script>/g, ''), /\son[a-z]+=/);
  assert.deepEqual([headers['cache-control'], headers['referrer-policy'], headers['x-content-type-options']], ['no-store', 'no-referrer', 'nosniff']);
});

test('the demo stays as published, and none of its made-up data is served', () => {
  const before = digest(demo), page = loadPage();
  assert.equal(digest(demo), before);
  if (existsSync(join(import.meta.dirname, '../.git'))) assert.equal(spawnSync('git', ['diff', '--quiet', 'HEAD', '--', 'docs/index.html'], { cwd: join(import.meta.dirname, '..') }).status, 0);
  for (const made of ['"p": [{"id": "atlas"', 'exempleScience=', 'const atelier = ', 'A demo with made-up projects', "document.getElementById('banc').prepend(a);", '<span class="complet">', '<meta http-equiv="Content-Security-Policy"', 'og:image']) assert.equal(page.includes(made), false, made);
  assert.equal(policy(page).match(/'sha256-/g).length, page.match(/<script>/g).length);
  assert.equal(page.match(/<script\b/g).length, page.match(/<script>/g).length);  // No script escapes the policy.
});

test('a page that changed is refused and never half served', () => {
  const html = readFileSync(demo, 'utf8'), parts = { bridge: '', view: '', style: '' };
  assert.throws(() => openPage(html.replace('<title>Pelote', '<title>Other'), parts), /docs\/index\.html changed.*\(title\)/);
  assert.throws(() => openPage(html.replace('</body></html>', '</body></html></body></html>'), parts), /\(end\)/);
  assert.throws(() => openPage('', parts), /changed/);
});

test('text that stays selected never hides a wait that came, nor one that is over', async t => {
  const w = world(t), at = new Date().toISOString();
  const state = waits => snapshot({ read: createReader({ folders: { claude: [], codex: [] } }).sessions(), waits, hooks: { listening: [{ tool: 'claude', folders: [w.root], state: 'heard' }] }, folders: {}, command: 'x', run: 'x' });
  const wait = (key, project) => ({ key, client: 'claude', kind: 'question', place: project, project, name: 'Claude Code', at });
  const view = await screen(state([wait('a', 'First')])), now = async waits => {
    view.page.peloteOpen.ask = async () => ({ ok: true, json: async () => state(waits) });
    view.page.document.hidden = false;
    view.fire('visibilitychange', {});
    for (let i = 0; i < 9; i++) await new Promise(setImmediate);
    return view.text;
  };
  view.page.getSelection = () => 'a few words';
  assert.match(await now([wait('a', 'First'), wait('b', 'Second')]), /2 attentes[^]*Second/);
  assert.match(view.page.document.title, /^\(2\) /);
  assert.doesNotMatch(await now([wait('b', 'Second')]), /First/);
});
