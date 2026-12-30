import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inspectClients, verify } from './diagnostic.mjs';
import { world } from './world.fixture.mjs';

const script = join(import.meta.dirname, 'server.mjs');
const launch = { command: 'node', args: [script] };
const marker = 'SECRET_FICTIF_TIERS';

test('the shipped server answers on the demo, contract and handoff included', async () => {
  assert.deepEqual(await verify(), { state: 'verified', tools: 5, handoff: true, contract: true });
});

test('the Codex list is filtered, a foreign command never becomes a connection', () => {
  const cases = [
    [[], 'unconfigured'],
    [[{ enabled: true, transport: { type: 'stdio', ...launch } }], 'configured'],
    [[{ enabled: false, transport: launch }], 'disabled'],
    // The launch line given in the guide, then forms it never gives.
    [[{ transport: { command: 'node', args: [script, '--snapshot', marker, '--repo', marker] } }], 'configured'],
    [[{ transport: { command: 'node', args: [script, '--live'] } }], 'configured'],
    [[{ transport: { command: 'node', args: [script, '--live', '--demo'] } }], 'different'],
    [[{ transport: { command: 'node', args: [script, '--snapshot'] } }], 'different'],
    [[{ transport: { command: 'node', args: [script, '--snapshot', '--repo'] } }], 'different'],
    [[{ transport: { command: 'node', args: [script, '--other', marker] } }], 'different'],
    [[{ transport: { command: 'node', args: ['/ailleurs/server.mjs'] } }], 'different'],
    [[{ transport: { command: 'sh', args: [script] } }], 'different'],
    [[{ transport: launch }, { transport: launch }], 'unknown']
  ];
  for (const [rows, expected] of cases) {
    const clients = inspectClients({ bins: { codex: 'codex' },
      codexList: () => JSON.stringify([{ name: marker }, ...rows.map(r => ({ ...r, name: 'pelote' }))]) });
    assert.deepEqual(clients, [
      { id: 'codex', state: expected }, { id: 'claude', state: 'missing' },
      { id: 'vibe', state: 'missing' }, { id: 'gemini', state: 'missing' }
    ]);
  }
});

test('isolated macOS home, dedicated MCP settings and failures without private output',
  { skip: process.platform !== 'darwin' }, t => {
    const home = mkdtempSync(join(import.meta.dirname, '.diagnostic-'));
    const files = new Set();
    const dirs = new Set();
    function write(name, value) {
      const file = join(home, name);
      for (let dir = dirname(file); dir !== home; dir = dirname(dir)) dirs.add(dir);
      mkdirSync(dirname(file), { recursive: true });
      files.add(file);
      writeFileSync(file, value);
      return file;
    }
    t.after(() => {
      for (const file of files) unlinkSync(file);
      for (const dir of [...dirs].sort((a, b) => b.length - a.length)) rmdirSync(dir);
      rmdirSync(home);
    });
    const bins = { codex: 'codex', claude: 'claude', vibe: 'vibe',
      gemini: write('@google/gemini-cli/index.js', '') };
    const states = () => inspectClients({ home, bins, codexList: () => { throw new Error(marker); } });
    const json = row => JSON.stringify({ mcpServers: { [marker]: { command: marker }, pelote: row } });
    write('.claude.json', json({ ...launch, env: { KEY: marker } }));
    write('.gemini/settings.json', json({ ...launch, disabled: true }));
    write('.vibe/config.toml', '[[mcp_servers]]\nname="pelote"\ntransport="stdio"\ncommand="node"\nargs=' +
      '[\n' + JSON.stringify(script) + ',\n]\n');
    const clients = states();
    assert.deepEqual(clients.map(c => c.state), ['unknown', 'configured', 'configured', 'disabled']);
    assert.ok(!JSON.stringify(clients).includes(marker));
    write('.claude.json', json({ ...launch, args: ['server.mjs'] }));
    write('.gemini/settings.json', json(undefined));
    write('.vibe/config.toml', 'enable_mcp=false\n');
    assert.deepEqual(states().map(c => c.state), ['unknown', 'different', 'disabled', 'unconfigured']);
    for (const [source, expected] of [
      ['{}', 'unconfigured'], ['{"mcpServers":{}}', 'unconfigured'],
      [JSON.stringify({ unrelated: marker }), 'unconfigured'],
      ['{', 'unknown'], ['[]', 'unknown'], ['{"unrelated":1,}', 'unknown'],
      ['{"mcpServers":[]}', 'unknown'], ['{"mcpServers":null}', 'unknown']
    ]) {
      write('.claude.json', source);
      write('.gemini/settings.json', source);
      const observed = states().filter(c => ['claude', 'gemini'].includes(c.id));
      assert.deepEqual(observed.map(c => c.state), [expected, expected]);
    }
    // CLAUDE_CONFIG_DIR: that folder is read, not the home directory.
    write('.claude.json', json(undefined));
    write('second/.claude.json', json(launch));
    const claude = claudeDir => inspectClients({ home, claudeDir, bins, codexList: () => '[]' })[1].state;
    assert.equal(claude(), 'unconfigured');
    assert.equal(claude(join(home, 'second')), 'configured');
    write('.claude.json', '{');
    write('.vibe/config.toml', '[invalid');
    bins.gemini = script;
    assert.ok(states().every(c => c.state === 'unknown'));
  });

test('the server added through a linked folder is the same server', t => {
  const link = join(world(t).root, 'mcp');
  symlinkSync(import.meta.dirname, link);
  const [codex] = inspectClients({ bins: { codex: 'codex' },
    codexList: () => JSON.stringify([{ name: 'pelote', transport: { command: 'node', args: [join(link, 'server.mjs')] } }]) });
  assert.deepEqual(codex, { id: 'codex', state: 'configured' });
});
