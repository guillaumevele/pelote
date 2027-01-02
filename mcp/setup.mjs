// pelote setup: tells Claude Code and Codex how to use "pelote ask", in files of their own. No file of the person is changed.
// Each file ends with a line that holds the mark of everything before it: a file that was changed, or that Pelote did not write, is never replaced nor erased.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { toolVersions } from './connect.mjs';
import { canonical } from './lists.mjs';
import { clientNames, connections, settingsFile, settingsFolder } from './live.mjs';
import { versions } from './versions.mjs';

// Codex shows its model the name of a skill, and not its description: the name has to say when to use it.
export const skillName = 'let-user-choose-between-images-or-texts';
const about = 'Shows the person 2 to 4 images or texts side by side with Pelote, and gives back the one that they click. Use it when they have to choose between things that they must see or read, such as covers, logos, screenshots, layouts, titles or first lines, or when they ask to see, compare or pick variants. Not for a yes or no, and not to get permission for an action.';
// The whole command for an agent, as words. A project can hold its own "pelote" or "node", and variables that make Node.js load one of its files.
// Here every word is fixed and no variable gets in, so the permission is for this copy of Pelote and for nothing else.
export const askWords = ({ node, file, home = homedir(), state }) => ['/usr/bin/env', '-i', `HOME=${home}`, ...state ? [`PELOTE_HOME=${state}`] : [], node, file, 'ask'];
export const typed = words => words.map(word => /^[\p{L}\p{N}_@+=,./-]+$/u.test(word) ? word : `'${word}'`).join(' ');
// In a permission, any other sign could mean something else.
export const plainWords = words => words.every(word => /^[\p{L}\p{N}_@+=,./ -]+$/u.test(word));

// The same words for every tool. A copy that does not come from "pelote setup", such as the plugin of plugins/pelote, keeps the short command.
export const skillBody = (command = 'pelote ask') => `
# Let the person choose

Pelote shows the choices on a page of this computer, and the person clicks one. Never choose for them. The command is:

\`\`\`sh
${command}
\`\`\`

Write it exactly like this each time, and alone: no variable, no \`$(...)\`, no \`&&\`, no pipe and no redirection. Any of these would need another permission. In a sandbox, the command has to write outside: ask the person at once for the right to run it there.

1. Ask, with 2 to 4 choices. After the command, write the question, then \`--image FILE\` for each PNG, JPEG or WebP file, or \`--text 'WORDS'\`. Put each text in single quotes, or the shell changes signs such as \`$\`. Inside them, write each apostrophe as \`'\\''\`: \`'It didn'\\''t cost $10'\`. An SVG file or a web page is refused: make a PNG of it first. If you have more than 4, leave none out by yourself: show them in several rounds.

   \`"Which cover?" --context "The page is ready, only its cover is missing." --image blue.png --alt "A blue sea at night" --image green.png --alt "A green hill at noon"\`

   After each image, \`--alt\` says in one short sentence what it shows, for a person who cannot see it. Look at the image first: the name of its file is no description. If you cannot see it, leave \`--alt\` out. Describe, and do not recommend.

   The question is one short sentence, without the names of the choices. The context says what you were doing and why you stopped, in two sentences at most: the person may come from another project. The command prints an identifier. Tell the person that a choice waits on the page of Pelote. If it also says that no page is open, give them the line that it prints.
2. Wait for the answer: the same command, followed by \`--wait IDENTIFIER\`. It waits for 90 seconds at most, and prints one line of JSON.

   In a sandbox that asks the person for each command, as in Codex, add \`--timeout 3600\` and run it once only. Your tool then gives you a session that still runs: read that session again, with an empty input, until the JSON comes. Do not start the command a second time while it runs: the person would have to allow it again.
3. \`"status":"answered"\`: \`option\` is the choice of the person, A is the first one that you gave, and \`comment\` is what they say about it. It is given only once, and it allows nothing else. For an image, \`sha256\` is the mark of the one that they saw: if your file has changed since, tell them before you use it. When \`option\` is \`none\`, apply none of the choices: read \`comment\`, then show something else, or ask them.
4. \`"status":"waiting"\`: there is no answer yet. It ends with the code 3, which is not an error. This is not a yes. Run the same line again. After ten times, or one hour, or if you have to stop, give the person the identifier and leave the choice open.
5. Anything else: you have no answer, and no choice is the one by default. Ask again, or ask the person here.

If the command is not found, or prints no identifier, do not install nor repair anything. Tell the person what it said, and that Pelote is at https://github.com/guillaumevele/pelote: they may have to install it, or to run its setup again. Then ask your question here.

Do not run \`pelote open\`, do not open the page of Pelote, and do not touch its folder: only the person answers. To publish, to pay or to delete, ask in this tool, and not with Pelote.
`;
export const skill = (command, more = '') => `---\nname: ${skillName}\ndescription: ${about}\n${more}---\n${skillBody(command)}`;
// What a person pastes to see a first choice. The README gives the same words.
export const firstTry = 'Write three first lines for a short story about the sea, and let me choose one on the page of Pelote.';
export const setupTools = ['claude', 'codex'];
// The file for one settings folder of one tool. Codex gets no rule: with one, each "pelote ask" would start a shell outside the sandbox without a question, and that shell first loads the file of BASH_ENV, which an agent may be able to change.
// The real address: a link on the way may lead elsewhere on the day of "disconnect".
const fileOf = (id, folder) => join(canonical(join(id === 'claude' ? folder : join(homedir(), '.agents'), 'skills')), skillName, 'SKILL.md');
const textOf = (id, words) => skill(typed(words), id === 'claude' ? `allowed-tools:\n  - Bash(${typed(words)} *)\n` : '');

