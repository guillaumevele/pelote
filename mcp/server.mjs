import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { contract, decodeSnapshot, id, projectStatus, taskStatus, text } from './contract.mjs';
import { fileSource } from './sources.mjs';
import { readLimits } from './limits.mjs';

const failure = message => ({ isError: true, content: [{ type: 'text', text: message }] });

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
      } catch {
        return failure('Snapshot unavailable or invalid.');
      }
    });
  }

  register('pelote_list_projects', 'List projects, with an optional status filter.',
    { status: projectStatus.optional() }, (projects, filters) => ({
      projects: projects.filter(p => !filters.status || p.status === filters.status)
        .map(({ id, name, status, phase, next }) => ({ id, name, status, phase, next }))
    }));

  register('pelote_get_project', 'Read one project by identifier.', { id },
    ([project]) => ({ project }));

  register('pelote_list_tasks', 'List tasks by project, with optional filters.',
    { id: id.optional(), status: taskStatus.optional() }, (projects, { status }) => ({
      projects: projects.map(({ id, name, tasks }) => ({
        id, name, tasks: status ? tasks.filter(t => t.status === status) : tasks
      }))
    }));

  register('pelote_usage', 'Read 24-hour token usage by project and provider. A null total means there is no measurement.',
    { id: id.optional(), provider: text.optional() }, (projects, { provider }) => ({
      windowHours: contract.usage.windowHours,
      projects: projects.map(({ id, name, usage }) => {
        const rows = usage.filter(row => !provider || row.provider === provider)
          .map(row => ({ ...row, total: row.input + row.output }));
        return { id, name, usage: rows, total: rows.length ? rows.reduce((n, row) => n + row.total, 0) : null };
      })
    }));
}

export function createPeloteServer({ load, repository, limits = readLimits }) {
  if (typeof load !== 'function') throw new TypeError('A source is required.');
  if (repository !== undefined && (typeof repository !== 'string' || repository.length > 100 ||
      !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(repository))) {
    throw new TypeError('Invalid repository name.');
  }
  const slug = repository?.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
  const server = new McpServer({ name: 'pelote', version: '1.0.0' });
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
    inputSchema: z.strictObject({ provider: z.enum(['Claude', 'OpenAI', 'Google', 'Grok', 'Mistral']).optional() }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
  }, async ({ provider }) => {
    try {
      const data = await limits();
      const result = { ...data, providers: data.providers.filter(p => !provider || p.provider === provider) };
      return { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch {
      return failure('Limits unavailable. Python 3 on macOS or Linux is needed.');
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

if (import.meta.main) {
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
