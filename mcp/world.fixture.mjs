// Shared by live.test.mjs and connect.test.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { liveSnapshot } from './live.mjs';

const cli = join(import.meta.dirname, 'pelote.mjs');

// A made-up home with made-up clients: the real settings are never opened.
export function world(t, { claude = '2.1.358 (Claude Code)', codex = 'codex-cli 0.180.0', vibe, opencode, name = "pelote it's a test-" } = {}) {
  const root = mkdtempSync(join(tmpdir(), name));
  t.after(() => rmSync(root, { recursive: true }));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  for (const [name, version] of Object.entries({ claude, codex, vibe, opencode })) {
    if (!version) continue;
    writeFileSync(join(bin, name), `#!/bin/sh\necho '${version}'\n`);
    chmodSync(join(bin, name), 0o755);
  }
  const env = { PATH: bin + ':/usr/bin:/bin', HOME: root, CLAUDE_CONFIG_DIR: join(root, 'claude'),
    CODEX_HOME: join(root, 'codex'), PELOTE_HOME: join(root, 'state') };
  const project = join(root, 'Atlas');
  mkdirSync(join(project, '.git'), { recursive: true });
  mkdirSync(join(project, 'src'));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { env, encoding: 'utf8' });
  const file = name => ({ claude: join(env.CLAUDE_CONFIG_DIR, 'settings.json'), codex: join(env.CODEX_HOME, 'hooks.json'),
    vibe: join(root, '.vibe', 'hooks.toml'), opencode: join(root, '.config', 'opencode', 'plugins', 'pelote.js') })[name];
  // Runs the very commands that connect wrote, like the client does.
  function fire(name, event, extra = {}, wait = true) {
    const groups = JSON.parse(readFileSync(file(name), 'utf8')).hooks[event] ?? [];
    const input = JSON.stringify({ session_id: 's1', cwd: join(project, 'src'), hook_event_name: event, ...extra });
    for (const group of groups) {
      if (group.matcher && !new RegExp(group.matcher).test(extra.tool_name ?? extra.notification_type)) continue;
      for (const { command } of group.hooks) {
        const out = spawnSync('/bin/sh', ['-c', command], { env, input, encoding: 'utf8' });
        assert.deepEqual([out.status, out.stdout, out.stderr], [0, '', '']);
      }
    }
    if (wait) settle();
  }
  // The hook returns at once and finishes in the background.
  function settle() {
    for (let i = 0; i < 600; i++) {
      if (!readdirSync(join(env.PELOTE_HOME, 'waits')).some(name => /-(open|close)\./.test(name))) return;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
    assert.fail('A hook never finished.');
  }
  return { root, env, run, file, fire, settle, project, state: env.PELOTE_HOME, live: () => liveSnapshot(env.PELOTE_HOME) };
}
