import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { world } from './world.fixture.mjs';

const ask = (session_id) => ({ session_id, tool_name: 'request_user_input', tool_use_id: session_id,
  tool_input: { questions: [{ id: 'cover', question: 'Private cover choice?' }] } });

test('first connection explains how to see a real Codex question and keep watching', t => {
  const w = world(t, { claude: null });
  const result = w.run('connect', '--codex', '--yes');
  assert.equal(result.status, 0);
  assert.match(result.stdout, /waiting --watch\b/);
  assert.match(result.stdout, /\/hooks/);
  assert.match(result.stdout, /\/plan.*request_user_input/);
  assert.doesNotMatch(result.stdout, /AskUserQuestion/);
  assert.match(w.run('waiting').stdout, /Codex has not reported since connect.*\/hooks/);
  w.fire('codex', 'PreToolUse', ask('left'));
  w.fire('codex', 'PreToolUse', ask('right'));
  const two = w.run('waiting').stdout;
  assert.equal(two.match(/Answer a question in Codex/g)?.length, 2);
  assert.doesNotMatch(two, /Private cover|\/plan/);
  w.fire('codex', 'PostToolUse', ask('right'));
  const one = w.run('waiting').stdout;
  assert.equal(one.match(/Answer a question in Codex/g)?.length, 1);
  w.fire('codex', 'PostToolUse', ask('left'));
  assert.match(w.run('waiting').stdout, /Nothing reported\. Last heard: Codex just now/);
});

test('one live wait does not hide the signal from the other tool', t => {
  const w = world(t);
  const result = w.run('connect', '--yes');
  assert.match(result.stdout, /AskUserQuestion/);
  w.fire('claude', 'Stop');
  w.fire('codex', 'PreToolUse', ask('left'));
  const active = w.run('waiting').stdout;
  assert.match(active, /^Needs your answer\n.*Atlas/);
  assert.match(active, /Last heard: Claude Code just now, Codex just now/);
  assert.doesNotMatch(active, /Private cover/);
  assert.equal(w.run('waiting', '--short').stdout.trim(), '1 answer');
  assert.doesNotMatch(w.run('waiting', '--json').stdout, /Last heard|Private cover/);
});

test('a stale profile cannot hide a new signal from another profile of the same tool', t => {
  const w = world(t, { codex: null });
  assert.equal(w.run('connect', '--yes').status, 0);
  w.fire('claude', 'Stop');
  const heard = readdirSync(w.state).find(name => name.startsWith('heard-claude-'));
  const old = new Date(Date.now() - 3 * 3_600_000);
  utimesSync(join(w.state, heard), old, old);
  w.env.CLAUDE_CONFIG_DIR = join(w.root, 'studio');
  assert.equal(w.run('connect', '--yes').status, 0);
  const silent = w.run('waiting').stdout;
  assert.match(silent, /studio \[not heard/);
  assert.match(silent, /Claude Code \(~\/claude\) 3 h ago/);
  w.fire('claude', 'PermissionRequest', { tool_name: 'AskUserQuestion' });
  const live = w.run('waiting').stdout;
  assert.match(live, /^Needs your answer/);
  assert.match(live, /Claude Code \(~\/claude\) 3 h ago/);
  assert.match(live, /Claude Code \(~\/studio\) just now/);
  assert.doesNotMatch(w.run('waiting', '--json').stdout, /studio|~\/claude|Last heard/);
});
