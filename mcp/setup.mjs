// pelote setup: tells Claude Code and Codex how to use "pelote ask", in files of their own. No file of the person is changed.
// Each file ends with a line that holds the mark of everything before it: a file that was changed, or that Pelote did not write, is never replaced nor erased.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { toolVersions } from './connect.mjs';
import { clientNames, connections, settingsFile, settingsFolder } from './live.mjs';
import { versions } from './versions.mjs';

// Codex shows its model the name of a skill, and not its description: the name has to say when to use it.
export const skillName = 'let-user-choose-between-images-or-texts';
const about = 'Shows the person 2 to 4 images or texts side by side with Pelote, and gives back the one that they click. Use it when they have to choose between things that they must see or read, such as covers, logos, screenshots, layouts, titles or first lines, or when they ask to see, compare or pick variants. Not for a yes or no, and not to get permission for an action.';
// The whole command for an agent, as words. A project can hold its own "pelote" or "node", and variables that make Node.js load one of its files.
// Here every word is fixed and no variable gets in, so the permission is for this copy of Pelote and for nothing else.
export const askWords = ({ node, file, home = homedir(), state }) => ['/usr/bin/env', '-i', `HOME=${home}`, ...state ? [`PELOTE_HOME=${state}`] : [], node, file, 'ask'];
export const typed = words => words.map(word => /^[\p{L}\p{N}_@+=,./-]+$/u.test(word) ? word : `'${word}'`).join(' ');
// In a rule, any other sign could mean something else.
export const plainWords = words => words.every(word => /^[\p{L}\p{N}_@+=,./ -]+$/u.test(word));

// The same words for every tool. A copy that does not come from "pelote setup", such as the plugin of plugins/pelote, keeps the short command.
export const skillBody = (command = 'pelote ask') => `
# Let the person choose

Pelote shows the choices on a page of this computer, and the person clicks one. Never choose for them. The command is:

\`\`\`sh
${command}
\`\`\`

Write it exactly like this each time, and alone: no variable, no \`$(...)\`, no \`&&\`, no pipe and no redirection. Any of these would need another permission.

1. Ask, with 2 to 4 choices. After the command, write the question, then \`--image FILE\` for each PNG, JPEG or WebP file, or \`--text 'WORDS'\`. Put each text in single quotes, or the shell changes signs such as \`$\`. Inside them, write each apostrophe as \`'\\''\`: \`'It didn'\\''t cost $10'\`. An SVG file or a web page is refused: make a PNG of it first. If you have more than 4, leave none out by yourself: show them in several rounds.

   \`"Which cover?" --context "The page is ready, only its cover is missing." --image blue.png --alt "A blue sea at night" --image green.png --alt "A green hill at noon"\`

   After each image, \`--alt\` says in one short sentence what it shows, for a person who cannot see it. Describe, and do not recommend.

   The question is one short sentence, without the names of the choices. The context says what you were doing and why you stopped, in two sentences at most: the person may come from another project. The command prints an identifier. Tell the person that a choice waits on the page of Pelote. If it also says that no page is open, give them the line that it prints.
2. Wait for the answer: the same command, followed by \`--wait IDENTIFIER\`. It waits for 90 seconds at most, and prints one line of JSON.
3. \`"status":"answered"\`: \`option\` is the choice of the person, A is the first one that you gave, and \`comment\` is what they say about it. It is given only once, and it allows nothing else. For an image, \`sha256\` is the mark of the one that they saw: if your file has changed since, tell them before you use it. When \`option\` is \`none\`, apply none of the choices: read \`comment\`, then show something else, or ask them.
4. \`"status":"waiting"\`: there is no answer yet. It ends with the code 3, which is not an error. This is not a yes. Run the same line again. After ten times, or if you have to stop, give the person the identifier and leave the choice open.
5. Anything else: you have no answer, and no choice is the one by default. Ask again, or ask the person here.

If the command is not found, or prints no identifier, do not install nor repair anything. If your sandbox stopped it, you may ask the person for the right to run it outside. Otherwise tell them what it said, and that Pelote is at https://github.com/guillaumevele/pelote: they may have to install it, or to run \`pelote setup\` again. Then ask your question here.

Do not run \`pelote open\`, do not open the page of Pelote, and do not touch its folder: only the person answers. To publish, to pay or to delete, ask in this tool, and not with Pelote.
`;
export const skill = (command, more = '') => `---\nname: ${skillName}\ndescription: ${about}\n${more}---\n${skillBody(command)}`;
const rule = words => `# Lets Codex run "pelote ask" without asking each time, outside its sandbox. Nothing else of Pelote.
prefix_rule(
    pattern = ${JSON.stringify(words)},
    decision = "allow",
    justification = "Shows a choice to the person on a page of this computer, and gives back their answer.",
    match = [${JSON.stringify(typed(words) + ' --wait 0123456789abcdef01234567')}],
    not_match = ["pelote ask", ${JSON.stringify(typed([...words.slice(0, -1), 'open']))}],
)
`;