// "made" counts the folders that were made for this file: they go with it, when nothing else is in them.
const mark = (text, made) => createHash('sha256').update(`${made}\n${text}`).digest('hex').slice(0, 24);
const signed = (text, made) => `${text}\n<!-- Written by "pelote setup" (${made}-${mark(text, made)}). "pelote disconnect" removes this file, unless you change it. -->\n`;
const signature = /\n<!-- Written by "pelote setup" \((\d{1,4})-([0-9a-f]{24})\)\. "pelote disconnect" removes this file, unless you change it\. -->\n$/;

// What a write that was killed may leave beside a file of Pelote: a draft, whole or not.
const head = `---\nname: ${skillName}\n`, listHead = '{"files":["/';
function draftsOf(file, start = head) {
  let names;
  try { names = readdirSync(dirname(file)); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return []; throw error; }
  return names.filter(name => name.startsWith(basename(file)) && /^\.pelote-[0-9a-f]{8}$/.test(name.slice(basename(file).length))).map(name => join(dirname(file), name)).filter(draft => {
    if (!lstatSync(draft).isFile()) return false;
    const text = readFileSync(draft, 'utf8');
    return text.startsWith(start) || start.startsWith(text);
  });
}
// A file that was cut, when the computer stopped. Only for a place where Pelote wrote.
const cutShort = (file, text) => lstatSync(file).isFile() && text.startsWith(readFileSync(file, 'utf8'));

// 'absent', 'ours' with what it says, 'changed' when Pelote wrote it and someone changed it, or 'other'.
function look(file) {
  let entry;
  try { entry = lstatSync(file); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return { state: 'absent' }; throw error; }
  // A second name could be a file of the person. Our own draft has one for an instant.
  const names = () => 1 + draftsOf(file).filter(draft => lstatSync(draft).ino === entry.ino).length;
  if (!entry.isFile() || entry.nlink > 1 && entry.nlink > names()) return { state: 'other' };
  const whole = readFileSync(file, 'utf8'), found = whole.match(signature);
  if (!found) return { state: whole.includes('Written by "pelote setup"') ? 'changed' : 'other' };
  const text = whole.slice(0, found.index), made = +found[1];
  return mark(text, made) === found[2] ? { state: 'ours', text, made } : { state: 'changed' };
}

