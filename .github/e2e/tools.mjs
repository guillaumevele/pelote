// The latest version of one tool, next to the versions already tried of the three others. For the workflow "Latest versions".
//   node tools.mjs npm codex               what npm installs
//   node tools.mjs vibe codex              what uv installs
//   node tools.mjs report codex success    what happened, in the summary of the run and beside it
// When a newer version passes, write it in mcp/versions.mjs: versions.test.mjs then names every other line to change.
import { appendFileSync } from 'node:fs';
import { toolVersions } from '../../mcp/connect.mjs';
import { clientNames } from '../../mcp/live.mjs';
import { versions } from '../../mcp/versions.mjs';

const [what, newest, result] = process.argv.slice(2);
if (!Object.hasOwn(versions, newest ?? '')) throw new Error(`Which tool? ${Object.keys(versions).join(', ')}`);
const packages = { claude: '@anthropic-ai/claude-code', codex: '@openai/codex', opencode: 'opencode-ai' };

if (what === 'npm') console.log(Object.entries(packages).map(([id, name]) => `${name}@${id === newest ? 'latest' : versions[id].tried}`).join(' '));
else if (what === 'vibe') console.log(newest === 'vibe' ? 'mistral-vibe' : `mistral-vibe==${versions.vibe.tried}`);
else if (what === 'report') {
  const rows = toolVersions(), { version, tried } = rows.find(row => row.id === newest), name = clientNames[newest], passed = result === 'success';
  const found = version ? `${name} ${version}` : `${name}, not installed`;
  const line = passed ? version === tried ? `${found}: still the version already tried, and it passes.` : `${found}: passes. The last version tried was ${tried}: mcp/versions.mjs can move.`
    : `${found}: the newcomer path did not reach its end. ` + (version === tried ? 'This version passed before, so look at the machine or the network first.' : `It passed with ${tried}. The three others did not change. The last line with "==" in the log says where.`);
  console.log(rows.map(row => `${clientNames[row.id]} ${row.version ?? 'not installed'}${row.id === newest ? ' (latest)' : ''}`).join(', '));
  console.log(`::${passed ? 'notice' : 'error'} title=${name}::${line}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `| Tool | Installed | Last tried |\n| --- | --- | --- |\n${rows.map(row => `| ${clientNames[row.id]} | ${row.version ?? 'not installed'} | ${row.tried} |`).join('\n')}\n\n${line}\n`);
} else throw new Error('npm, vibe or report');
