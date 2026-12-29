import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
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

test('limits: an empty computer reports missing clients', () => {
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  const python = execFileSync('/usr/bin/which', ['python3'], { encoding: 'utf8' }).trim();
  const code = "import runpy,sys;m=runpy.run_path(sys.argv[1]);m['main'].__globals__['PATH']='/nowhere';m['main'](['--fresh'])";
  const out = execFileSync(python, ['-B', '-c', code, join(import.meta.dirname, 'limits.py')],
    { encoding: 'utf8', env: { HOME: home, PATH: '/usr/bin:/bin' } });
  const { providers } = decodeLimits(JSON.parse(out));
  assert.equal(providers.length, 5);
  assert.ok(providers.every(p => p.state === 'missing' && !p.limits.length));
});

test('limits: two accounts never share a measure', () => {
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  const code = "import runpy,sys;m=runpy.run_path(sys.argv[1]);g=m['main'].__globals__;" +
    "g['read_one']=lambda k:{'provider':'Claude','client':'claude','state':'measured','limits':[{'name':'Week','used':int(sys.argv[2]),'resets':None}],'at':'x'};m['main'](['--only','claude'])";
  const read = (account, used) => JSON.parse(execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py'), String(used)],
    { encoding: 'utf8', env: { HOME: home, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: account } })).providers[0].limits[0].used;
  assert.equal(read('/a', 10), 10);
  assert.equal(read('/b', 20), 20);
  assert.equal(read('/a', 99), 10); // still in the cache of the first account
});

test('limits: a terminal client answers, and a dialog it did not expect gives nothing', () => {
  const code = `
import os, runpy, stat, sys, tempfile
m = runpy.run_path(sys.argv[1]); os.makedirs(m['EMPTY'], exist_ok=True)
def client(body):
    path = os.path.join(tempfile.mkdtemp(), 'client')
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
print(found and found[1], m['screen']([dialog], '/usage', r'(\\d+)% used'))`;
  const home = mkdtempSync(join(tmpdir(), 'pelote-'));
  const out = execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py')],
    { encoding: 'utf8', env: { HOME: home, PATH: process.env.PATH } });
  assert.equal(out.trim(), '42 None');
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
print(read('Current session: 62.5% used\\n' + week), read('Current session: 62% left\\n' + week))
def grok(line):
    import re
    g['screen'] = lambda argv, command, pattern: re.search(pattern, 'Weekly limit │ ██░░ ' + line + ' │ Resets: December 30, 01:21', re.S)
    g['os'].path.exists = lambda path: True
    return [l['used'] for l in m['grok']('grok')]
print(grok('33%'), grok('73% left'))`;
  const out = execFileSync('python3', ['-B', '-c', code, join(import.meta.dirname, 'limits.py')], { encoding: 'utf8' });
  assert.equal(out.trim(), "[('5 hours', 62), ('Week', 8)] unknown\n[33] []");
});
