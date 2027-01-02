#!/usr/bin/env node
// pelote open | notify | setup | connect | disconnect | waiting | next | report | ask | add | remove | demo. Needs Node.js only, no package.
import './needs-node.mjs';
import { accessSync, constants, existsSync, readFileSync, readdirSync, realpathSync, statSync, writeSync } from 'node:fs';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { apply, cannot, disconnect, dropTexts, eventsOf, forgetUnread, fromAnotherVersion, givesNoText, installReceiver, lookFor, mute, planAll, stillThere, strangers, tidy, whatFile, whyEdited, lastingNode } from './connect.mjs';
import { homeFirst, inProject, program } from './programs.mjs';
import { addFile, clearLists, removeList } from './lists.mjs';
import { clearAsks, openAsk, pageName, parseAsk, readAsks, waitAnswer, whyNotAsk } from './ask.mjs';
import { present } from './presence.mjs';
import { applySetup, askWords, firstTry, plainWords, planSetup, strangeList, typed, setupTools, undoSetup } from './setup.mjs';
import { clearReports, closeReport, openReport, parseReport, projectHere, whyNotReport } from './report.mjs';
import { askedHome, clientNames, connected, connections, describe, doubt, fit, folderVariable, isConnected, isDone, isUsed, lastHeard, liveSource, newCalls, peloteHome, plain, quote, readWaits, reportsElsewhere, reviews, settingsFile, settingsFolder, shortLine, silentClients } from './live.mjs';

// npx puts its .bin on PATH for one command only. A new terminal needs
// the actual script, even if its own folder has a file called pelote.mjs.
const linked = basename(process.argv[1]) === 'pelote' && basename(dirname(process.argv[1])) !== '.bin';
// Another terminal may find a different npm installation on PATH.
// npm may clear the copy that npx fetched. Without the number, the line would run the newest code, and not the one that the person looked at.
// On npm the package is "pelote-cli", because "pelote" was refused there. The command stays "pelote".
// And npx obeys the folder it starts in: the .npmrc or the node_modules/.bin of a project from a stranger could make it run
// another program. So the line goes to the home folder first.
const version = (() => { try { return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; } catch { /* only this folder was copied */ } })();
const fetched = import.meta.filename.includes('/_npx/') && `cd && npx pelote-cli@${version ?? 'latest'}`;
const anywhere = fetched || `${linked ? quote(process.execPath) : 'node'} ${quote(import.meta.filename)}`;
// The short name, only while the first "pelote" that this terminal would run is this very copy.
function named() {
  for (const folder of (process.env.PATH ?? '').split(delimiter)) {
    const file = join(folder || '.', 'pelote');
    try { accessSync(file, constants.X_OK); return realpathSync(file) === import.meta.filename; } catch { /* not in this folder */ }
  }
  return false;
}
const brief = fetched || linked && named() && 'pelote';
const me = linked && ['--help', '-h', 'help'].includes(process.argv[2]) ? 'pelote' : brief ? brief :
  !linked && dirname(import.meta.filename) === process.cwd() ? 'node pelote.mjs' : anywhere;
// Installed for good, by npm install -g: "setup" gives its address to the agents.
const installed = /\/(lib|global(\/[^/]+)*)\/node_modules\/pelote-cli\/mcp\/pelote\.mjs$/.test(import.meta.filename);
const install = 'npm install -g pelote-cli';
const guide = 'https://github.com/guillaumevele/pelote/tree/main/mcp';

const inFolder = (home, command) => homeFirst(`PELOTE_HOME=${quote(home)} ${me} ${command}`);

// Connects one settings folder again, from any terminal and with the same choice about texts.
// A list that cannot be read is repaired by its owner, or taken out.
const again = ({ id, asked, texts, list }, name = me) => homeFirst((process.env.PELOTE_HOME ? `PELOTE_HOME=${quote(peloteHome())} ` : '') + (list !== undefined ? `${name} remove ${quote(list)}` :
  (asked === settingsFile(id) ? '' : `${folderVariable[id]}=${quote(settingsFolder(id, asked))} `) + `${name} connect --${id}${texts === true ? ' --show-questions' : ''}`));

// Nothing is unheard, so this is no doubt: but what the update corrected is not at work yet. Version 1.2.0 did not note "asked".
const renew = name => { const row = fromAnotherVersion(); return row && again({ ...row, asked: row.asked ?? row.file }, name); };
const updated = () => [renew(me)].filter(Boolean).map(line => `The hooks are those of another version of Pelote. To use this one, run: ${line}`);

const away = ({ name, other }) => `${name} reports to another Pelote folder. Run: ${inFolder(other, 'waiting')}`;

