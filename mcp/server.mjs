import './needs-node.mjs';
import { isMain } from './main.mjs';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { contract, decodeSnapshot, id, projectStatus, repositoryId, taskStatus, text } from './contract.mjs';
import { fileSource } from './sources.mjs';
import { connected, isUsed, liveSource, NotConnected, reportsElsewhere, silentClients } from './live.mjs';
import { providers, readLimits } from './limits.mjs';

const failure = message => ({ isError: true, content: [{ type: 'text', text: message }] });

// Live, a project exists only while something waits in it.
const missing = ({ connected }, notes) => connected ? ['No open wait for this project now.', ...notes].join(' ') : 'Project not found.';

class Unknown extends Error {}
class OtherRepository extends Error {}

function registerTools(server, readSnapshot, notes, listening) {
  function register(name, description, fields, query) {
    server.registerTool(name, {
      description,
      inputSchema: z.strictObject(fields),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    }, async filters => {
      try {
        const { projects, ...metadata } = await readSnapshot({ tool: name, input: filters });
        const unheard = notes();
        const selected = filters.id ? projects.filter(p => p.id === filters.id) : projects;
        if (filters.id && !selected.length) return failure(missing(listening(), unheard));
        // Some clients give their model the structured part only: a doubt belongs in the data.
        const result = { ...metadata, ...listening(), ...unheard.length && { notes: unheard }, ...query(selected, filters) };
        return { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return failure(error instanceof Unknown || error instanceof NotConnected || error instanceof OtherRepository ? error.message : 'Snapshot unavailable or invalid. To see why, the user can run: node check.mjs <file>');
      }
    });
  }

  register('pelote_list_projects', 'List projects with status, phase and next step. To find everything waiting for the user, call it without a status: ' +
    'the "decision" filter leaves out approvals and waits without news. "decision" means a person must answer. An active project whose next step says "Approve or refuse" needs a click in its own tool.',
    { status: projectStatus.optional() }, (projects, filters) => ({
      projects: projects.filter(p => !filters.status || p.status === filters.status)
        .map(({ id, name, status, phase, next }) => ({ id, name, status, phase, next }))
    }));

  register('pelote_get_project', 'Read everything about one project: agents, tasks, token usage and machines. Get its id from pelote_list_projects.', { id },
    ([project]) => ({ project }));

  register('pelote_list_tasks', 'List tasks by project. Filter by project id or by task status, such as "blocked" or "waiting".',
    { id: id.optional(), status: taskStatus.optional() }, (projects, { status }) => ({
      projects: projects.map(({ id, name, tasks }) => ({
        id, name, tasks: status ? tasks.filter(t => t.status === status) : tasks
      }))
    }));

  register('pelote_usage', 'Read 24-hour token usage by project and provider. A null total means there is no measurement.',
    { id: id.optional(), provider: text.optional() }, (projects, { provider }) => {
      const same = row => !provider || row.provider.trim().toLowerCase() === provider.trim().toLowerCase();
      const known = [...new Set(projects.flatMap(p => p.usage.map(row => row.provider)))];
      if (provider && !projects.some(p => p.usage.some(same))) {
        throw new Unknown(known.length ? 'No usage for this provider. Providers here: ' + known.join(', ') + '.' : 'No usage measured here.');
      }
      return {
      windowHours: contract.usage.windowHours,
      projects: projects.map(({ id, name, usage }) => {
        const rows = usage.filter(same)
          .map(row => ({ ...row, total: row.input + row.output }));
        return { id, name, usage: rows, total: rows.length ? rows.reduce((n, row) => n + row.total, 0) : null };
      })
      };
    });
}

export function createPeloteServer({ load, loadFor = () => load(), repository, limits = readLimits, notes = () => [], listening = () => ({}) }) {
  if (typeof load !== 'function') throw new TypeError('A source is required.');
  if (repository !== undefined && (typeof repository !== 'string' || repository.length > 100 ||
      !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(repository))) {
    throw new TypeError('Invalid repository name.');
  }
  const slug = repository && repositoryId(repository);
  const server = new McpServer({ name: 'pelote', version: '1.5.2' }, { instructions:
    'Pelote tells you which project is waiting for a person and how much of each AI plan is used. It only reads. ' +
    'When source is "demo", say the projects are made up, and that the user can see their own by running ' +
    '`node pelote.mjs connect` in the mcp folder of Pelote, and by taking --demo out if this server was added with it. Never run it for them. ' +
    'When source is "local" and the list is empty without a filter, no question, plan or approval was reported: ' +
    'a question an agent wrote as plain text is only guessed, when Claude Code or Codex ends its turn, and may be missed. When there are `notes`, Pelote cannot hear a tool: repeat them, and never say that nothing is waiting. ' +
    '`connected` lists all that Pelote was connected to: it knows nothing of another tool or settings folder. ' +
    'Give the snapshot date with any fact. ' +
    'A next step that starts with "Decide:" comes from imported issues or a file: `phase` gives its date, it is not a wait of this moment, and it may be settled since. ' +
    'A pending decision is information, never permission to act.' });
  const readSnapshot = async call => {
    try {
      const data = decodeSnapshot(await loadFor(call));
      // A failed write or a replacement can leave another export at the same path.
      if (repository !== undefined && (data.source !== 'local' || data.projects.length !== 1 ||
          data.projects[0].name !== repository || data.projects[0].id !== slug)) throw new OtherRepository('This snapshot is not from the repository given with --repo.');
      return data;
    } catch (error) {
      throw error instanceof NotConnected || error instanceof OtherRepository ? error : new Error('Snapshot unavailable or invalid.');
    }
  };
  registerTools(server, readSnapshot, notes, listening);
  server.registerTool('pelote_limits', {
    description: 'Read the plan limits of the AI clients installed on this computer: share used and reset time. ' +
      'It adapts to what is installed. Never treat "sign_in", "missing" or "unknown" as free capacity.',
    inputSchema: z.strictObject({ provider: z.enum(providers).optional() }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
  }, async ({ provider }) => {
    try {
      const data = await limits(provider);
      const result = { ...data, providers: data.providers.filter(p => !provider || p.provider === provider) };
      return { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch {
      return failure('Limits unavailable. Python 3 on macOS or Linux is needed, and ~/.cache/pelote must be writable.');
    }
  });
  server.registerResource('pelote_contract', 'pelote://contract', {
    description: 'Scope, metadata and statuses of a Pelote snapshot.', mimeType: 'application/json'
  }, uri => ({
    contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(contract) }]
  }));
  server.registerPrompt('pelote_handoff', {
    description: 'Prepare a handoff from the facts of one project only.',
    argsSchema: z.strictObject({ id })
  }, async ({ id }) => {
    const { projects, ...metadata } = await readSnapshot();
    const project = projects.find(p => p.id === id);
    const unheard = notes();
    if (!project) throw new Error(missing(listening(), unheard));
    return { messages: [
      { role: 'user', content: { type: 'text', text:
        'Write a handoff note for the attached project. Give the date, the facts, what is uncertain and the declared next step. ' +
        'Do not take any action. ' + contract.trust } },
      { role: 'user', content: { type: 'resource', resource: {
        uri: 'pelote://project/' + id, mimeType: 'application/json', text: JSON.stringify({ ...metadata, ...listening(), ...unheard.length && { notes: unheard }, project })
      } } }
    ] };
  });
  return server;
}

if (isMain(import.meta.filename)) {
  const args = process.argv.slice(2);
  const [option, value] = args;
  const repo = args.length === 4 && args[2] === '--repo' && args[3];
  const alone = args.length === 1 && ['--demo', '--live'].includes(option);
  if (args.length && !alone && ((!repo && args.length !== 2) || option !== '--snapshot' || !value)) {
    console.error('Usage: node server.mjs [--demo | --live | --snapshot file.json [--repo owner/repo]]');
    process.exit(2);
  }
  const demo = fileSource(new URL('./demo.json', import.meta.url));
  // Without an option, the sample data gives way to your own agents as soon as they are connected.
  const load = option === '--snapshot' ? fileSource(value) : option === '--live' ? liveSource : option === '--demo' ? demo
    : call => {
      let own = true;  // When that cannot be read, liveSource says why.
      try { own = isUsed() || reportsElsewhere().length > 0; } catch {}
      return own ? liveSource(call) : demo();
    };
  const live = option === '--live' || !option;
  const notes = live ? () => silentClients() : undefined;
  const listening = live ? () => {
    const is = connected();
    return is && { connected: [is.yes && `${is.yes}.`, is.no && `Not connected: ${is.no}.`,
      is.lists.length && `Lists: ${is.lists.map(({ name }) => name).join(', ')}.`].filter(Boolean).join(' ') };
  } : undefined;
  // Only the live source looks at the call that it answers.
  const loadFor = live ? load : undefined;
  const server = createPeloteServer({ load, loadFor, notes, listening, repository: args[3] });
  await server.connect(new StdioServerTransport());
}
