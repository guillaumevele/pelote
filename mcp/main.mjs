import { realpathSync } from 'node:fs';

// Was this file started by hand? Works on every Node.js version, unlike import.meta.main.
export function isMain(file) {
  try { return realpathSync(process.argv[1]) === realpathSync(file); } catch { return false; }
}
