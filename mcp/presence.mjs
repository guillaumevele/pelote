// Which "pelote open" runs, and when a page last asked it something: "pelote ask" says when nobody may see a question.
// An agent can read these notes, so they hold no address and no key: only a time.
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runningNote } from './notify.mjs';

const isNote = /^open-[0-9a-f]{8}\.json$/;
// Written again every five seconds. A number of process would say nothing in a sandbox, where the others cannot be seen.
const every = 5000, alive = 30_000;
// A browser lets a hidden page ask once a minute only.
const recent = 75_000;

// Only what Pelote wrote, even cut in the middle.
function drop(file) {
  try { if (/^(\{"page":(\d+\}?|null\}?|n|nu|nul)?)?$/.test(readFileSync(file, 'utf8'))) unlinkSync(file); } catch { /* gone, or out of reach */ }
}
const notes = home => readdirSync(home).filter(name => isNote.test(name)).map(name => join(home, name));
export function dropPresence(home) { try { notes(home).forEach(drop); } catch { /* no folder */ } }

// For one "pelote open". "home" gives its folder, "used" says whether Pelote may write there: before "connect" and the first question, it writes nothing.
export function presence(home, used) {
  const name = `open-${randomBytes(4).toString('hex')}.json`;
  let page = null, told = null, last = 0, where;
  const leave = () => { if (where) drop(where); where = undefined; last = 0; };
  return {
    asked() { page = Date.now(); },
    beat() {
      try {
        if (!used()) return leave();
        const now = Date.now(), folder = home();
        if (where && now >= last && now - last < every && (page === told || told !== null && page - told < 3000)) return;
        // Left by others that were killed.
        if (!where) for (const file of notes(folder)) if (Math.abs(now - statSync(file).mtimeMs) > 2 * alive) drop(file);
        where = join(folder, name);
        writeFileSync(where, JSON.stringify({ page }), { mode: 0o600 });
        [last, told] = [now, page];
      } catch { /* not readable, or full: then "ask" finds nothing, and says only that */ }
    },
    leave
  };
}

// 'page' when a page asked lately, 'open' when Pelote runs without one, 'unknown' when it cannot be told, or nothing when no Pelote was found.
export function present(home) {
  let found;
  const near = (at, span) => Math.abs(Date.now() - at) < span;
  try {
    for (const file of notes(home)) for (let tries = 0; tries < 3; tries++) try {
      if (!near(statSync(file).mtimeMs, alive)) break;
      const { page } = JSON.parse(readFileSync(file, 'utf8'));
      if (page !== null && near(page, recent)) return 'page';
      found = 'open';
      break;
    } catch (error) {
      if (!(error instanceof SyntaxError)) break;  // It closed meanwhile.
      found ??= 'unknown';
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);  // It was being written.
    }
  } catch (error) { if (error.code !== 'ENOENT') return 'unknown'; }
  // Before these notes, only the Pelote that notifies left one. It says nothing of its page.
  return found ?? (runningNote(home) ? 'unknown' : undefined);
}

// When a page of any Pelote last asked, or 0.
export function lastPage(home) {
  let last = 0;
  try { for (const file of notes(home)) try { last = Math.max(last, JSON.parse(readFileSync(file, 'utf8')).page ?? 0); } catch { /* being written, or gone */ } } catch { /* no folder */ }
  return last;
}
