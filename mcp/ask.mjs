// pelote ask: an agent shows 2 to 4 images or texts to a person, and gets back the one that was clicked. Once.
// A folder for each question, in the Pelote folder only. Only the page of "pelote open" writes an answer: no command does.
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, constants, existsSync, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const mark = value => createHash('sha256').update(value).digest('hex');
// The identifier is the right to read the answer. Everything else that Pelote shows or keeps only has this name, made from it.
const nameOf = id => mark(id).slice(0, 24);
const isName = /^[0-9a-f]{24}$/, folderName = /^[0-9a-f]{24}(\.read|\.new-[0-9a-f]{8})?$/, fileName = /^(ask\.json|answer\.json|answer-[0-9a-f]{8}\.new|[1-4])$/;
export const letters = ['A', 'B', 'C', 'D'];
// The person wants none of the choices. Then the answer names no image and no text: there is nothing in it to apply.
const none = 'none';
export const asksFolder = home => join(home, 'asks');

const day = 86_400_000, most = 20, mega = 1_000_000;
const limit = { question: 300, context: 400, text: 2000, lines: 40, alt: 200, comment: 1000, image: 10 * mega, all: 200 * mega, points: 50 * mega };
const old = at => !(Math.abs(Date.now() - at) < day);  // Also when the clock was moved, or is not a date.
const absent = error => ['ENOENT', 'ENOTDIR'].includes(error.code);

// No sign that hides or turns text, or that a terminal obeys. Emoji made of several signs need the two joiners.
const bare = text => text.replace(/(?![\u200c\u200d])[\p{Cf}\p{Cs}]/gu, '').replace(/\t/g, ' ').replace(/ *\p{Cc}+ */gu, ' ');
const line = text => bare(text.replace(/\s+/gu, ' ')).replace(/ +/g, ' ').trim();
const lines = text => text.split(/\r\n|[\n\r\u2028\u2029]/).map(bare).join('\n').trim();
// A text to choose keeps the spaces that begin its lines: in a poem or in code, they may be the whole difference.
const block = text => text.replace(/^[ \t]+/gm, start => start.replace(/\t/g, '    ')).split(/\r\n|[\n\r\u2028\u2029]/).map(one => bare(one).trimEnd()).join('\n').replace(/^\n+|\n+$/g, '');
const size = text => [...text].length;
const refuse = why => Object.assign(new Error(why), { why });

// The words after "ask", or nothing when they do not make sense.
export function parseAsk(words) {
  if (words[0] === '--wait') {
    const [, wait, option, seconds = '90', ...more] = words;
    if (!isName.test(wait ?? '') || more.length || option !== undefined && (option !== '--timeout' || words.length !== 4)) return;
    return /^\d{1,4}$/.test(seconds) && +seconds > 0 && +seconds <= 3600 ? { wait, seconds: +seconds } : undefined;
  }
  const [question = '', ...rest] = words, options = [];
  let context;
  if (question.startsWith('--') || !line(question)) return;
  for (let i = 0; i < rest.length; i += 2) {
    const [kind, value] = [rest[i], rest[i + 1]];
    if (!['--image', '--alt', '--text', '--context'].includes(kind) || !value || !lines(value)) return;
    if (kind === '--alt') {
      // What an image shows, right after it, for a person who cannot see it.
      if (rest[i - 2] !== '--image') return;
      options.at(-1).alt = value;
    } else if (kind !== '--context') options.push({ [kind.slice(2)]: value });
    else if (context === undefined) context = value;
    else return;
  }
  return options.length >= 2 && options.length <= 4 ? { question, context, options } : undefined;
}

// What is wrong in the words that parseAsk refused. Only said: it decides nothing.
export function whyNotAsk(words) {
  const number = 'After --timeout, give a number of seconds, from 1 to 3600.';
  if (words[0] === '--wait') {
    const [, wait, option, seconds, more] = words;
    if (!isName.test(wait ?? '')) return 'After --wait, give the identifier that "ask" printed: 24 characters.';
    return option !== '--timeout' ? `Unknown option for ask --wait: ${option}` : more === undefined ? number : `Unknown option for ask --wait: ${more}`;
  }
  const [question = '', ...rest] = words, seen = [];
  if (question.startsWith('--') || !line(question)) return 'After ask, give the question first, in quotes.';
  for (let i = 0; i < rest.length; i += 2) {
    const [kind, value] = [rest[i], rest[i + 1]];
    if (!['--image', '--alt', '--text', '--context'].includes(kind)) return kind.startsWith('--') ? `Unknown option for ask: ${kind}` : `Not expected here: ${kind}. Put the question, and each text, in quotes.`;
    if (!value || !lines(value)) return `After ${kind}, give ${kind === '--image' ? 'a file' : 'words'}.`;
    if (kind === '--alt' && seen.at(-1) !== '--image') return 'Give --alt right after the --image that it describes, and only once.';
    if (kind === '--context' && seen.includes(kind)) return 'Give --context only once.';
    seen.push(kind);
  }
  return `Give 2 to 4 choices: this line has ${seen.filter(kind => ['--image', '--text'].includes(kind)).length}. Each one is --image FILE or --text WORDS.`;
}