// What setup would do. Writes nothing.
export function planSetup(only, words, home) {
  const known = listed(home) ?? [];
  const found = new Map(toolVersions().map(tool => [tool.id, tool]));
  return setupTools.filter(id => !only.length || only.includes(id)).map(id => {
    const tool = found.get(id), step = { id, name: clientNames[id] };
    if (tool.state === 'missing') return { ...step, state: 'missing' };
    if (tool.state === 'unknown') return { ...step, state: 'refused', why: 'its version could not be read' };
    if (tool.state === 'too-old') return { ...step, state: 'refused', why: `version ${tool.version} is too old, ${versions[id].least} or later is needed` };
    try {
      const file = fileOf(id, settingsFolder(id, settingsFile(id))), text = textOf(id, words), folder = dirname(file), refused = (why, where = file) => ({ ...step, state: 'refused', file: where, why });
      if (lstatSync(folder, { throwIfNoEntry: false })?.isSymbolicLink()) return refused('this folder is a link that Pelote did not make, so it stays as it is', folder);
      let now = look(file);
      if (now.state === 'other' && known.includes(file) && cutShort(file, text)) now = { state: 'cut' };
      if (now.state === 'changed') return refused('you changed this file since Pelote wrote it, so it stays as it is. To start again, move it away, then run setup again');
      if (now.state === 'other') return refused('Pelote did not write this file, so it stays as it is');
      // A skill of the person that is being written, for instance.
      if (now.state === 'absent' && existsSync(folder) && readdirSync(folder).length > draftsOf(file).length) return refused('this folder already holds something else, so it stays as it is', folder);
      return { ...step, file, text, now, state: now.state === 'absent' ? 'add' : now.text === text ? 'already' : 'update' };
    } catch (error) { return { ...step, state: 'refused', why: `its folder cannot be read (${error.code ?? error.message})` }; }
  });
}

// Where the files went: the settings folder may be another one on the day of "disconnect".
const listFile = home => join(home, 'setup.json');
// undefined when Pelote did not write this file: PELOTE_HOME may be a folder of the person.
function listed(home) {
  const file = listFile(home), entry = lstatSync(file, { throwIfNoEntry: false });
  if (!entry) return [];
  if (!entry.isFile() || entry.nlink > 1) return;
  let note;
  try { note = JSON.parse(readFileSync(file, 'utf8')); } catch (error) { if (error instanceof SyntaxError) return; throw error; }
  if (Object.keys(note ?? {}).join() === 'files' && Array.isArray(note.files) && note.files.length && note.files.every(file => typeof file === 'string' && isAbsolute(file) && file.endsWith(`/${skillName}/SKILL.md`))) return note.files;
}
export const strangeList = home => listed(home) ? undefined : listFile(home);

// A draft first: a stop never leaves half a file under the real name. A new file never takes the place of one that came meanwhile.
function save(file, text, fresh) {
  const draft = `${file}.pelote-${randomBytes(4).toString('hex')}`;
  try {
    writeFileSync(draft, text, { flag: 'wx', flush: true });
    if (!fresh) return renameSync(draft, file);
    try { linkSync(draft, file); } catch (error) {
      if (error.code === 'EEXIST') throw new Error('this file changed meanwhile');
      // Some disks know no second name.
      return renameSync(draft, file);
    }
    unlinkSync(draft);
  } catch (error) { try { unlinkSync(draft); } catch { /* not written */ } throw error; }
}
const saveList = (home, files) => files.length ? save(listFile(home), JSON.stringify({ files })) : unlinkSync(listFile(home));
// Only those that were made for a file, and only while they are empty.
function dropFolders(file, made) {
  for (let i = 0, folder = dirname(file); i < made; i++, folder = dirname(folder)) try { rmdirSync(folder); } catch { break; }
}

