// Made-up sessions, in the shape that Claude Code and Codex write. Nothing here comes from a real conversation.
import { appendFileSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const secret = 'SECRET-WORDS-OF-A-CONVERSATION';
const minute = 60_000;
const save = (file, rows, at) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, rows.map(row => typeof row === 'string' ? row : JSON.stringify(row)).join('\n') + '\n');
  if (at) utimesSync(file, at / 1000, at / 1000);
  return file;
};
const iso = at => new Date(at).toISOString();
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

// "times" are the dates of the events, from the first to the last. "end": true when the turn is over.
export function claudeSession(home, cwd, times, { end = true, id = uuid(), under } = {}) {
  const common = { isSidechain: Boolean(under), sessionId: id, cwd, version: '2.0.0', gitBranch: secret };
  const rows = [{ type: 'custom-title', customTitle: secret, sessionId: id }, { type: 'last-prompt', lastPrompt: secret, sessionId: id }];
  times.forEach((at, i) => {
    const last = i === times.length - 1, person = i === 0;
    rows.push({ parentUuid: null, ...common, type: person ? 'user' : 'assistant', timestamp: iso(at), uuid: uuid(),
      message: person ? { role: 'user', content: secret } : { role: 'assistant', stop_reason: last && end ? 'end_turn' : 'tool_use', content: [{ type: 'text', text: secret }] } });
  });
  const slug = cwd.replace(/[^a-zA-Z0-9]/g, '-');
  const file = under ? join(home, 'projects', slug, under, 'subagents', `agent-${id}.jsonl`) : join(home, 'projects', slug, id + '.jsonl');
  return { id, file: save(file, rows, times.at(-1)) };
}

export function codexSession(home, cwd, times, { end = true, id = uuid(), parent, long = 0 } = {}) {
  const at = times[0], day = iso(at).slice(0, 10).split('-');
  const rows = [{ timestamp: iso(at), type: 'session_meta', payload: { session_id: parent ?? id, id, timestamp: iso(at), cwd, originator: 'codex', source: parent ? { subagent: { thread_spawn: {} } } : 'cli', base_instructions: { text: secret + 'x'.repeat(long) } } }];
  rows.push({ timestamp: iso(at), type: 'event_msg', payload: { type: 'task_started' } });
  for (const one of times.slice(1)) rows.push({ timestamp: iso(one), type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: secret }] } });
  if (end) rows.push({ timestamp: iso(times.at(-1)), type: 'event_msg', payload: { type: 'task_complete', last_agent_message: secret } }, { timestamp: iso(times.at(-1)), type: 'event_msg', payload: { type: 'token_count' } });
  return { id, file: save(join(home, 'sessions', ...day, `rollout-${iso(at).slice(0, 19).replaceAll(':', '-')}-${id}.jsonl`), rows, times.at(-1)) };
}

// The lines that Claude Code writes when it runs a command itself: no turn starts. "notice" is absent from older versions.
export function localCommand(file, cwd, at, { name = 'model', notice = true, out = 'user' } = {}) {
  const line = { parentUuid: null, isSidechain: false, cwd, timestamp: iso(at) }, said = `<local-command-stdout>${secret}</local-command-stdout>`;
  if (notice) add(file, { ...line, type: 'user', isMeta: true, message: { role: 'user', content: `<local-command-caveat>${secret}</local-command-caveat>` } });
  add(file, { ...line, type: 'user', message: { role: 'user', content: `<command-name>/${name}</command-name>\n<command-message>${name}</command-message>` } });
  if (out === 'user') add(file, { ...line, type: 'user', message: { role: 'user', content: said } });
  if (out === 'system') add(file, { ...line, type: 'system', subtype: 'local_command', content: said });
}

export const add = (file, row) => appendFileSync(file, (typeof row === 'string' ? row : JSON.stringify(row)) + '\n');
// Events each "step" minutes, from "from" minutes ago to "to" minutes ago.
export const spread = (from, to, step = 1, now = Date.now()) => {
  const list = [];
  for (let ago = from; ago > to; ago -= step) list.push(now - ago * minute);
  return [...list, now - to * minute];
};
