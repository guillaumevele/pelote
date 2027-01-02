// Finds a program by its name, and starts it apart from the folder where Pelote was started: that folder may hold the project of a stranger.
import { accessSync, constants, existsSync, readlinkSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';

// An empty or relative folder of PATH means the current one. And npx puts the "node_modules/.bin" of the project before everything else.
const folders = (path = process.env.PATH ?? '') => path.split(delimiter).filter(folder => isAbsolute(folder) && !/\/node_modules\/\.bin$/i.test(resolve(folder)));

export const program = (name, path) => folders(path).map(folder => join(folder, name)).find(file => {
  try { accessSync(file, constants.X_OK); return statSync(file).isFile(); } catch { return false; }
});

// Is it in the project of the current folder? An agent can write there, so nothing from there may be allowed for later.
// A project is a folder with .git, or the current one, but never the home itself nor what holds it.
// Every step of the way counts, links too, and folders are compared by their number: a Mac takes "atlas" for "Atlas".
export function inProject(path) {
  const number = one => { try { const { dev, ino } = statSync(one, { bigint: true }); return `${dev} ${ino}`; } catch { /* not there yet */ } };
  const home = new Set();
  let house = homedir();
  try { house = realpathSync(house); } catch { /* not there yet */ }
  for (let at = house; ; at = dirname(at)) { home.add(number(at)); if (at === dirname(at)) break; }
  let root;
  for (let at = realpathSync(process.cwd()); !home.has(number(at)); at = dirname(at)) if (!root || existsSync(join(at, '.git'))) root = number(at);
  const rest = resolve(path).split('/').slice(1);
  for (let at = '/', i = 0; root && rest.length; i++) {
    const next = join(at, rest.shift());
    if (number(next) === root || i > 500) return true;
    try { rest.unshift(...resolve(at, readlinkSync(next)).split('/').slice(1)); at = '/'; } catch { at = next; }
  }
  return false;
}

// The folder and the PATH to start it with: many tools look for Node.js or for others by name too.
// Not the folder of Pelote: npm may clear the copy that npx fetched while "open" still runs.
export const outside = () => ({ cwd: '/', env: { ...process.env, PATH: folders().join(delimiter) } });

// In a line to copy, "cd" comes before every variable: written after one, it would take it for itself.
// What is between quotes is the address of a folder, and stays as it is.
export function homeFirst(line) {
  const rest = line.replace(/\\'|'[^']*'|cd && /g, part => part === 'cd && ' ? '' : part);
  return rest === line ? line : 'cd && ' + rest;
}
