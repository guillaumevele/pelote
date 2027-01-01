import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/client';
import { createPeloteServer } from './server.mjs';
import { decodeLimits } from './limits.mjs';

const row = (provider, state, limits = []) => ({ provider, client: 'x', state, limits, at: '2026-01-01T00:00:00Z' });
const sample = { schema: 'pelote.limits.v1', providers: [
  row('Mistral', 'measured', [{ name: 'Month', used: 27, resets: '2026-02-01T00:00:00Z' }]), row('Grok', 'sign_in')] };

async function open(limits) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1.0.0' });
  await createPeloteServer({ load: () => { throw new Error('unused'); }, limits }).connect(b);
  await client.connect(a);
  return client;
}

test('limits: every provider, or one', async () => {
  const asked = [];
  const client = await open(async provider => { asked.push(provider); return sample; });
  const all = await client.callTool({ name: 'pelote_limits', arguments: {} });
  assert.deepEqual(all.structuredContent, sample);
  const one = await client.callTool({ name: 'pelote_limits', arguments: { provider: 'Grok' } });
  assert.deepEqual(one.structuredContent.providers, [sample.providers[1]]);
  assert.deepEqual(asked, [undefined, 'Grok']);
  await client.close();
});

test('limits: a failed reading is an error, never a zero', async () => {
  const client = await open(async () => { throw new Error('/private/path'); });
  const result = await client.callTool({ name: 'pelote_limits', arguments: {} });
  assert.equal(result.isError, true);
  assert.ok(!JSON.stringify(result).includes('/private'));
  await client.close();
});

test('limits: an empty computer reports missing clients', t => {
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const python = execFileSync('/usr/bin/which', ['python3'], { encoding: 'utf8' }).trim();
  const code = "import runpy,sys;m=runpy.run_path(sys.argv[1]);m['main'].__globals__['PATH']='/nowhere';m['main'](['--fresh'])";
  const out = execFileSync(python, ['-B', '-c', code, join(import.meta.dirname, 'limits.py')],
    { encoding: 'utf8', env: { HOME: home, PATH: '/usr/bin:/bin' } });
  const { providers } = decodeLimits(JSON.parse(out));
  assert.equal(providers.length, 5);
  assert.ok(providers.every(p => p.state === 'missing' && !p.limits.length));
});

test('limits: two accounts never share a measure', t => {
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const code = "import runpy,sys;m=runpy.run_path(sys.argv[1]);g=m['main'].__globals__;" +
    "g['read_one']=lambda k:{'provider':'Claude','client':'claude','state':'measured','limits':[{'name':'Week','used':int(sys.argv[2]),'resets':None}],'at':'x'};m['main'](['--only','claude'])";
  const read = (account, used) => JSON.parse(execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py'), String(used)],
    { encoding: 'utf8', env: { HOME: home, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: account } })).providers[0].limits[0].used;
  assert.equal(read('/a', 10), 10);
  assert.equal(read('/b', 20), 20);
  assert.equal(read('/a', 99), 10); // still in the cache of the first account
});

test('limits: a terminal client answers, and a dialog it did not expect gives nothing', t => {
  const code = `
import os, runpy, stat, sys, tempfile
m = runpy.run_path(sys.argv[1]); os.makedirs(m['EMPTY'], exist_ok=True)
def client(body):
    path = os.path.join(tempfile.mkdtemp(dir=os.environ['HOME']), 'client')
    with open(path, 'w') as f: f.write('#!' + sys.executable + '\\nimport os,sys,tty\\ntty.setraw(0)\\n' + body)
    os.chmod(path, 0o700); return path
ok = client("""print('.' * 500, flush=True)
seen = b''
while not seen.endswith(b'\\\\r'):
    k = os.read(0, 1); seen += k; os.write(1, k)
print('Plan 42% used', flush=True); os.read(0, 1)""")
dialog = client("""print('Do you trust this folder?' * 30, flush=True)
while os.read(0, 1) != b'\\\\r': pass
print('Plan 42% used', flush=True); os.read(0, 1)""")
found = m['screen']([ok], '/usage', r'(\\d+)% used')
print(found and found[1])
try: print(m['screen']([dialog], '/usage', r'(\\d+)% used'))
except m['Late']: print('late')`;
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const out = execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py')],
    { encoding: 'utf8', env: { HOME: home, PATH: process.env.PATH } });
  assert.equal(out.trim(), '42\nlate');
});