// The type and the size in points, from the first bytes. Never from the name: a page or a drawing with a script is none of these.
export function imageKind(data) {
  const at = (from, text) => data.toString('latin1', from, from + text.length) === text;
  try {
    if (at(0, '\x89PNG\r\n\x1a\n') && at(12, 'IHDR')) {
      let i = 8;
      while (i < data.length && !at(i + 4, 'IDAT') && !at(i + 4, 'acTL')) i += 12 + data.readUInt32BE(i);
      if (i + 12 + data.readUInt32BE(i) > data.length) return;  // Cut short: a download that stopped, or a file still being written.
      return { type: 'image/png', width: data.readUInt32BE(16), height: data.readUInt32BE(20), moves: at(i + 4, 'acTL') };
    }
    if (at(0, 'RIFF') && at(8, 'WEBP')) {
      if (data.readUInt32LE(4) + 8 > data.length) return;
      if (at(12, 'VP8X')) return { type: 'image/webp', width: data.readUIntLE(24, 3) + 1, height: data.readUIntLE(27, 3) + 1, moves: (data[20] & 2) > 0 };
      if (at(12, 'VP8 ')) return { type: 'image/webp', width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
      if (at(12, 'VP8L')) { const bits = data.readUInt32LE(21); return { type: 'image/webp', width: (bits & 0x3fff) + 1, height: (bits >>> 14 & 0x3fff) + 1 }; }
    }
    if (at(0, '\xff\xd8\xff')) for (let i = 2; data[i] === 0xff;) {
      const sign = data[i + 1];
      if (sign === 0xff) { i++; continue; }
      if (sign >= 0xc0 && sign <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(sign)) return { type: 'image/jpeg', width: data.readUInt16BE(i + 7), height: data.readUInt16BE(i + 5) };
      i += 2 + data.readUInt16BE(i + 2);
    }
  } catch { /* cut short */ }
}

// Opened once: what is checked is what is read, whatever happens to the file meanwhile. A pipe is not waited for.
function readImage(path) {
  const name = line(basename(path)) || 'image';
  let file;
  try { file = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK); } catch (error) {
    throw refuse(error.code === 'ELOOP' ? `${name} is a link. Give the file itself` : error.code === 'ENXIO' ? `${name} is not a file` : absent(error) ? `${name} was not found in ${line(dirname(resolve(path)))}. Give the whole address of the file` : ['EACCES', 'EPERM'].includes(error.code) ? `Pelote may not read ${name}. Correct its rights` : `${name} cannot be read (${error.code ?? error.message})`);
  }
  try {
    const { size: length } = fstatSync(file);
    if (!fstatSync(file).isFile()) throw refuse(`${name} is not a file`);
    if (length > limit.image) throw refuse(`${name} is larger than 10 MB`);
    const data = Buffer.alloc(length);
    let read = 0;
    for (let n; read < length && (n = readSync(file, data, read, length - read, read)) > 0;) read += n;
    const kind = read === length && imageKind(data);
    if (!kind || !kind.width || !kind.height) throw refuse(`${name} is not a PNG, JPEG or WebP image`);
    if (kind.moves) throw refuse(`${name} is an animation, and not one image`);
    if (kind.width * kind.height > limit.points) throw refuse(`${name} has more than 50 million points`);
    return { name, data, type: kind.type };
  } finally { closeSync(file); }
}

const words = value => typeof value === 'string' && /\S/.test(value);
const isOption = one => Object.keys(one ?? {}).join() === 'text' ? words(one.text)
  : ['image,type,sha256', 'image,type,sha256,alt'].includes(Object.keys(one ?? {}).join()) && words(one.image) && (one.alt === undefined || words(one.alt)) && ['image/png', 'image/jpeg', 'image/webp'].includes(one.type) && /^[0-9a-f]{64}$/.test(one.sha256);