const ids = Object.keys(clientNames);
const listed = (words, last) => words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}` : words[0];
function every(last, of = clientNames) { return listed(ids.map(id => of[id]), last); }

// 80 columns at most. Each command starts a block, and "pelote open --help" shows only its own.
const usage = `Usage: ${me} <command>
With --help after a command: only its own lines.

  open [--no-browser] [--port N] [--no-notify]
      The app, in your browser, with your own sessions of Claude Code and Codex.
      On this computer only. It reads your sessions and changes no settings.
      It saves the choice that you send for "ask", and never answers for you.
      --no-notify     No notification for a new wait that lasts.
  demo --ask [--no-browser]
      Try a real choice between three pictures, on the page.
      The answer comes back here. Nothing of it stays.
  demo
      What the list looks like, with made-up projects.
  setup [--yes] [--claude | --codex]
      Teach Claude Code and Codex to let you choose with "pelote ask".
      Shows each file that it adds, and asks first. It adds no hook.
  connect [--yes] [--show-questions] [${ids.map(id => '--' + id).join(' | ')}]
      Listen to your tools, to see which one waits for you:
      ${every('and')}.
      Shows the change and asks first. With a name, only this one.
      --show-questions  Keep the text of each question too.
  disconnect
      Put the settings back as they were, in every connected folder.
      Takes out what "setup" added, too.
      Erases the reports and questions, and forgets the lists.
  waiting [--watch [--bell] | --short | --json]
      What needs you now.
      --watch   Keep it open.
      --bell    The bell of the terminal rings once for a new wait that lasts
                five seconds, or thirty for an approval of Codex or Mistral
                Vibe: they do not say when you answered.
      --short   One line for a status bar. Empty only when nothing waits and
                every connected tool was heard.
      --json    For a script. Doubts go to standard error.
  next [PANE]
      In tmux, go to the next session that waits. It types nothing.
      If Pelote is not sure which one it is, it shows the choices.
  notify
      Show a made-up notification now, to check that yours can be seen.
  add FILE
      Show the decisions of a pelote.v1 file in the same list.
      For GitHub issues, see
      ${guide}
  remove NAME
      Take that list out. Your file stays.
      If two have the same name, give the address of the file.
  refresh
      Read the imported GitHub issues again: gh asks GitHub now.
      It needs a copy of the code, like the import.
  ask "Which cover?" --image a.png --alt "A blue sea" --image b.png
      For an agent or a script. Prints an identifier.
      2 to 4 choices, side by side on the page of "open":
      --image FILE      A PNG, JPEG or WebP image.
      --alt WORDS       After an --image: what it shows, for a person who
                        cannot see it.
      --text 'WORDS'    Words, in single quotes: the shell changes $ in others.
      --context WORDS   What you were doing, and why you stopped.
  ask --wait IDENTIFIER [--timeout SECONDS]
      The choice that the person sent, as JSON, once. 90 seconds at most
      without --timeout. Ends with 3 when there is no answer yet: that is
      not a yes.
  report --waiting "Which headline?" [--project NAME] [--choice A --choice B]
      For a script, or an agent that Pelote does not hear.
      Prints an identifier.
  report --done IDENTIFIER
      That wait is over.
  --version
      The version of this copy.`;
const helpFor = command => usage.split(/\n(?= {2}\S)/).filter(block => block.startsWith(`  ${command} `) || block.startsWith(`  ${command}\n`)).join('\n');

function ago(at) {
  const minutes = Math.floor((Date.now() - Date.parse(at)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  return minutes < 2880 ? `${Math.floor(minutes / 60)} h ago` : `${Math.floor(minutes / 1440)} days ago`;
}

function view(kinds, bell) {
  try {
    const rows = readWaits();
    const note = bell && connections().some(({ id, asked, file }) => id === 'codex' && reviews(settingsFolder(id, asked ?? file)))
      ? 'No bell for an approval of Codex: its settings give them to its own reviewer.' : undefined;
    return { rows, text: screen(rows, kinds, note) };
  } catch (error) {
    return { text: `Pelote cannot read its notes in ${peloteHome()} (${error.code ?? error.message}), so it does not know what is waiting.` };
  }
}

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, text) => color ? `\x1b[${code}m${text}\x1b[0m` : text;

// Where an imported decision comes from, and how old that is.
const from = ({ list, imported, project, at }) => imported ? `${list === project ? '' : list + ', '}imported ${ago(at)}` : `${list}, ${ago(at)}`;

function listOf(rows, kinds = new Map()) {
  const width = Math.max(0, ...rows.map(r => plain(r.title).length));
  const lines = [];
  for (const [title, code, keep] of [
    ['Needs your answer', '1;35', r => !r.quiet && !['approval', 'list', 'turn'].includes(r.kind)],
    ['Asked you in chat', '1;35', r => !r.quiet && r.kind === 'turn' && r.asks],
    ['Needs an approval', '1;33', r => !r.quiet && r.kind === 'approval'],
    ['No news', '1;90', r => r.quiet],
    ['From your lists', '1;35', r => r.kind === 'list']
  ]) {
    const group = rows.filter(keep);
    if (!group.length) continue;
    lines.push(paint(code, title));
    for (const r of group) {
      const hint = r.terminal ? ` [${r.terminal}]` : '';
      const line = `  ${paint('1', plain(r.title).padEnd(width))}  ${plain(describe(r, true))}  ${paint('90', r.kind === 'list' ? plain(from(r)) : ago(r.at))}${hint}`;
      kinds.set(line, r.quiet ? 'to check' : r.kind === 'list' ? 'from your lists' : 'waiting');
      lines.push(line);
    }
    if (doubt(group)) lines.push(paint('90', '  ' + doubt(group)));
    lines.push('');
  }
  // One line is enough: nothing here waits for an answer, as far as Pelote can tell. The latest first.
  const over = rows.filter(isDone).sort((a, b) => b.at.localeCompare(a.at));
  if (over.length) {
    const seen = new Set(), first = r => { const key = `${r.title}\n${r.place}\n${r.client}`; return !seen.has(key) && seen.add(key); };
    const names = over.filter(first).map(r => `${plain(r.title)} ${ago(r.at)}`);
    const line = `${paint('1;32', 'Turn ended')}  ${names.slice(0, 4).join(', ')}${names.length > 4 ? `, and ${names.length - 4} more` : ''}`;
    kinds.set(line, 'turn ended');
    lines.push(line, '');
  }
  return lines;
}

// One rule: whatever is live comes before the imported lists, so that a small window cuts the lists first.
// "kinds" is filled for fit, and "note" is one more line about what is live.
function screen(rows, kinds = new Map(), note) {
  if (!isUsed()) {
    const there = reportsElsewhere().map(away);
    if (there.length) return there.join('\n');
    const action = linked && !brief ? 'Run pelote connect with this installation' : 'Run';
    return `Pelote is not connected yet. ${action}: ${me} connect`;
  }
  const imported = rows.filter(row => row.kind === 'list'), live = rows.filter(row => row.kind !== 'list');
  const lines = listOf(live, kinds);  // Its own width: a long name in the lists must not make these lines longer.
  // A doubt comes before "Nothing reported", so that a small window never shows only the calm part.
  const doubts = [...silentClients({ command: again }).map(line => paint('90', plain(line))), ...reportsElsewhere().map(away)];
  const seen = new Set();
  for (const row of live) {
    if (row.quiet || isDone(row) || !ids.includes(row.client)) continue;
    const key = JSON.stringify([row.client, row.place, row.terminal]);
    if (seen.has(key)) {
      doubts.unshift('Some waits look alike. Check each request in your tool before answering.');
      break;
    }
    seen.add(key);
  }
  for (const line of doubts) kinds.set(line, 'warning');
  // Keep the other tools' last signals visible even while one is waiting.
  const heard = lastHeard().map(({ name, at }) => `${name} ${ago(at)}`);
  const signals = heard.length ? `Last heard: ${heard.join(', ')}.` : '';
  // An agent whose turn ended waits for nothing: the list still says so.
  const waits = live.filter(row => !isDone(row)), empty = !waits.length && (!imported.length || isConnected());
  if (empty) {
    if (doubts.length) lines.push(...doubts.splice(0), '');
    lines.push(['Nothing reported.', signals].filter(Boolean).join(' '), '');
  }
  if (doubts.length) lines.push(...doubts, '');
  const { yes, no, lists } = connected(undefined, true);
  const status = [
    yes && `Connected: ${yes}.`,
    !empty && signals,
    no && `Not connected: ${no}. If you use ${no.includes(',') ? 'one' : 'it'}, run: ${me} connect`
  ].filter(Boolean).join(' ');
  lines.push(paint('90', plain(status)), ...updated(), ...(note ? [note] : []), '', ...listOf(imported, kinds));
  const twice = name => lists.filter(list => list.name === name).length > 1;
  if (lists.length) lines.push(paint('90', plain(`Lists: ${lists.map(({ name, address, imported, at, lost }) => `${twice(name) ? address : name} (${lost ? 'not read, see above' : (imported ? 'imported ' : '') + ago(at)})`).join(', ')}.`)));
  return lines.join('\n').trimEnd();
}

// Shown before anything is connected. Reads and writes nothing.
function demo() {
  const row = (title, client, kind, minutes, more) => ({ title, client, name: clientNames[client], kind, quiet: false, at: new Date(Date.now() - minutes * 60_000).toISOString(), ...more });
  const live = [
    row('website', 'claude', 'question', 4), row('podcast', 'opencode', 'question', 1, { text: 'Which intro, calm or lively?' }),
    row('choir-app', 'codex', 'turn', 12, { asks: true, text: 'Shall I also update the tests?' }), row('shop', 'claude', 'turn', 3, { asks: false }),
    row('website', 'codex', 'approval', 2), row('garden-app', 'vibe', 'approval', 0), row('newsletter', 'claude', 'question', 185, { quiet: true })
  ];
  const imported = { title: 'studio/site', kind: 'list', quiet: false, text: '#12 Which cover for the launch?', project: 'studio/site', list: 'studio/site', imported: true, at: new Date(Date.now() - 7_200_000).toISOString() };
  // The same order as the real list.
  return ['Made-up projects. Nothing was read or changed on this computer.', '', ...listOf(live), ...listOf([imported]), `To see your own agents: ${me} connect`].join('\n');
}

// Only about the tools of this run.
function chat(steps) {
  const [told, silent] = [['claude', 'codex'], ['vibe', 'opencode']].map(some => steps.filter(step => some.includes(step.id)).map(step => step.name));
  return (told.length ? ` In ${listed(told, 'and')}, a question left in plain chat is noticed when the turn ends.` : '') +
    (silent.length ? ` ${listed(silent, 'and')} ${silent.length > 1 ? 'do' : 'does'} not report a question left in plain chat.` : '');
}

// Nothing is written without a yes, typed in a terminal.
async function agreed() {
  if (!process.stdin.isTTY) { console.log('Nothing was changed. Run it in a terminal to review and confirm.'); return false; }
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question('Go ahead? [y/N] ').catch(() => '');
  prompt.close();
  const yes = /^y(es)?$/i.test(answer.trim());
  if (!yes) console.log('Nothing was changed.');
  return yes;
}

async function connect(options) {
  const [stranger] = strangers();
  if (stranger) {
    console.log(`This file was not written by Pelote, so it is left alone:\n  ${stranger}\nMove it, or choose another folder with PELOTE_HOME.`);
    return 1;
  }
  const steps = planAll(options);
  // Keep the original folder (including a symlink), even in a shell with a different default.
  const path = askedHome(), target = peloteHome();
  const command = homeFirst(`PELOTE_HOME=${quote(path)} PELOTE_EXPECT_HOME=${quote(target)} ${anywhere}`);
  // A folder chosen for this terminal only would be lost with the short name.
  const short = brief && !process.env.PELOTE_HOME;
  const kept = step => stillThere(step) ? ' The hooks from an earlier connect are still there.' : '';
  const off = step => step.off ? '\n  Hooks are turned off in ' + (step.off === 'disableAllHooks' ? 'this file (disableAllHooks)' : `the settings of ${step.name} (${step.off})`) + ', so nothing will be reported.' : '';
  for (const step of steps) {
    if (step.state === 'already') console.log(`${step.name}: already connected.` + off(step));
    if (step.state === 'refused') console.log(`${step.name}: ${kept(step) ? 'not updated' : 'not connected'}, ${step.why}.${kept(step)}\n  ${step.file}`);
    if (step.state === 'add') console.log(step.id === 'opencode' ? `${step.name}: will ${step.again ? 'update' : 'add'} a plugin, ${step.file}\n  ${eventsOf(step.id).join(', ')}`
      : `${step.name}: will ${step.again ? 'update' : 'add'} ${eventsOf(step.id).length} hooks ${step.again ? 'in' : 'to'} ${step.file}\n  ${eventsOf(step.id).join(', ')}` +
      off(step));
  }
  // Not a refusal: most new versions change nothing here. A person should still look once.
  for (const { name, newer } of steps.filter(step => step.newer && ['add', 'already'].includes(step.state))) console.log(`${name} ${newer.found} is newer than ${newer.tried}, the last version tried with Pelote. Ask it a first question, to see that it still reports.`);
  const missing = steps.filter(step => step.state === 'missing');
  if (missing.length) console.log(`Not on your PATH: ${missing.map(step => `${step.name} (\`${step.id}\`)`).join(', ')}.\nIf you use ${missing.length > 1 ? 'one of them' : 'it'}, add its folder to PATH. An alias does not count.`);
  const todo = steps.filter(step => step.state === 'add');
  const quiet = steps.filter(step => step.mute);
  const already = steps.some(step => step.state === 'already');
  if (!todo.length && !quiet.length && !already) {
    if (steps.every(step => step.state === 'missing')) console.log('\nPelote listens to ' + every('and') + ' for now. If you have one of them, ' +
      `make its command work in this terminal and run connect again. For other tools, see ${guide}#write-your-own-snapshot.`);
    return 1;
  }
  if (todo.length || quiet.length) {
    const others = connections().some(row => row.texts === true && !steps.some(step => step.folder === row.folder || step.mute?.includes(row.folder)));
    const textTools = steps.filter(step => ['add', 'already'].includes(step.state) && !givesNoText(step.id));
    const activeTextTools = textTools.filter(step => !step.off);
    const keepsText = options.showQuestions && textTools.length > 0;
    const offerText = !options.yes && !options.showQuestions && activeTextTools.some(step => step.state === 'add' && !step.switched);
    for (const step of [...quiet, ...todo.filter(step => step.switched)]) console.log(options.showQuestions ? `\n${step.name}: Pelote will now keep the text of its questions.`
      : `\n${step.name}: until now Pelote kept the text of its questions. It will stop, unless you add --show-questions.`);
    if (todo.length) console.log(`\nEach hook runs ${peloteHome()}/hook.sh, which notes which tool it was, the project folder name, the time and the kind of wait.` +
      `\n${keepsText ? 'It also keeps the text of a question until you answer it.' : 'By default it keeps no question, command or conversation.' + (others ? ' Another connected settings folder still keeps the text of its questions.' : '')}${chat(todo)}` +
      (offerText ? `\nTo save and show question text from ${listed(activeTextTools.map(step => step.name), 'and')}, rerun this command with --show-questions.` : '') +
      (offerText || options.showQuestions ? textTools.filter(step => step.off).map(step =>
        `\nWith --show-questions, Pelote will save question text from ${step.name} if you turn its hooks back on.`).join('') : '') +
      (options.showQuestions ? steps.filter(step => givesNoText(step.id) && step.state !== 'missing').map(step => ` ${step.name} does not give the text of its questions.`).join('') : '') +
      '\nPelote sends nothing itself. If you added its MCP server to an agent, that agent and its model provider will see these lines, from every connected settings folder.' +
      `\nA full copy of the current settings, with any key written in them, stays in ${peloteHome()} until "${short ? brief : command} disconnect" puts them back. Do not share that folder.\n`);
    if (!options.yes && !await agreed()) return 1;
  }
  let failed = 0;
  // A text that could not be erased is said, and the next run tries again.
  const erased = (step, gone) => {
    if (gone) return;
    failed++;
    console.log(`${step.name}: some question texts could not be erased from ${peloteHome()}. Correct its rights, then run connect again.`);
  };
  for (const step of quiet) try {
    const gone = mute(step);
    console.log(`${step.name}: the text of its questions is no longer kept.`);
    erased(step, gone);
  } catch { erased(step, false); }
  if (!options.showQuestions) for (const step of steps.filter(step => step.state === 'already')) erased(step, dropTexts(peloteHome(), step.id, step.folder));
  if (!todo.length && !already) return 1;
  try { installReceiver(); } catch (error) {
    console.log(`Nothing was connected: Pelote cannot write in ${peloteHome()} (${error.code === 'ENOSPC' ? 'the disk is full' : error.code ?? error.message}).`);
    return 1;
  }
  for (const step of steps.filter(step => step.state === 'already')) forgetUnread(step);
  const done = [];
  for (const step of todo) {
    try { const gone = apply(step, options); done.push(step.id); console.log(`${step.name}: connected.` + (step.copy ? `\n  Its settings from before the earlier connect: ${step.copy}\n  They may hold a key: delete this copy when you no longer need it.` : '')); erased(step, gone); } catch (error) {
      failed++;
      console.log(`${step.name}: ${kept(step) ? 'not updated' : 'not connected'}, ${cannot(error, 'written')}.${kept(step)} Run connect again.\n  ${step.file}`);
    }
  }
  if (!done.length && !already) { tidy(); return 1; }
  const slow = steps.find(step => step.id === 'opencode' && done.includes('opencode'));
  if (slow && !existsSync(join(dirname(dirname(slow.file)), 'node_modules/@opencode-ai/plugin'))) {
    console.log('\nThe next start of OpenCode may show an empty screen for a minute or two: with a first plugin, it downloads a package of its own.');
  }
  const action = linked ? 'Run pelote waiting' : 'See what needs you';
  console.log('\nSessions already open may need a restart. ' + (short
    ? `See what needs you, in your browser:\n  ${brief} open\nOr in a terminal:\n  ${brief} waiting\nAdd --watch to keep that list open.`
    : `${action}, from any folder:\n  ${command} waiting\nKeep the list open with:\n  ${command} waiting --watch`));
  const ready = id => steps.some(step => step.id === id && !step.off &&
    (step.state === 'already' || done.includes(id)));
  if (ready('codex')) {
    console.log('\nCodex reports nothing until you trust the hooks. Review them with /hooks in a new Codex terminal.' +
      '\nTry /plan then ask: Use request_user_input to let me pick Blue or Green.');
  }
  if (ready('claude')) {
    console.log('\nIn Claude Code, try: Use AskUserQuestion to let me pick Blue or Green.');
  }
  if (ready('codex') || ready('claude')) {
    console.log('Look for your project under "Waiting for you" in the browser, or "Needs your answer" in the terminal. Answer in the original tool to clear the line. A question left in plain chat appears there too, when the turn ends.');
  }
  console.log('\nYour agents can read it too: a Pelote MCP server added without options now shows these waits. One started with --snapshot or --demo does not.');
  return failed ? 1 : 0;
}

