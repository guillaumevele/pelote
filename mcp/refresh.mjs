// Reads the imported repositories again, only when a person runs "pelote refresh".
// gh asks GitHub with its own sign-in. Pelote reads what it prints, and never sees a token.
import { spawnSync } from 'node:child_process';
import { importIssues } from './from-issues.mjs';
import { addImport, imports } from './lists.mjs';
import { outside, program } from './programs.mjs';

// Only what the list shows: the open issues that wait for a decision.
export const query = repository => ['issue', 'list', '--repo', repository, '--label', 'needs-decision', '--state', 'open', '--limit', '1000', '--json', 'number,title,state,stateReason,labels'];

// One result for each. A failure leaves the import before, with its date.
export function* refresh(home) {
  for (const { name, status, at } of imports(home)) {
    const failed = why => ({ name, at, why });
    if (!/^[\w.-]+\/[\w.-]+$/.test(name) || name.startsWith('-')) { yield failed('This is not the name of a repository: import it again yourself'); continue; }
    const gh = program('gh'), { cwd, env } = outside();
    if (!gh) { yield failed('gh is not on your PATH'); continue; }
    const { error, status: code, stdout, stderr } = spawnSync(gh, query(name), { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000, maxBuffer: 20_000_000,
      env: { ...env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' } });
    if (error) yield failed(error.code === 'ETIMEDOUT' ? 'gh gave no answer in a minute' : `gh did not run (${error.code})`);
    else if (code !== 0) yield failed('gh: ' + (stderr.trim().split('\n')[0].slice(0, 200) || 'no reason given'));
    else {
      let data;
      try { data = importIssues(stdout, name, status); } catch { yield failed('Its answer cannot be used'); continue; }
      try { yield { name, count: addImport(name, data, home, status) }; } catch (error) { yield failed(`Pelote cannot write in ${home} (${error.code ?? error.message})`); }
    }
  }
}
