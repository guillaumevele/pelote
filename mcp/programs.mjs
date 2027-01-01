// Finds a program by its name, and starts it apart from the folder where Pelote was started: that folder may hold the project of a stranger.
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, isAbsolute, join, resolve } from 'node:path';

// An empty or relative folder of PATH means the current one. And npx puts the "node_modules/.bin" of the project before everything else.
const folders = (path = process.env.PATH ?? '') => path.split(delimiter).filter(folder => isAbsolute(folder) && !/\/node_modules\/\.bin$/i.test(resolve(folder)));

export const program = (name, path) => folders(path).map(folder => join(folder, name)).find(file => {
  try { accessSync(file, constants.X_OK); return statSync(file).isFile(); } catch { return false; }
});

// The folder and the PATH to start it with: many tools look for Node.js or for others by name too.
// Not the folder of Pelote: npm may clear the copy that npx fetched while "open" still runs.
export const outside = () => ({ cwd: '/', env: { ...process.env, PATH: folders().join(delimiter) } });

// In a line to copy, "cd" comes before every variable: written after one, it would take it for itself.
// What is between quotes is the address of a folder, and stays as it is.
export function homeFirst(line) {
  const rest = line.replace(/\\'|'[^']*'|cd && /g, part => part === 'cd && ' ? '' : part);
  return rest === line ? line : 'cd && ' + rest;
}
