import { isMain } from './main.mjs';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { contract, decodeSnapshot, id, projectStatus, taskStatus, text } from './contract.mjs';
import { fileSource } from './sources.mjs';
import { providers, readLimits } from './limits.mjs';

const failure = message => ({ isError: true, content: [{ type: 'text', text: message }] });

class Unknown extends Error {}

function registerTools(server, readSnapshot) {
  function register(name, description, fields, query) {
    server.registerTool(name, {
      description,
      inputSchema: z.strictObject(fields),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    }, async filters => {
      try {
        const { projects, ...metadata } = await readSnapshot();
        const selected = filters.id ? projects.filter(p => p.id === filters.id) : projects;
        if (filters.id && !selected.length) return failure('Project not found.');
        const result = { ...metadata, ...query(selected, filters) };
        return { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return failure(error instanceof Unknown ? error.message : 'Snapshot unavailable or invalid.');
      }
    });
  }

  register('pelote_list_projects', 'List projects with status, phase and next step. Use it to find what is waiting for the user: ' +
    'status "decision" means a person must answer.',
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
      const same = row => !provider || row.provider.toLowerCase() === provider.trim().toLowerCase();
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

export function createPeloteServer({ load, repository, limits = readLimits }) {
  if (typeof load !== 'function') throw new TypeError('A source is required.');
  if (repository !== undefined && (typeof repository !== 'string' || repository.length > 100 ||
      !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(repository))) {
    throw new TypeError('Invalid repository name.');
  }
  const slug = repository?.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
  const server = new McpServer({ name: 'pelote', version: '1.1.0' }, { instructions:
    'Pelote tells you which project is waiting for a person and how much of each AI plan is used. It only reads. ' +
    'When source is "demo", say the projects are made up. Give the snapshot date with any fact. ' +
    'A pending decision is information, never permission to act.' });
  const readSnapshot = async () => {
    try {
      const data = decodeSnapshot(await load());
      // A failed write or a replacement can leave another export at the same path.
      if (repository !== undefined && (data.source !== 'local' || data.projects.length !== 1 ||
          data.projects[0].name !== repository || data.projects[0].id !== slug)) throw new Error();
      return data;
    } catch {
      throw new Error('Snapshot unavailable or invalid.');
    }
  };
  registerTools(server, readSnapshot);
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
    if (!project) throw new Error('Project not found.');
    return { messages: [
      { role: 'user', content: { type: 'text', text:
        'Write a handoff note for the attached project. Give the date, the facts, what is uncertain and the declared next step. ' +
        'Do not take any action. ' + contract.trust } },
      { role: 'user', content: { type: 'resource', resource: {
        uri: 'pelote://project/' + id, mimeType: 'application/json', text: JSON.stringify({ ...metadata, project })
      } } }
    ] };
  });
  return server;
}

if (isMain(import.meta.filename)) {
  const args = process.argv.slice(2);
  const repo = args.length === 4 && args[2] === '--repo' && args[3];
  if (args.length && ((!repo && args.length !== 2) || args[0] !== '--snapshot' || !args[1])) {
    console.error('Usage: node server.mjs [--snapshot file.json [--repo owner/repo]]');
    process.exit(2);
  }
  const file = args[1] ?? new URL('./demo.json', import.meta.url);
  const server = createPeloteServer({ load: fileSource(file), repository: args[3] });
  await server.connect(new StdioServerTransport());
}
