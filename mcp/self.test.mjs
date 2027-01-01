import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { world } from './world.fixture.mjs';

test('an answer leaves out the approval of its own call, and nothing else', async t => {
  const w = world(t);
  assert.equal(w.run('connect', '--yes').status, 0);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, 'server.mjs')], env: w.env }));
  t.after(() => client.close());
  const call = async (name, args = {}) => (await client.callTool({ name, arguments: args })).structuredContent?.projects.map(p => p.agents?.length ?? p.next);
  const waits = join(w.state, 'waits');
  const started = execFileSync('/bin/ps', ['-o', 'lstart=', '-p', String(process.pid)], { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' } }).trim().replace(/\s+/g, ' ');
  // This test stands for the client: it started the server.
  const from = owner => { for (const name of readdirSync(waits)) writeFileSync(join(waits, name), JSON.stringify({ ...JSON.parse(readFileSync(join(waits, name), 'utf8')), ...owner })); };
  const ask = (tool_name, tool_input = {}, extra = {}) => { w.fire('claude', 'PermissionRequest', { tool_name, tool_input, ...extra }); from({ pid: process.pid, started }); };
  const list = 'mcp__pelote__pelote_list_projects', line = 'Approve or refuse an action in Claude Code. If you did, it may still be running.';

  ask(list);
  assert.deepEqual(await call('pelote_list_projects'), []);
  assert.deepEqual(w.live().projects.map(p => p.next), [line]);  // The terminal still shows it.
  assert.deepEqual(await call('pelote_list_projects', { status: 'active' }), [line]);  // Other arguments, another call.
  assert.deepEqual(await call('pelote_usage'), [undefined]);
  const other = execFileSync('/bin/ps', ['-o', 'lstart=', '-p', '1'], { encoding: 'utf8', env: { TZ: 'UTC', LC_ALL: 'C' } }).trim().replace(/\s+/g, ' ');
  from({ pid: 1, started: other });
  assert.deepEqual(await call('pelote_list_projects'), [line]);  // Asked by another client that runs too.
  from({ pid: process.pid, started });

  ask('Bash', { command: 'ls' });
  assert.deepEqual(await call('pelote_list_projects'), [line]);
  ask(list, {}, { agent_id: 'helper' });
  assert.deepEqual(await call('pelote_list_projects'), [line + ' (3 times)']);  // Two look alike: both stay.
  w.fire('claude', 'PostToolUse', { tool_name: list, tool_input: {}, agent_id: 'helper' });
  assert.deepEqual(await call('pelote_list_projects'), [line]);
  assert.ok(!/pelote_|\bls\b/.test(readdirSync(waits).map(name => readFileSync(join(waits, name), 'utf8')).join()));  // Only a fingerprint is kept.
});
