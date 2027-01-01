// pelote report: any script or agent says that it waits for a person, and says when that ends.
// One small file per report, in the Pelote folder only. Nothing goes back to the one that asked.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { eraseNotes } from './lists.mjs';
import { isReport, reportsFolder } from './live.mjs';

const short = value => createHash('sha256').update(value).digest('hex').slice(0, 12);
const own = /^[0-9a-f]{12}\.json(\.new)?$/;
// Another file of the person may have such a name.
const mine = file => { try { return isReport(JSON.parse(readFileSync(file, 'utf8'))); } catch (error) { if (error instanceof SyntaxError) return false; throw error; } };
const day = 86_400_000, most = 500;

// One line without control characters, and never half an emoji.
function clean(text, longest) {
  const letters = [...text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ').trim()];
  return letters.length > longest ? letters.slice(0, longest - 1).join('') + '…' : letters.join('');
}

function projectRoot(cwd) {
  try { cwd = realpathSync(cwd); } catch { /* deleted meanwhile */ }
  for (let dir = cwd; dir !== dirname(dir); dir = dirname(dir)) if (existsSync(join(dir, '.git'))) return dir;
  return cwd;
}

// The words after "report", or nothing when they do not make sense.
export function parseReport(words) {
  const asked = { choices: [] };
  for (let i = 0; i < words.length; i += 2) {
    const [option, value] = [words[i], words[i + 1]];
    if (value === undefined) return;
    if (option === '--choice') asked.choices.push(value);
    else if (['--waiting', '--project', '--done'].includes(option) && !(option.slice(2) in asked)) asked[option.slice(2)] = value;
    else return;
  }
  const { waiting, done, project, choices } = asked;
  if (done !== undefined) return waiting === undefined && project === undefined && !choices.length ? { done } : undefined;
  const texts = [waiting, ...choices, ...project === undefined ? [] : [project]];
  if (texts.some(text => !text || !clean(text, 200))) return;
  return { waiting, project, choices };
}

// What is wrong in the words that parseReport refused. Only said: it decides nothing.
export function whyNotReport(words) {
  const first = 'After report, give --waiting with what is asked, or --done with an identifier.', seen = [];
  for (let i = 0; i < words.length; i += 2) {
    const [option, value] = [words[i], words[i + 1]];
    if (!['--waiting', '--project', '--done', '--choice'].includes(option)) return option.startsWith('--') ? `Unknown option for report: ${option}` : seen.length ? `Not expected here: ${option}. Put each text in quotes.` : first;
    if (!value || option !== '--done' && !clean(value, 200)) return `After ${option}, give ${option === '--done' ? 'the identifier that "report" printed' : 'words'}.`;
    if (option !== '--choice' && seen.includes(option)) return `Give ${option} only once.`;
    seen.push(option);
  }
  return seen.includes('--done') ? 'Use --done alone, with one identifier.' : first;
}

// The project of this folder, and its place next to the waits that Claude Code and Codex have in it.
export function projectHere(cwd = process.cwd()) {
  const root = projectRoot(cwd);
  return { project: basename(root).trim() || 'Computer', place: short(root) };
}

export function openReport({ waiting, project, choices }, home, cwd = process.cwd()) {
  const folder = reportsFolder(home), { project: here, place: root } = projectHere(cwd);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  let open = 0;
  for (const name of readdirSync(folder).filter(name => own.test(name))) {
    // Forgotten by a script that was killed.
    try { if (!mine(join(folder, name))) continue; if (Date.now() - statSync(join(folder, name)).mtimeMs > day) unlinkSync(join(folder, name)); else open++; } catch { /* closed meanwhile, or not readable */ }
  }
  if (open >= most) throw new Error(`${most} reports are already open. Close them with --done, or erase them all with disconnect.`);
  // The name of the folder you are in means its project, or two folders of that name would become one.
  const chosen = project === undefined ? here : clean(project, 80), name = chosen === basename(cwd) ? here : chosen;
  const id = randomBytes(6).toString('hex'), file = join(folder, id + '.json');
  const text = clean(waiting, 200) + (choices.length ? ` (${clean(choices.map(choice => clean(choice, 60)).join(' / '), 200)})` : '');
  // The name of this folder joins the waits that Claude Code and Codex have in it.
  const place = name === here ? root : short('report\n' + name);
  writeFileSync(file + '.new', JSON.stringify({ project: name, place, at: new Date().toISOString(), text }), { mode: 0o600, flag: 'wx' });
  renameSync(file + '.new', file);
  return id;
}

// False when nothing was open under this identifier.
export function closeReport(id, home) {
  if (!/^[0-9a-f]{12}$/.test(id)) return false;
  const file = join(reportsFolder(home), id + '.json');
  try { if (!mine(file)) return false; unlinkSync(file); return true; } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return false; throw error; }
}

// Erases them all, for disconnect. False when there was none.
export const clearReports = home => existsSync(reportsFolder(home)) && eraseNotes(reportsFolder(home), isReport, '{"project":"');