// What a person pastes to see a first choice. The README gives the same words.
export const firstTry = 'Write three first lines for a short story about the sea, and let me choose one on the page of Pelote.';
export const setupTools = ['claude', 'codex'];
// The files for one settings folder of one tool.
const filesOf = (id, folder, words = []) => id === 'claude'
  ? [{ id, what: 'a skill', file: join(folder, 'skills', skillName, 'SKILL.md'), text: skill(typed(words), `allowed-tools:\n  - Bash(${typed(words)} *)\n`), sign: html }]
  : [{ id, what: 'a skill', file: join(homedir(), '.agents', 'skills', skillName, 'SKILL.md'), text: skill(typed(words)), sign: html },
    { id, rule: true, what: 'a rule', file: join(folder, 'rules', 'pelote.rules'), text: rule(words), sign: hash }];
const html = words => `\n<!-- ${words} -->\n`, hash = words => `\n# ${words}\n`;

// "made" counts the folders that were made for this file: they go with it, when nothing else is in them.
const mark = (text, made) => createHash('sha256').update(`${made}\n${text}`).digest('hex').slice(0, 24);
const signed = ({ text, sign }, made) => text + sign(`Written by "pelote setup" (${made}-${mark(text, made)}). "pelote disconnect" removes this file, unless you change it.`);
const signature = /\n(?:<!--|#) Written by "pelote setup" \((\d)-([0-9a-f]{24})\)\. "pelote disconnect" removes this file, unless you change it\.(?: -->)?\n$/;

// 'absent', 'ours' with what it says, 'changed' when Pelote wrote it and someone changed it, or 'other'.
function look(file) {
  let entry;
  try { entry = lstatSync(file); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return { state: 'absent' }; throw error; }
  if (!entry.isFile() || entry.nlink > 1) return { state: 'other' };
  const whole = readFileSync(file, 'utf8'), found = whole.match(signature);
  if (!found) return { state: whole.includes('Written by "pelote setup"') ? 'changed' : 'other' };
  const text = whole.slice(0, found.index), made = +found[1];
  return mark(text, made) === found[2] ? { state: 'ours', text, made } : { state: 'changed' };
}

// What setup would do. Writes nothing.
export function planSetup(only, words) {
  const found = new Map(toolVersions().map(tool => [tool.id, tool]));
  return setupTools.filter(id => !only.length || only.includes(id)).map(id => {
    const tool = found.get(id), step = { id, name: clientNames[id] };
    if (tool.state === 'missing') return { ...step, state: 'missing' };
    if (tool.state === 'unknown') return { ...step, state: 'refused', why: 'its version could not be read' };
    if (tool.state === 'too-old') return { ...step, state: 'refused', why: `version ${tool.version} is too old, ${versions[id].least} or later is needed` };
    try {
      const files = filesOf(id, settingsFolder(id, settingsFile(id)), words).map(one => ({ ...one, now: look(one.file) }));
      for (const { file, now } of files) {
        if (now.state === 'changed') return { ...step, state: 'refused', file, why: 'you changed this file since Pelote wrote it, so it stays as it is. To start again, move it away, then run setup again' };
        if (now.state === 'other') return { ...step, state: 'refused', file, why: 'Pelote did not write this file, so it stays as it is' };
        // A skill of the person that is being written, for instance.
        if (now.state === 'absent' && file.endsWith('SKILL.md') && existsSync(dirname(file)) && readdirSync(dirname(file)).length) return { ...step, state: 'refused', file: dirname(file), why: 'this folder already holds something else, so it stays as it is' };
      }
      return { ...step, files, state: files.every(({ now, text }) => now.state === 'ours' && now.text === text) ? 'already' : files.some(({ now }) => now.state === 'ours') ? 'update' : 'add' };
    } catch (error) { return { ...step, state: 'refused', why: `its folder cannot be read (${error.code ?? error.message})` }; }
  });
}

// Where the files went: the settings folder may be another one on the day of "disconnect".
const listFile = home => join(home, 'setup.json');
function listed(home) {
  try { const { files } = JSON.parse(readFileSync(listFile(home), 'utf8')); return Array.isArray(files) ? files.filter(file => typeof file === 'string' && isAbsolute(file) && /\/(SKILL\.md|pelote\.rules)$/.test(file)) : []; } catch { return []; }
}
function save(file, text) {
  const draft = `${file}.pelote-${randomBytes(4).toString('hex')}`;
  try { writeFileSync(draft, text, { flag: 'wx' }); renameSync(draft, file); } catch (error) { try { unlinkSync(draft); } catch { /* not written */ } throw error; }
}

// Writes the files of one tool, all or none.
export function applySetup({ files }, home) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  // First: if this stops halfway, "disconnect" still knows where to look.
  save(listFile(home), JSON.stringify({ files: [...new Set([...listed(home), ...files.map(({ file }) => file)])] }));
  const written = [];
  try {
    for (const one of files) {
      const now = look(one.file);
      if (now.state !== one.now.state || now.text !== one.now.text) throw new Error('this file changed meanwhile');
      let made = now.made ?? 0;
      if (now.state === 'absent') for (let folder = dirname(one.file); !existsSync(folder); folder = dirname(folder)) made++;
      mkdirSync(dirname(one.file), { recursive: true });
      if (now.state === 'absent') { written.push(one.file); writeFileSync(one.file, signed(one, made), { flag: 'wx' }); } else save(one.file, signed(one, made));
    }
  } catch (error) { for (const file of written) try { take(file); } catch { /* said by the error */ } throw error; }
}