// What "pelote ask" writes, and nothing else.
const isAsk = note => ['question,project,place,at,options', 'question,context,project,place,at,options'].includes(Object.keys(note ?? {}).join()) && [note.question, note.project, note.context ?? 'none'].every(words) && /^[0-9a-f]{12}$/.test(note.place) &&
  Number.isFinite(Date.parse(note.at)) && Array.isArray(note.options) && note.options.length >= 2 && note.options.length <= 4 && note.options.every(isOption);
// An answer holds what was on the screen: nothing that happens to the question later can change what was chosen.
function isAnswer(note) {
  const { question, option, comment, at, ...chosen } = note ?? {}, kind = Object.keys(chosen).join();
  return words(question) && (letters.includes(option) || option === none) && typeof comment === 'string' && Number.isFinite(Date.parse(at)) && (option === none ? kind === '' : kind === 'text' ? words(chosen.text) : kind === 'image,sha256' && words(chosen.image) && /^[0-9a-f]{64}$/.test(chosen.sha256));
}

// "raw" is what the page was shown, sign by sign: its token is made from it.
function readAsk(folder) {
  const raw = readFileSync(join(folder, 'ask.json'), 'utf8'), note = JSON.parse(raw);
  if (!isAsk(note)) throw new SyntaxError('not a question of Pelote');
  return { ...note, raw };
}
// Nothing when there is no answer. When the folder itself is away, that is an error.
function readAnswer(folder) {
  for (let tries = 1; ; tries++) try {
    const note = JSON.parse(readFileSync(join(folder, 'answer.json'), 'utf8'));
    if (!isAnswer(note)) throw new SyntaxError('not an answer of Pelote');
    return note;
  } catch (error) {
    if (!absent(error)) throw error;
    // An agent that could not print puts the answer back: it was missing for an instant only, so look again.
    if (!readdirSync(folder).includes('answer.json')) return;
    if (tries > 2) throw error;
  }
}

function names(home) {
  try { return readdirSync(asksFolder(home)).filter(name => folderName.test(name)); } catch (error) { if (absent(error)) return []; throw error; }
}

// Every question that waits for a click, the oldest first. "lost" gets the folders that are there and cannot be read.
export function readAsks(home, lost = []) {
  return names(home).filter(name => isName.test(name)).flatMap(name => {
    const folder = join(asksFolder(home), name);
    try {
      if (!lstatSync(folder).isDirectory()) return [];
      // In this order: if an agent takes the answer during the first look, the second one finds no question, and nothing waits any more.
      const answer = readAnswer(folder), ask = readAsk(folder);
      return answer || old(Date.parse(ask.at)) ? [] : [{ name, ...ask }];
    } catch (error) {
      // Read or erased between the two looks, or a folder of the person.
      if (!absent(error)) lost.push(folder);
      return [];
    }
  }).sort((a, b) => a.at.localeCompare(b.at) || (a.name < b.name ? -1 : 1));
}