test('limits: a changed line is unknown, never a missing limit', () => {
  const code = `
import runpy, sys
m = runpy.run_path(sys.argv[1]); g = m['claude'].__globals__
def read(text):
    g['run'] = lambda argv, timeout=30: '{"loggedIn": true}' if 'auth' in argv else text
    try: return [(l['name'], l['used']) for l in m['claude']('claude')]
    except ValueError: return 'unknown'
week = 'Current week (all models): 8% used · resets Jan 5, 2027 at 5pm (Europe/Paris)'
print(read('Current session: 99.5% used\\n' + week), read('Current session: 62% left\\n' + week))
def grok(line):
    import re
    g['screen'] = lambda argv, command, pattern, **more: re.search(pattern, 'Weekly limit │ ██░░ ' + line + ' │ Resets: December 30, 01:21', re.S)
    g['os'].path.exists = lambda path: True
    return [l['used'] for l in m['grok']('grok')]
print(grok('33%'), grok('73% left'))
import json
def google(*left):
    g['run'] = lambda argv, timeout=30: json.dumps({'command': {'data': {'groups': [{'name': 'Gemini', 'buckets': [{'name': 'x', 'window': w, 'remaining_fraction': f} for w, f in left]}]}}})
    g['shutil'].which = lambda *a, **k: '/x'
    row = m['read_one']('google')
    return row['state'], [l['used'] for l in row['limits']]
print(google(('5h', .5), ('weekly', .9)), google(('5h', None), ('weekly', .9)))
w = lambda zone: m['when']('Jan', 5, 2027, 5, 0, 'pm', zone)
print(w('Europe/Paris'), w('America/New_York'), w('No/Where') == w(None))`;
  const out = execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py')], { encoding: 'utf8' });
  assert.equal(out.trim(), "[('5 hours', 99), ('Week', 8)] unknown\n[33] []\n('measured', [50, 10]) ('unknown', [])\n2027-01-05T16:00:00Z 2027-01-05T22:00:00Z True");
});

test('limits: a client too slow to answer keeps its last measure, with its own time', t => {
  const code = `
import contextlib, io, json, runpy, sys, time
m = runpy.run_path(sys.argv[1]); g = m['main'].__globals__
def ask(state, used, at, later=0, resets=None, late=True, *more):
    limits = [{'name': 'Month', 'used': used, 'resets': resets}] if state == 'measured' else []
    g['read_one'] = lambda k: {'provider': 'Mistral', 'client': 'vibe', 'state': state, 'limits': limits, 'at': at, **({'late': True} if late and state == 'unknown' else {})}
    g['time'] = type('T', (), {'time': staticmethod(lambda: time.time() + later)})
    out = io.StringIO()
    with contextlib.redirect_stdout(out): m['main'](['--only', 'mistral', *more])
    row = json.loads(out.getvalue())['providers'][0]
    return row['state'], [l['used'] for l in row['limits']], row['at']
print(ask('measured', 27, 'first'), ask('unknown', 0, 'second', 660), ask('unknown', 0, 'third', 5 * 3600), ask('unknown', 0, 'fourth', 7 * 3600))
print(ask('measured', 27, 'first', 8 * 3600), ask('sign_in', 0, 'second', 9 * 3600))
print(ask('measured', 27, 'first', 10 * 3600), ask('unknown', 0, 'second', 11 * 3600, None, False))
print(ask('measured', 27, 'first', 12 * 3600), ask('unknown', 0, 'second', 12 * 3600 + 5, None, True, '--fresh'))
print(ask('measured', 27, 'first', 13 * 3600, m['iso'](time.time() + 13 * 3600 + 700)), ask('unknown', 0, 'second', 13 * 3600 + 720))`;
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const out = execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py')],
    { encoding: 'utf8', env: { HOME: home, PATH: process.env.PATH } });
  const kept = "('measured', [27], 'first')";
  assert.deepEqual(out.trim().split('\n'), [
    `${kept} ${kept} ${kept} ('unknown', [], 'fourth')`, `${kept} ('sign_in', [], 'second')`, ...Array(3).fill(`${kept} ('unknown', [], 'second')`)]);
});

test('limits.py explains itself and refuses an option it does not know', () => {
  const run = (...args) => spawnSync('python3', [join(import.meta.dirname, 'limits.py'), ...args], { encoding: 'utf8' });
  assert.match(run('--help').stdout, /--only/);
  assert.equal(run('--help').status, 0);
  for (const args of [['--only'], ['--only', 'nobody'], ['--what']]) {
    const out = run(...args);
    assert.equal(out.status, 1);
    assert.match(out.stderr, /^Usage: /);
    assert.equal(out.stdout, '');
  }
});