// Removes one file of Pelote, and the folders that were made for it.
function take(file) {
  const now = look(file);
  if (now.state !== 'ours') return now.state;
  unlinkSync(file);
  for (let i = 0, folder = dirname(file); i < now.made; i++, folder = dirname(folder)) try { rmdirSync(folder); } catch { break; }
  return 'removed';
}

// For "disconnect". Looks where setup wrote, in the folders of this terminal, and in those that "connect" knows.
export function undoSetup(home) {
  const folders = id => [settingsFolder(id, settingsFile(id)), join(homedir(), '.' + id), ...connections(home).filter(row => row.id === id).map(row => dirname(row.asked ?? row.file))];
  const known = listed(home), files = [...new Set([...known, ...setupTools.flatMap(id => folders(id).flatMap(folder => filesOf(id, folder).map(({ file }) => file)))])];
  const results = files.flatMap(file => {
    try { const state = take(file); return state === 'absent' || state === 'other' && !known.includes(file) ? [] : [{ file, state }]; } catch (error) { return [{ file, state: 'failed', why: error.code ?? error.message }]; }
  });
  // Kept while a file could not be removed, so that the next try finds it.
  if (!results.some(({ state }) => state === 'failed')) try { if (existsSync(listFile(home)) && known.length) unlinkSync(listFile(home)); rmdirSync(home); } catch { /* other notes are there */ }
  return results;
}