// Only the files that Pelote wrote. The folder goes too, unless it holds something else.
function erase(folder) {
  try {
    if (!lstatSync(folder).isDirectory()) return;
    let place = folder;
    // Away in one go, then file by file: a question without its answer, for an instant, would take a second click. Stopped here, the rest goes after a day.
    // A folder where the person put something keeps its name.
    if (!basename(folder).includes('.new-') && readdirSync(folder).every(name => fileName.test(name))) try {
      const away = `${folder.replace(/\.read$/, '')}.new-${randomBytes(4).toString('hex')}`;
      renameSync(folder, away);
      place = away;
    } catch (error) { if (absent(error)) return; /* not allowed: what can be erased goes from where it is */ }
    for (const name of readdirSync(place)) if (fileName.test(name)) unlinkSync(join(place, name));
    rmdirSync(place);
  } catch (error) { if (!absent(error) && !['ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error; }
}

// Whether a day has passed since the question, or since its answer. What was stopped halfway, or already read, only has the date of its folder.
// A date to come says that the clock went back, and not that a day has passed: what is there may still be awaited.
function over(folder, span = day) {
  const past = at => Date.now() - at >= span;
  if (isName.test(basename(folder))) try { return past(Date.parse((readAnswer(folder) ?? readAsk(folder)).at)); } catch (error) { if (!absent(error) && !(error instanceof SyntaxError)) return false; }
  return past(statSync(folder).mtimeMs);
}
// A minute after the last click that can be saved: a click of the last second is never swept away.
export function sweepAsks(home) {
  for (const name of names(home)) try { const folder = join(asksFolder(home), name); if (over(folder, day + 60_000)) erase(folder); } catch { /* erased meanwhile, or not readable: said elsewhere */ }
}

// What the page calls a question: its identifier is the right to read the answer, and never goes there.
export const pageName = nameOf;

// Gives the identifier. The images are copied now: what the person sees is what was there at this moment.
// "tell" gets the identifier while the question is not there yet: nobody answers a question whose agent never knew its name.
export function openAsk({ question, context, options }, home, { project, place }, tell = () => {}) {
  const asked = line(question), why = context && line(context);
  if (size(asked) > limit.question) throw refuse('the question is longer than 300 characters');
  if (why && size(why) > limit.context) throw refuse('the context is longer than 400 characters');
  const rows = options.map(({ image, text, alt }) => {
    if (image !== undefined) {
      const shows = alt && line(alt);
      if (shows && size(shows) > limit.alt) throw refuse('the description of an image is longer than 200 characters');
      const { name, data, type } = readImage(image);
      return { data, row: { image: name, type, sha256: mark(data), ...shows && { alt: shows } } };
    }
    const words = block(text);
    if (size(words) > limit.text) throw refuse('a text is longer than 2,000 characters');
    if (words.split('\n').length > limit.lines) throw refuse('a text has more than 40 lines');
    return { row: { text: words } };
  });
  // Most often a mistake of the shell, which turns "$10" and "$20" into "0" twice.
  rows.forEach(({ row }, i) => { const twin = rows.findIndex(one => (one.row.text ?? one.row.sha256) === (row.text ?? row.sha256)); if (twin < i) throw refuse(`choices ${letters[twin]} and ${letters[i]} are the same${row.text === undefined ? '' : '. In a terminal, put each text in single quotes, or signs such as $ are changed. Inside them, an apostrophe is written \'\\\'\''}`); });
  sweepAsks(home);
  const open = readAsks(home);
  if (open.length >= most) throw refuse(`${most} questions are already open. They go away when they are answered, or after a day`);
  let heavy = rows.reduce((sum, { data }) => sum + (data?.length ?? 0), 0);
  for (const name of names(home)) try { for (const file of readdirSync(join(asksFolder(home), name))) heavy += statSync(join(asksFolder(home), name, file)).size; } catch { /* erased meanwhile */ }
  if (heavy > limit.all) throw refuse('the images that wait for an answer or for their agent would take more than 200 MB');
  const id = randomBytes(12).toString('hex'), folder = join(asksFolder(home), nameOf(id)), draft = `${folder}.new-${randomBytes(4).toString('hex')}`;
  try {
    mkdirSync(asksFolder(home), { recursive: true, mode: 0o700 });
    mkdirSync(draft, { mode: 0o700 });
    rows.forEach(({ data }, i) => { if (data) writeFileSync(join(draft, String(i + 1)), data, { mode: 0o600, flag: 'wx' }); });
    writeFileSync(join(draft, 'ask.json'), JSON.stringify({ question: asked, ...why && { context: why }, project, place, at: new Date().toISOString(), options: rows.map(({ row }) => row) }), { mode: 0o600, flag: 'wx' });
    tell(id);
    renameSync(draft, folder);
  } catch (error) { try { erase(draft); } catch { /* after a day */ } throw error; }
  return id;
}

// One image of an open question, if it still is the one that was asked about.
export function askedImage(home, name, number) {
  if (!isName.test(name)) return;
  const folder = join(asksFolder(home), name);
  try {
    const { at, options } = readAsk(folder), one = options[number - 1];
    if (one?.image === undefined || old(Date.parse(at)) || readAnswer(folder)) return;
    const data = readFileSync(join(folder, String(number)));
    return mark(data) === one.sha256 ? { type: one.type, data } : undefined;
  } catch { /* over, or damaged */ }
}

// Called by the page server only, after its own checks. "shown" says whether this very question is the one that the page was given.
// 'saved', 'answered' when another click came first, 'changed', 'over', or 'absent' when there is no such choice.
export function saveAnswer(home, name, { option, comment }, shown) {
  const folder = join(asksFolder(home), name), file = join(folder, `answer-${randomBytes(4).toString('hex')}.new`);
  try {
    const { raw, question, at, options } = readAsk(folder);
    if (old(Date.parse(at))) return 'over';
    if (!shown(raw)) return 'changed';
    const { type, alt, ...chosen } = options[letters.indexOf(option)] ?? {};
    if (option !== none && !Object.keys(chosen).length) return 'absent';
    if (readAnswer(folder)) return 'answered';
    try {
      writeFileSync(file, JSON.stringify({ question, option, ...chosen, comment: lines(comment), at: new Date().toISOString() }), { mode: 0o600, flag: 'wx', flush: true });
      // Whole, and only if there is none: two clicks at the same instant cannot both pass.
      linkSync(file, join(folder, 'answer.json'));
      return 'saved';
    } finally { try { unlinkSync(file); } catch { /* not written, or gone with its folder */ } }
  } catch (error) {
    if (error.code === 'EEXIST') return 'answered';
    if (absent(error)) return 'over';
    throw error;
  }
}
// What a page may send, and nothing around it.
export const isReply = sent => Object.keys(sent ?? {}).sort().join() === 'ask,comment,option,token' && typeof sent.ask === 'string' && isName.test(sent.ask) && typeof sent.token === 'string' &&
  (letters.includes(sent.option) || sent.option === none) && typeof sent.comment === 'string' && size(sent.comment) <= limit.comment;

// The answer, taken by the first one that asks. The others find no folder of that name any more.
// "give" prints it. If nothing of it went out, the answer is put back. If a part did, someone may have read it: then it is never given again.
function take(folder, give) {
  const answer = readAnswer(folder);
  if (!answer || old(Date.parse(answer.at))) return false;
  renameSync(folder, folder + '.read');
  // The empty folder stays for a day: it says "read" to the one that comes after.
  const empty = () => { try { for (const name of readdirSync(folder + '.read')) if (fileName.test(name)) unlinkSync(join(folder + '.read', name)); } catch { /* after a day */ } };
  try { give({ status: 'answered', ...answer }); } catch (error) {
    if (error.partly) { empty(); throw error; }
    renameSync(folder + '.read', folder);
    throw Object.assign(error, { kept: true });
  }
  empty();
  return true;
}

// Gives the status: 'answered', 'waiting' when the time is over, 'already_read', or 'unknown'. A time that is over is never an answer.
export async function waitAnswer(id, home, seconds, give) {
  const folder = join(asksFolder(home), nameOf(id)), end = performance.now() + seconds * 1000;
  for (let damaged = 0, last = false, reading; ;) {
    let late = 'waiting', until = end;
    try {
      if (take(folder, give)) return 'answered';
      if (over(folder)) return 'unknown';
      readAsk(folder);  // There is something to answer.
    } catch (error) {
      if (!absent(error)) throw error;
      names(home);  // A folder that cannot be read is an error, and not an absence.
      // Another reader has it. Until its files are gone, it may still put the answer back: it gets three seconds to end.
      if (existsSync(join(folder + '.read', 'answer.json'))) { late = 'already_read'; until = reading ??= performance.now() + 3000; }
      // Seen once, it may be a folder that is being erased.
      else if (existsSync(folder)) { if (++damaged > 2) throw new SyntaxError('not a question of Pelote'); until = end + 1000; }
      else return existsSync(folder + '.read') ? 'already_read' : 'unknown';
    }
    const left = until - performance.now();
    if (left <= 0) {
      // Another reader may have put the answer back since the first look: never "waiting" without a last one.
      if (late !== 'waiting' || last) return late;
      last = true;
      continue;
    }
    await new Promise(done => setTimeout(done, Math.min(left, 300)));
  }
}

// Takes one question back, with its answer if it has one. Nothing of it stays, not even the folder that says "read".
export function dropAsk(id, home) {
  const folder = join(asksFolder(home), nameOf(id));
  erase(folder);
  erase(folder + '.read');
}

// Erases them all, for disconnect. False when there was none.
export function clearAsks(home) {
  const all = names(home);
  if (!existsSync(asksFolder(home))) return false;
  let stuck;
  for (const name of all) try { erase(join(asksFolder(home), name)); } catch (error) { stuck = error; }
  try { rmdirSync(asksFolder(home)); } catch (error) { if (!['ENOTEMPTY', 'EEXIST'].includes(error.code)) stuck = error; }
  if (stuck) throw stuck;
  return true;
}