test('limits: another Claude profile does not bring back an old measure of Codex', t => {
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const code = "import runpy,sys;m=runpy.run_path(sys.argv[1]);g=m['main'].__globals__;" +
    "g['read_one']=lambda k:{'provider':'OpenAI','client':'codex','state':'measured','limits':[{'name':'Week','used':int(sys.argv[2]),'resets':None}],'at':'x'};m['main'](['--only','openai']+sys.argv[3:])";
  const read = (claude, used, ...more) => JSON.parse(execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py'), String(used), ...more],
    { encoding: 'utf8', env: { HOME: home, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: claude, CODEX_HOME: '/codex' } })).providers[0].limits[0].used;
  assert.equal(read('/a', 94), 94);
  assert.equal(read('/b', 7, '--fresh'), 7);
  assert.equal(read('/a', 50), 7);
});

test('limits: Grok starts no server of another tool, and what it leaves behind may finish, then is closed', t => {
  const code = `
import fcntl, json, os, runpy, subprocess, sys
m = runpy.run_path(sys.argv[1]); home = os.environ['HOME']; os.makedirs(m['EMPTY'], exist_ok=True); os.makedirs(home + '/.grok')
open(home + '/.grok/auth.json', 'w').close()
# Holds a lock while it lives. In a session of its own, deaf to the end of Grok and to a polite stop.
server = '''import fcntl, signal, sys, time
signal.signal(signal.SIGHUP, signal.SIG_IGN); signal.signal(signal.SIGTERM, signal.SIG_IGN)
f = open(sys.argv[1], 'w'); fcntl.flock(f, fcntl.LOCK_EX); print('ready', flush=True); time.sleep(60)'''
update = '''import os, signal, sys, time
def told(*_):
    with open(sys.argv[1], 'w') as f: f.write(str(time.monotonic() - float(sys.argv[2])))
    os._exit(0)
signal.signal(signal.SIGTERM, told); print('ready', flush=True); time.sleep(60)'''
client = '''import json, os, subprocess, sys, time, tty
tty.setraw(0)
p = subprocess.Popen([sys.executable, '-c', SERVER, os.environ['HOME'] + '/left'], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, start_new_session=True)
p.stdout.readline()
json.dump([os.environ.get('GROK_' + x + '_MCPS_ENABLED') for x in ('CLAUDE', 'CURSOR')], open(os.environ['HOME'] + '/seen', 'w'))
print('.' * 500, flush=True)
seen = b''
while not seen.endswith(bytes([13])):
    k = os.read(0, 1); seen += k; os.write(1, k)
# An update that needs a moment: cut, it could leave its work half done. It notes how long it had before it was told to stop.
p = subprocess.Popen([sys.executable, '-c', UPDATE, os.environ['HOME'] + '/told', str(time.monotonic())], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, start_new_session=True)
p.stdout.readline()
print('Weekly limit \\u2502 \\u2588\\u2591 33% \\u2502 Resets: December 30, 01:21', flush=True); os.read(0, 1)'''
path = home + '/grok'
with open(path, 'w', encoding='utf-8') as f: f.write('#!' + sys.executable + '\\n' + client.replace('SERVER', repr(server)).replace('UPDATE', repr(update)))
os.chmod(path, 0o700)
def alive(name):
    try: fcntl.flock(open(home + '/' + name, 'a'), fcntl.LOCK_EX | fcntl.LOCK_NB); return False
    except OSError: return True
near = subprocess.Popen([sys.executable, '-c', server, home + '/near'], stdout=subprocess.PIPE, start_new_session=True); near.stdout.readline()
try:
    m['close']({near.pid: 'the start time of another program'})
    print([l['used'] for l in m['grok'](path)], json.load(open(home + '/seen')), alive('left'), alive('near'), float(open(home + '/told').read()) > 3)
finally: near.kill()`;
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const out = execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py')],
    { encoding: 'utf8', env: { HOME: home, PATH: process.env.PATH, PYTHONIOENCODING: 'utf-8' } });
  assert.equal(out.trim(), "[33] ['false', 'false'] False True True");
});

test('limits: a program that takes the number of another one while Pelote closes them gets no signal', () => {
  const code = `
import runpy, sys, types
close = runpy.run_path(sys.argv[1])['close']; rows = {41: (1, 'a'), 42: (1, 'b')}; told = []; now = [0]
def kill(p, s): told.append(p); rows.pop(41, None); rows[42] = (1, 'another')
def sleep(s): now[0] += s
def clock(): now[0] += .01; return now[0]
close.__globals__.update(programs=lambda: dict(rows), os=types.SimpleNamespace(kill=kill), time=types.SimpleNamespace(time=clock, sleep=sleep))
close({41: 'a', 42: 'b'}); print(told)`;
  assert.equal(execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py')], { encoding: 'utf8' }).trim(), '[41]');
});
