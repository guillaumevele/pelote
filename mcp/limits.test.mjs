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
  const client = await open(async () => sample);
  const all = await client.callTool({ name: 'pelote_limits', arguments: {} });
  assert.deepEqual(all.structuredContent, sample);
  const one = await client.callTool({ name: 'pelote_limits', arguments: { provider: 'Grok' } });
  assert.deepEqual(one.structuredContent.providers, [sample.providers[1]]);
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