// Writes the file of one tool: whole, or not at all.
export function applySetup({ file, text, now }, home) {
  const known = listed(home);
  if (!known) throw new Error(`Pelote did not write ${listFile(home)}`);
  mkdirSync(home, { recursive: true, mode: 0o700 });
  // First: if this stops halfway, "disconnect" still knows where to look.
  saveList(home, [...new Set([...known, file])]);
  let made = 0;
  try {
    const found = look(file);
    if (now.state === 'cut' ? found.state !== 'other' || !cutShort(file, text) : found.state !== now.state || found.text !== now.text) throw new Error('this file changed meanwhile');
    const drafts = draftsOf(file);
    if (found.state === 'absent') for (let folder = dirname(file); !existsSync(folder); folder = dirname(folder)) made++;
    mkdirSync(dirname(file), { recursive: true });
    for (const draft of drafts) unlinkSync(draft);
    save(file, signed(text, found.made ?? Math.max(made, drafts.length || now.state === 'cut' ? 1 : 0)), found.state === 'absent');
  } catch (error) {
    dropFolders(file, made);
    if (!known.includes(file)) try { saveList(home, known); } catch { /* "disconnect" finds it again */ }
    throw error;
  }
}

// Removes one file of Pelote, and the folders that were made for it.
function take(file, known) {
  const drafts = draftsOf(file);
  for (const draft of drafts) unlinkSync(draft);
  let now = look(file);
  // Cut in its first lines: what follows cannot tell who wrote it.
  if (known && now.state === 'other' && cutShort(file, head)) now = { state: 'ours', made: 1 };
  if (now.state === 'absent' && drafts.length) { dropFolders(file, 1); return 'removed'; }
  if (now.state !== 'ours') return now.state;
  unlinkSync(file);
  dropFolders(file, now.made);
  return 'removed';
}

// The Pelote folder that a skill answers to. When another one wrote it since, its own "disconnect" takes it out.
function elsewhere(file, home) {
  const { text } = look(file);
  if (text === undefined) return false;
  const [, quoted, bare] = text.match(/ (?:'PELOTE_HOME=([^']+)'|PELOTE_HOME=(\S+)) /) ?? [];
  try { const other = canonical(quoted ?? bare ?? join(homedir(), '.pelote')); return other !== home && Boolean(listed(other)?.includes(file)); } catch { return false; }
}

// For "disconnect". Looks where setup wrote, in the folders of this terminal, and in those that "connect" knows.
export function undoSetup(home) {
  const folders = id => [settingsFolder(id, settingsFile(id)), join(homedir(), '.' + id), ...connections(home).filter(row => row.id === id).map(row => dirname(row.asked ?? row.file))];
  const results = [];
  let known = [];
  const failed = (file, error) => ({ file, state: 'failed', why: error.code ?? error.message });
  try { known = listed(home); } catch (error) { results.push(failed(listFile(home), error)); }
  if (!known) { known = []; results.push({ file: listFile(home), state: 'strange' }); }
  const places = setupTools.flatMap(id => folders(id).flatMap(folder => { try { return [fileOf(id, folder)]; } catch { return []; } }));
  for (const file of new Set([...known, ...places])) {
    const mine = known.includes(file);
    try {
      const state = elsewhere(file, home) ? 'elsewhere' : take(file, mine);
      if (mine || ['removed', 'changed'].includes(state)) results.push({ file, state: state === 'absent' ? 'missing' : state });
    } catch (error) { results.push(failed(file, error)); }
  }
  // Kept while a file could not be removed, so that the next try finds it.
  const left = results.filter(({ file, state }) => state === 'failed' && known.includes(file)).map(({ file }) => file);
  try {
    if (known.length) saveList(home, left);
    for (const draft of draftsOf(listFile(home), listHead)) unlinkSync(draft);
  } catch (error) { results.push(failed(listFile(home), error)); }
  try { rmdirSync(home); } catch { /* other notes are there */ }
  return results;
}