// Everything is shown before the question: each file, each line, and what it lets an agent do.
async function setup(options) {
  // The agents get the address of this very copy, and may run it without asking: it must last, and be out of the projects where they write.
  if (!installed) {
    console.log(`Your agents need the installed command, and this is ${fetched ? 'the copy of npx, which goes away' : 'another copy'}:\n  ${import.meta.filename}\nNothing was changed. Install it, then run setup from there:\n  ${install}\n  pelote setup\nIf npm is not allowed to write (EACCES), install it in your own folder:\n  ${install} --prefix ~/.local\n  ~/.local/bin/pelote setup`);
    return 1;
  }
  const home = peloteHome(), node = lastingNode(), words = askWords({ node, file: import.meta.filename, state: process.env.PELOTE_HOME && home });
  if (node.includes('/node_modules/') && !node.startsWith(resolve(import.meta.dirname, '../..') + '/')) {
    console.log(`npm installed this Node.js for one folder only, or for npx, so it may change or go away, and nothing was changed:\n  ${node}\nUse the Node.js of your computer, then run setup again.`);
    return 1;
  }
  for (const [what, path] of [['This Node.js', node], ['This Pelote', import.meta.filename], ['The folder of PELOTE_HOME', home]]) if (inProject(path)) {
    console.log(`${what} is in the project of this folder, where an agent can write, so nothing was changed:\n  ${path}\nUse one that is outside your projects, then run setup again.`);
    return 1;
  }
  if (!plainWords(words)) {
    console.log(`An address here holds a sign that could change what a permission means, so nothing was changed:\n  ${words.join('\n  ')}\nYour agents can still use the lines of this guide, and ask you each time:\n  ${guide}#for-your-agents`);
    return 1;
  }
  let strange;
  try { strange = strangeList(home); } catch (error) {
    console.log(`Pelote cannot read its own list, so nothing was changed:\n  ${join(home, 'setup.json')}\n${error.code ?? error.message}. Correct its rights, then run setup again.`);
    return 1;
  }
  if (strange) {
    console.log(`Pelote did not write this file, so it stays as it is, and nothing was changed:\n  ${strange}\nPelote keeps its own list under this name. Set PELOTE_HOME to another folder, then run setup again.`);
    return 1;
  }
  const other = program('pelote');
  if (other && realpathSync(other) !== import.meta.filename) console.log(`Another program answers to the name "pelote" here: ${other}\nYour agents will not use it: they get the whole address of this Pelote.\n`);
  const steps = planSetup(options.only, words, home);
  for (const { name, id, state, why, file } of steps) {
    if (state === 'missing') console.log(`${name}: not on your PATH (\`${id}\`), so it was left out.`);
    if (state === 'refused') console.log(`${name}: not set up, ${why}.${file ? `\n  ${file}` : ''}`);
    if (state === 'already') console.log(`${name}: already set up.`);
  }
  const todo = steps.filter(({ state }) => ['add', 'update'].includes(state));
  const ready = steps.filter(({ state }) => state === 'already');
  if (!todo.length && !ready.length) {
    const missing = steps.filter(({ state }) => state === 'missing').map(({ name }) => name);
    console.log('Nothing was changed.' + (missing.length ? ` If you use ${listed(missing, 'or')}, add its folder to PATH. An alias does not count.` : ''));
    return 1;
  }
  if (todo.length) {
    console.log(`\nTo write, only after your yes:\n${todo.map(({ name, file }) => `  ${name}: ${file}`).join('\n')}\n` +
      (todo.some(({ id }) => id === 'claude') ? '\nClaude Code will run "pelote ask" without asking you, only while it follows this skill.' : '') +
      (todo.some(({ id }) => id === 'codex') ? '\nCodex will ask you each time it runs "pelote ask", which has to write outside\nits sandbox: once to show a choice, once to wait for your answer.' +
        '\nBetter say yes each time: if you choose "don\'t ask again", Codex writes a rule of\nits own. Your shell then starts outside the sandbox without a question, and first\nloads the file that BASH_ENV names, which an agent may have changed. Pelote adds\nno such rule, and "pelote disconnect" does not take it out.' : '') +
      '\n"pelote ask" can show you any image that your account can read.' +
      '\nNo other file of these tools is changed, and no hook is added: to see which agent\nwaits for you, there is "pelote connect".' +
      '\nTo take it all out: pelote disconnect');
    for (const { name, text, state } of todo) console.log(`\nEvery line of the skill to ${state} for ${name}:\n${text.trimEnd().split('\n').map(line => `  | ${line}`.trimEnd()).join('\n')}`);
    console.log('\nEach file also gets a last line, by which "pelote disconnect" knows it.\n');
    if (!options.yes && !await agreed()) return 1;
  }
  let failed = steps.filter(({ state }) => state === 'refused').length;
  for (const step of todo) try { applySetup(step, home); ready.push(step); console.log(`${step.name}: done.`); } catch (error) {
    failed++;
    console.log(`${step.name}: not set up, ${cannot(error, 'written')}. Run setup again, or "pelote disconnect" to take everything out.`);
  }
  if (!ready.length) return 1;
  console.log(`\nTo try it, keep the page open in one terminal:\n  ${brief || anywhere} open\nThen paste this in a new session of ${listed(ready.map(({ name }) => name), 'or')}:\n  ${firstTry}`);
  return failed ? 1 : 0;
}

