// Finds a program by its name, and starts it apart from the folder where Pelote was started: that folder may hold the project of a stranger.
import { accessSync, constants, existsSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, isAbsolute, join, resolve } from 'node:path';

// An empty or relative folder of PATH means the current one. And npx puts the "node_modules/.bin" of the project before everything else.
const folders = (path = process.env.PATH ?? '') => path.split(delimiter).filter(folder => isAbsolute(folder) && !/\/node_modules\/\.bin$/i.test(resolve(folder)));

export const program = (name, path) => folders(path).map(folder => join(folder, name)).find(file => {
  try { accessSync(file, constants.X_OK); return statSync(file).isFile(); } catch { return false; }
});

// Is it in the project of the current folder? An agent can write there, so nothing from there may be allowed for later.
// Both a link and what it leads to count. A project is a folder with .git, or the current one, but never the home itself nor what holds it.
export function inProject(path) {
  const real = one => { try { return realpathSync(one); } catch { return dirname(one) === one ? one : join(real(dirname(one)), basename(one)); } };
  const within = (one, folder) => one === folder || one.startsWith(folder === '/' ? '/' : folder + '/');
  let here, root;
  try { here = process.cwd(); } catch { return false; }
  const home = real(homedir());
  for (let at = real(here); !within(home, at); at = dirname(at)) if (!root || existsSync(join(at, '.git'))) root = at;
  return root !== undefined && [real(path), join(real(dirname(path)), basename(path))].some(one => within(one, root));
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