// Said in one line, without a stack trace. "waiting" has its own words when only the last folder is closed.
const barred = () => {
  let home;
  try { readdirSync(home = peloteHome()); } catch (error) {
    if (['EACCES', 'EPERM'].includes(error.code) && (!home || ['connect', 'setup', 'disconnect'].includes(command))) return `Pelote cannot read its folder, so nothing was changed: ${plain(home ?? askedHome())} (${error.code}).\nCorrect its rights, or those of the folder around it, then try again.`;
  }
};
// With sudo, macOS keeps the home of the person: every file written there would then belong to the administrator.
const borrowed = () => process.getuid?.() === 0 && +process.env.SUDO_UID > 0 && statSync(homedir(), { throwIfNoEntry: false })?.uid > 0;
// JSON leaves some signs as they are, and a terminal obeys them.
// The line that the page offers to copy keeps the folders of this terminal.
const openLine = () => homeFirst(['PELOTE_HOME', ...Object.values(folderVariable)].filter(name => process.env[name]).map(name => `${name}=${quote(resolve(process.env[name]))} `).join('') + (brief || anywhere));
const jsonLine = value => JSON.stringify(value).replace(/[\p{Cc}\p{Cf}]/gu, sign => [...Array(sign.length).keys()].map(i => '\\u' + sign.charCodeAt(i).toString(16).padStart(4, '0')).join(''));
const moved = 'The Pelote folder now points elsewhere. Restore the original folder before using this command.';
const [command, ...rest] = process.argv.slice(2);
const report = command === 'report' ? parseReport(rest) : undefined, asking = command === 'ask' ? parseAsk(rest) : undefined;
const trying = command === 'demo' && rest.includes('--ask'), bar = command === 'waiting' && rest.includes('--short');
// "open" takes one value: the port.
const openPort = command === 'open' && rest.includes('--port') ? rest[rest.indexOf('--port') + 1] ?? '' : undefined;
const goodPort = openPort === undefined || /^\d{1,5}$/.test(openPort) && +openPort < 65_536;
const allowed = { open: goodPort && ['--no-browser', '--no-notify', '--port', openPort], connect: ['--yes', '--show-questions', ...ids.map(id => '--' + id)], waiting: ['--watch', '--bell', '--short', '--json'], disconnect: [], next: rest.length < 2 && rest.every(word => /^%\d+$/.test(word)) && rest, setup: ['--yes', ...setupTools.map(id => '--' + id)], demo: trying && ['--ask', '--no-browser'] || [], notify: [], refresh: [], add: rest.length === 1 && rest, remove: rest.length === 1 && rest, report: report && rest, ask: asking && rest }[command];
// What is wrong in the line that was typed, in words. '' when only the help can answer.
function wrong() {
  const known = ['open', 'setup', 'connect', 'waiting', 'next', 'disconnect', 'demo', 'notify', 'refresh', 'add', 'remove', 'report', 'ask'];
  if (!known.includes(command)) return command === undefined ? '' : plain(`Unknown command: ${command}`);
  if (!goodPort) return 'After --port, give a number from 0 to 65535.';
  if (command === 'next' && !allowed) return 'After next, give a tmux pane such as %5, or nothing.';
  if (!allowed) return plain(command === 'ask' ? whyNotAsk(rest) : command === 'report' ? whyNotReport(rest) : '');
  const other = rest.find(option => !allowed.includes(option));
  if (other !== undefined) return plain(`Unknown option for ${command}: ${other}`);
  if (command === 'waiting' && ['--watch', '--short', '--json'].filter(option => rest.includes(option)).length > 1) return 'Use one of --watch, --short and --json at a time.';
  if (rest.includes('--bell') && !rest.includes('--watch')) return 'Use --bell with --watch.';
}
if (['--help', '-h', 'help'].includes(command) || !report && !asking && rest.some(option => ['--help', '-h'].includes(option))) console.log(helpFor(command) ? `Usage: ${me} ${command}\n\n${helpFor(command)}\n\nFor every command: ${me} --help` : usage);
else if (['--version', '-v'].includes(command) && !rest.length) console.log(version ?? 'unknown: the package.json of Pelote is missing');
else if (wrong() !== undefined) {
  // The cause alone: a page of help after it would push it out of sight.
  console.error(wrong() ? `${wrong()}\n` + (helpFor(command) && !['ask', 'report'].includes(command) ? `For this command: ${me} ${command} --help` : `For every command: ${me} --help`) : usage);
  process.exitCode = 2;
} else if (process.platform === 'win32') {
  console.error('Only macOS and Linux are supported for now.');
  process.exitCode = 1;
} else if (['connect', 'setup', 'disconnect'].includes(command) && borrowed()) {
  console.error('Nothing was changed. Run this without sudo: your settings would belong to the administrator, and your tools could no longer read them.');
  process.exitCode = 1;
} else if ((command !== 'demo' || trying) && barred()) {
  console.error(barred());
  if (bar) console.log('Pelote: cannot read');
  process.exitCode = 1;
} else if (['waiting', 'disconnect'].includes(command) && process.env.PELOTE_EXPECT_HOME && process.env.PELOTE_EXPECT_HOME !== peloteHome()) {
  console.error(moved);
  if (bar) console.log('Pelote: cannot read');
  process.exitCode = 1;
} else if ((command !== 'demo' || trying) && statSync(peloteHome(), { throwIfNoEntry: false })?.isDirectory() === false) {
  console.error(`This is not a folder, so Pelote cannot keep its notes there: ${peloteHome()}\nCorrect ${process.env.PELOTE_HOME ? 'PELOTE_HOME' : 'it'}, then try again.`);
  if (bar) console.log('Pelote: cannot read');  // An empty status bar would look calm.
  process.exitCode = 1;
} else if (command === 'connect') {
  process.exitCode = await connect({ yes: rest.includes('--yes'), showQuestions: rest.includes('--show-questions'),
    only: ids.filter(id => rest.includes('--' + id)) });
} else if (command === 'setup') {
  process.exitCode = await setup({ yes: rest.includes('--yes'), only: setupTools.filter(id => rest.includes('--' + id)) });
} else if (trying) {
  const { demoAsk } = await import('./demo-ask.mjs');
  try { process.exitCode = await demoAsk({ home: peloteHome(), command: openLine(), line: jsonLine, then: !installed ? `${install} && pelote setup` : `${brief || anywhere} setup`, browser: !rest.includes('--no-browser') }); } catch (error) {
    console.error(`The choice could not be shown: ${plain(error.why ?? (error.code === 'ENOENT' && error.path ? `part of Pelote is missing, ${error.path}` : error.code ? `Pelote cannot write in ${peloteHome()} (${error.code})` : error.message))}.`);
    process.exitCode = 1;
  }
  process.exit();
} else if (command === 'demo') console.log(demo());
else if (command === 'open') {
  try {
    const { open } = await import('./open.mjs');
    await open({ browser: !rest.includes('--no-browser'), ...rest.includes('--no-notify') && { notify: false }, port: openPort === undefined ? undefined : +openPort, command: openLine(), update: () => renew(brief || anywhere) });
    // A Pelote folder that cannot be read is said by the page, which is open by now.
    try { for (const line of updated()) console.log(line); } catch { /* said there */ }
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? `The port ${openPort} is already in use. Leave out --port to let Pelote choose.`
      : error.code === 'ENOENT' ? `Part of Pelote is missing, so the app cannot open: ${error.path}` : `Pelote could not open: ${error.message}`);
    process.exitCode = 1;
  }
} else if (command === 'notify') {
  const { example, systemNotifier } = await import('./notify.mjs'), send = systemNotifier();
  if (send && await new Promise(done => send(example, done))) console.log('A made-up notification was sent. Nothing shows? ' + (process.platform === 'darwin'
    ? 'In System Settings, Notifications, allow "Script Editor", and check your Focus.' : 'Check the notification settings of your desktop.'));
  else {
    console.error(send ? 'The notification command of this system failed, so nothing was shown.' : 'No notification can be shown: this computer has no notify-send command.');
    process.exitCode = 1;
  }
} else if (command === 'next') {
  let rows;
  try { rows = readWaits(); } catch { /* view says why */ }
  const { moved, said } = rows ? (await import('./next.mjs')).next(rows, { asked: rest[0], go: pane => homeFirst(`${process.env.PELOTE_HOME ? `PELOTE_HOME=${quote(peloteHome())} ` : ''}${me} next ${pane}`), ago }) : {};
  if (!moved) { console.log(said ?? view().text); process.exitCode = 1; }
} else if (command === 'add') {
  try {
    const { name, file, count } = addFile(rest[0], peloteHome());
    console.log(plain(`Added: ${name}, ${count === 1 ? '1 decision' : `${count} decisions`} now. Pelote reads this file each time and never changes it.`) + `\n  ${plain(file)}`);
  } catch (error) {
    console.error(`Nothing was added: ${plain(error.why ?? `Pelote cannot write in ${peloteHome()} (${error.code ?? error.message})`)}.`);
    process.exitCode = 1;
  }
} else if (command === 'refresh') {
  let all;
  // The only command that needs the packages, like the import itself.
  try { all = (await import('./refresh.mjs')).refresh(peloteHome()); } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    console.error('Nothing was refreshed: ' + (existsSync(join(import.meta.dirname, 'package-lock.json')) ? `run "npm ci --ignore-scripts" in ${import.meta.dirname} first.`
      : `this command needs a copy of the code. See ${guide}#your-other-decisions-in-the-same-list.`));
    process.exitCode = 1;
  }
  let none = true;
  for (const { name, count, at, why } of all ?? []) {
    none = false;
    if (!why) { console.log(plain(`${name}: ${count === 1 ? '1 decision' : `${count} decisions`}.`)); continue; }
    console.error(plain(`${name}: not refreshed, the import from ${at ? ago(at) : 'before'} is kept. ${why}`));
    process.exitCode = 1;
  }
  if (all && none) console.log(`No imported issues to refresh. To import some, see ${guide}#import-github-issues.`);
} else if (command === 'remove') {
  try {
    const found = removeList(rest[0], peloteHome());
    if (found.length === 1) console.log(plain(`Removed: ${rest[0]}.`));
    else {
      console.error(found.length ? `${found.length} lists match, so nothing was removed. Choose one:` + found.map(list => '\n  ' + plain(again({ list: list.address }))).join('') : 'No list has this name. "waiting" shows the names.');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`Pelote cannot write in ${peloteHome()} (${error.code ?? error.message}).`);
    process.exitCode = 1;
  }
} else if (command === 'report') {
  try {
    if (report.done === undefined) console.log(openReport(report, peloteHome()));
    else if (!closeReport(report.done, peloteHome())) {
      console.error('No open report has this identifier.');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`Pelote could not note this in ${peloteHome()} (${error.code ?? error.message}).`);
    process.exitCode = 1;
  }
} else if (command === 'ask') {
  const home = peloteHome(), same = words => homeFirst(`${process.env.PELOTE_HOME ? `PELOTE_HOME=${quote(home)} ` : ''}${me} ${words}`), 
    // Started as setup told an agent, without any variable: only the same words are allowed again.
    again = id => process.env.PATH === undefined ? `${typed(askWords({ node: process.argv0, file: process.argv[1], state: process.env.PELOTE_HOME }))} --wait ${id}` : same(`ask --wait ${id}`);
  // What is known of the page, on standard error only. The agent that reads this must not open the page: it would hold the address, and could answer.
  const unseen = { none: `No running Pelote was found, so nobody may see this question. Ask the person to run this in a terminal, and do not run it yourself: ${same('open')}`,
    open: 'Pelote runs, but no page asked it anything for a minute: it may be closed. Ask the person to open the address that "pelote open" printed in its terminal.' };
  const look = () => unseen[present(home) ?? 'none'];
  // Written at once and whole: the answer is given only when it really went out.
  const give = note => print(jsonLine(note));
  const print = line => {
    const text = Buffer.from(line + '\n');
    for (let sent = 0, tries = 0; sent < text.length;) try { sent += writeSync(1, text, sent); } catch (error) {
      if (error.code !== 'EAGAIN' || ++tries > 200) throw Object.assign(error, { partly: sent > 0 });
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  };
  try {
    if (asking.wait) {
      // After the first look: an answer that is there already needs no page.
      let told;
      const late = setTimeout(() => { told = look(); if (told) console.error(told); }, 200);
      const status = await waitAnswer(asking.wait, home, asking.seconds, give).finally(() => clearTimeout(late));
      if (status !== 'answered') give({ status });
      process.exitCode = { answered: 0, waiting: 3, already_read: 4, unknown: 4 }[status];
      if (status === 'waiting') console.error(`No answer yet. This is not a yes. To go on waiting, run: ${again(asking.wait)}`);
      // The page shows no question dated more than a day from now, on either side.
      if (status === 'waiting' && !readAsks(home).some(({ name }) => name === pageName(asking.wait))) console.error('The page does not show this question now: the clock of this computer may have gone back. Ask the person to check the date, or ask again.');
      const now = status === 'waiting' ? look() : told;
      if (now !== told) console.error(now ?? 'A page of Pelote is open now.');
      if (status === 'already_read') console.error('An agent already read this answer, and it is given only once. It may have been stopped before it showed it: if you do not have the answer, ask again.');
      if (status === 'unknown') console.error('No question has this identifier. It may be over: a question stays for a day. If you set PELOTE_HOME to ask, set it the same way to wait. This is not a yes.');
    } else {
      const first = !isUsed(home), id = openAsk(asking, home, projectHere(), id => { try { print(id); } catch (error) { throw Object.assign(error, { untold: true }); } });
      console.error(`The person answers on the page of "pelote open". To read the answer, run: ${again(id)}`);
      const old = (await import('./notify.mjs')).earlier(home);
      // Before its first question, a Pelote that runs wrote nothing. It does within a second.
      for (let i = 0; first && present(home) === undefined && i < 16; i++) await new Promise(done => setTimeout(done, 100));
      const why = look();
      if (why) console.error(why);
      if (old) console.error(`A Pelote of an earlier version still runs (process ${old}), and its page does not show choices. Ask the person to close it, and to start "pelote open" again.`);
    }
  } catch (error) {
    console.error(error.why ? plain(`Nothing was asked: ${error.why}.`) : error.untold ? `Nothing was asked: its identifier could not be printed (${error.code ?? error.message}).` : error.kept ? `The answer could not be printed (${error.code ?? error.message}). It is still there: run the same command again.`
      : error.partly ? `The answer was cut while it was printed (${error.code ?? error.message}), and it is given only once. Ask again.`
      : asking.wait ? `Pelote cannot read its questions in ${home} (${error.code ?? 'damaged'}). This is not a yes.`
        : `Nothing was asked: Pelote cannot write in ${home} (${error.code === 'ENOSPC' ? 'the disk is full' : error.code ?? error.message}).`);
    process.exitCode = 1;
  }
} else if (command === 'disconnect') {
  const home = process.env.PELOTE_EXPECT_HOME || peloteHome();
  let asks = false;
  try { asks = clearAsks(home); if (asks) console.log('Questions: erased.'); } catch {
    asks = true;
    process.exitCode = 1;
    console.log(`Questions: some could not be erased from ${peloteHome()}. Correct its rights, then run disconnect again.`);
  }
  let reports = false;
  try { reports = clearReports(home); if (reports) console.log('Reports: erased.'); } catch {
    reports = true;
    process.exitCode = 1;
    console.log(`Reports: some could not be erased from ${peloteHome()}. Correct its rights, then run disconnect again.`);
  }
  let lists = false;
  try { lists = clearLists(home); if (lists) console.log('Lists: forgotten. Your own files stay.'); } catch {
    lists = true;
    process.exitCode = 1;
    console.log(`Lists: some could not be removed from ${peloteHome()}. Correct its rights, then run disconnect again.`);
  }
  // Before the hooks: the notes of "connect" say which folders to look in.
  const added = undoSetup(home);
  for (const { file, state, why } of added) console.log({ removed: 'Setup: removed.', missing: 'Setup: this file is not there any more. If you moved its folder, delete it in the new place.', elsewhere: 'Setup: another Pelote folder uses this file now, so it was left there.',
    strange: 'Setup: Pelote did not write this list, or it is damaged, so it was left there. If you ran setup, run it again with another PELOTE_HOME, or delete its skill yourself.', changed: 'Setup: you changed this file, so it was left there. Delete it if you no longer want it.', other: 'Setup: this file is not the one of Pelote any more, so it was left there.', failed: `Setup: this file could not be removed (${why}). Correct its rights, then run disconnect again.` }[state] + `\n  ${file}`);
  if (added.some(({ state }) => !['removed', 'missing', 'elsewhere'].includes(state))) process.exitCode = 1;
  const results = disconnect(home);
  if (!results.length && !added.length && !reports && !lists && !asks) console.log(`Pelote was not connected. It looked here:\n  ${[...ids.map(settingsFile), peloteHome()].join('\n  ')}\nIf you set ${ids.map(id => folderVariable[id]).join(', ')} or PELOTE_HOME for connect, set them again, then run disconnect.`);
  for (const { id, name, file, state, copy, left, other } of results) console.log(`${name}: ` + {
    restored: 'settings back as they were', untouched: 'Pelote is not in this file', cleaned: id === 'opencode' ? 'Pelote removed. This file was its plugin, so all of it was deleted' : 'Pelote removed, everything else kept',
    replaced: `this file has no hook of Pelote any more, so it was left alone. If the one that was connected moved, run disconnect again with ${folderVariable[id]} set to its new folder`,
    lost: `file not found, so Pelote forgot it. If it moved, run disconnect again with ${folderVariable[id]} set to its new folder`,
    changed: 'this file changed meanwhile, so nothing was removed. Run disconnect again',
    linked: 'nothing was changed, because this file has a second name (a hard link) that would keep the hooks. Remove one of the two, then run disconnect again',
    locked: 'nothing was changed, because this file or its folder cannot be written. Correct its rights, or make room on the disk if it is full, then run disconnect again',
    elsewhere: `these settings report to another Pelote folder, so they were left as they are. To disconnect them, run:\n  ${other && inFolder(other, 'disconnect')}`,
    damaged: 'this note of Pelote cannot be read, so it was left there. It may hold your settings from before connect',
    edited: `nothing was changed, because ${whyEdited}, then run disconnect again`,
    failed: `nothing was changed, because this file is not ${id && whatFile(id)}. ` + ({ vibe: 'Take out the entries whose name starts with "pelote-"', opencode: 'Delete it if it is not yours' }[id] ??
      lookFor) + ', then run disconnect again'
  }[state] + `${state === 'elsewhere' ? '' : '.'}\n  ${file}` + (copy ? `\n  Your settings from before connect: ${copy}` + (['lost', 'replaced'].includes(state) ? '\n  They may hold a key: delete this copy when you no longer need it' : '') : '') +
    (left ? `\n  The notes of Pelote could not be removed from ${peloteHome()}. Correct its rights, then run disconnect again` : ''));
  const clients = results.filter(({ state }) => ['restored', 'cleaned', 'untouched', 'lost', 'replaced'].includes(state)).map(({ name }) => name);
  if (new Set(clients).size < clients.length) console.log('\nPelote left several settings folders. To listen again, run connect once for each, with ' + every('or', folderVariable) + ' set to it.');
  console.log(`\nIf you added the Pelote MCP server to a client, remove it there too. See ${guide}#taking-it-out.`);
  if (results.some(r => r.left || ['elsewhere', 'failed', 'edited', 'lost', 'replaced', 'changed', 'linked', 'locked'].includes(r.state))) process.exitCode = 1;
} else if (rest.includes('--json')) {
  try {
    console.log(jsonLine(liveSource()));
    for (const line of silentClients()) console.error(line);
  // The words are those of the MCP server, which knows no installed command.
  } catch (error) { console.error(error.message.replaceAll('node pelote.mjs', () => me)); process.exitCode = 1; }
} else if (rest.includes('--short')) {
  // A status bar shows standard output only: an empty line would look calm.
  let line = 'Pelote: cannot read';
  try { line = shortLine(); } catch { process.exitCode = 1; }
  if (line) console.log(line);
} else if (rest.includes('--watch')) {
  const watched = process.env.PELOTE_EXPECT_HOME || peloteHome();
  const bell = rest.includes('--bell') && process.stdout.isTTY;
  const title = text => process.stdout.write(`\x1b]0;${text}\x1b\\`);
  let last, seen, count;
  process.stdout.on('error', () => process.exit(0));  // The reader closed the pipe.
  const draw = () => {
    if (watched !== peloteHome()) {
      clearInterval(timer);
      process.stdout.off('resize', resize);
      if (bell) title('');
      process.stdout.write('\x1b[2J\x1b[H' + moved + '\n');
      process.exitCode = 1;
      return;
    }
    const kinds = new Map(), { rows, text } = view(kinds, bell);
    const now = fit(text, process.stdout.rows, process.stdout.columns, kinds);
    if (now !== last) process.stdout.write('\x1b[2J\x1b[H' + now + '\n');
    last = now;
    if (!bell || !rows) return;
    const open = rows.filter(row => !row.quiet && row.kind !== 'list' && !isDone(row)).length;
    if (open !== count) title(open ? `(${open}) Pelote` : 'Pelote');
    count = open;
    const next = newCalls(rows, seen);
    seen = new Map([...seen ?? [], ...next.seen]);  // A note that cannot be read for a moment must not ring twice.
    if (next.calls) process.stdout.write('\x07');
  };
  if (bell) for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { title(''); process.exit(0); });
  const resize = () => { last = undefined; draw(); };
  const timer = setInterval(draw, 1000);
  process.stdout.on('resize', resize);
  draw();
} else console.log(view().text);
