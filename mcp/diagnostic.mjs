import { isMain } from './main.mjs';
import { toolVersions } from './connect.mjs';
import { accessSync, constants, lstatSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { outside, program } from './programs.mjs';
import { execFileSync } from 'node:child_process';

const entry = join(import.meta.dirname, 'server.mjs');
// A relative path depends on the folder of the client: it is never the documented one.
const isEntry = path => { try { return isAbsolute(path) && realpathSync(path) === realpathSync(entry); } catch { return false; } };
const ids = ['codex', 'claude', 'vibe', 'gemini'];

export async function verify() {
  const failed = { state: 'failed', tools: 0, handoff: false, contract: false };
  let client;
  try {
    const { Client } = await import('@modelcontextprotocol/client');
    const { StdioClientTransport } = await import('@modelcontextprotocol/client/stdio');
    client = new Client({ name: 'pelote-diagnostic', version: '1.0.0' });
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [entry, '--demo'], stderr: 'ignore'
    }));
    const { tools } = await client.listTools();
    const expected = ['pelote_list_projects', 'pelote_get_project', 'pelote_list_tasks', 'pelote_usage', 'pelote_limits'];
    if (tools.length !== 5 || !expected.every(name =>
      tools.some(t => t.name === name && t.annotations?.readOnlyHint === true))) return failed;
    const result = await client.callTool({ name: 'pelote_list_projects', arguments: {} });
    const data = result.structuredContent;
    const id = data?.projects?.[0]?.id;
    if (result.isError || data?.source !== 'demo' || data.schema !== 'pelote.v1' || !id) return failed;
    const { contents } = await client.readResource({ uri: 'pelote://contract' });
    if (JSON.parse(contents[0].text).schema !== data.schema) return failed;
    const { messages } = await client.getPrompt({ name: 'pelote_handoff', arguments: { id } });
    const facts = JSON.parse(messages[1].content.resource.text);
    if (facts.project.id !== id || facts.source !== 'demo' || facts.at !== data.at) return failed;
    return { state: 'verified', tools: 5, handoff: true, contract: true };
  } catch {
    return failed;
  } finally {
    await client?.close().catch(() => {});
  }
}

function executable(path) {
  try {
    accessSync(path, constants.X_OK);
    return lstatSync(realpathSync(path)).isFile();
  } catch { return false; }
}

function capture(file, args) {
  return execFileSync(file, args, {
    ...outside(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 2_000_000, timeout: 15_000
  });
}

// The guide adds these options after server.mjs, the last two each with its value.
function documented(options) {
  if (options.length === 1 && ['--demo', '--live'].includes(options[0])) return true;
  const seen = new Set();
  for (let i = 0; i < options.length; i += 2) {
    const [name, value] = [options[i], options[i + 1]];
    if (!['--snapshot', '--repo'].includes(name) || seen.has(name)) return false;
    if (typeof value !== 'string' || !value || value.startsWith('--')) return false;
    seen.add(name);
  }
  return true;
}

function classify(row) {
  if (!row) return 'unconfigured';
  if (row.disabled === true || row.enabled === false) return 'disabled';
  const transport = typeof row.transport === 'object' ? row.transport : row;
  const type = transport.type ?? (typeof row.transport === 'string' ? row.transport : 'stdio');
  const { command, args = [] } = transport;
  if (type !== 'stdio' || !Array.isArray(args)) return 'different';
  const argv = [...(Array.isArray(command) ? command : [command]), ...args];
  if (!isEntry(argv[1]) || !documented(argv.slice(2))) return 'different';
  if (argv[0] === 'node' || argv[0] === process.execPath) return 'configured';
  return 'different';
}

// Return only Pelote's launch entry from the TOML parser.
const vibeProjection = String.raw`
import json, re, sys, tomllib
selected = []
section = ''
with open(sys.argv[1], encoding='utf8') as f:
    for line in f:
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if '"""' in line or "'''" in line:
            raise ValueError()
        if line.startswith('['):
            section = line.partition('#')[0].strip()
            if not section.endswith(']'):
                raise ValueError()
            if section == '[[mcp_servers]]':
                selected.append(section)
            elif 'mcp_servers' in section and not section.startswith('[mcp_servers.'):
                raise ValueError()
        elif section == '[[mcp_servers]]' and re.match(r'^(name|args|transport|command|disabled)\s*=', line):
            selected.append(line)
            if re.match(r'^(args|command)\s*=\s*\[\s*$', line):
                for item in f:
                    selected.append(item.strip())
                    if item.strip() == ']':
                        break
        elif not section and re.match(r'^enable_mcp\s*=', line):
            selected.append(line)
        elif not section and line.startswith('mcp_servers'):
            raise ValueError()
config = tomllib.loads('\n'.join(selected))
rows = [r for r in config.get('mcp_servers', []) if r.get('name') == 'pelote']
if len(rows) > 1:
    raise ValueError()
if not config.get('enable_mcp', True):
    print('{"disabled":true}')
else:
    fields = ('command', 'args', 'transport', 'disabled')
    print(json.dumps({k: rows[0][k] for k in fields if k in rows[0]} if rows else None))
`;

// plutil also accepts plists and some trailing commas. Check the JSON
// structure without decoding strings or numbers from the private file.
const jsonShape = String.raw`
use strict;
open my $f, '<:raw', $ARGV[0] or exit 1;
local $/;
my $raw = <$f>;
my $shape = '';
while ($raw =~ /\G(?:"(?:[^"\\\x00-\x1f]++|\\(?:["\\\/bfnrt]|u[0-9a-fA-F]{4}))*+"|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\d-])|([ \t\r\n{}:,\[\]]++|true|false|null))/gc) {
    $shape .= defined($2) ? $2 : defined($1) ? '0' : '""';
}
exit 1 unless pos($raw) == length($raw);
exit 1 unless ref(decode_json($shape)) eq 'HASH';
`;

function jsonDeclaration(file) {
  const plutil = args => capture('/usr/bin/plutil', [...args, file]).replace(/\n$/, '');
  capture('/usr/bin/perl', ['-T', '-MJSON::PP', '-e', jsonShape, file]);
  let section;
  try { section = plutil(['-type', 'mcpServers']); }
  catch (error) {
    if (error.status === 1) return null;
    throw error;
  }
  if (section !== 'dictionary') throw new Error();
  let type;
  try { type = plutil(['-type', 'mcpServers.pelote']); }
  catch (error) {
    if (error.status === 1) return null;
    throw error;
  }
  if (type !== 'dictionary') throw new Error();
  const row = {};
  const fields = { command: 'string', args: 'array', type: 'string', disabled: 'bool', enabled: 'bool' };
  for (const [field, kind] of Object.entries(fields)) {
    try {
      const format = kind === 'array' ? 'json' : 'raw';
      const value = plutil(['-extract', 'mcpServers.pelote.' + field, format, '-expect', kind, '-o', '-']);
      row[field] = kind === 'string' ? value : JSON.parse(value);
    }
    catch (error) { if (error.status !== 1) throw error; }
  }
  return row;
}

export function inspectClients({ home, claudeDir, bins, codexList } = {}) {
  // Like Claude Code itself: another settings folder replaces the one in the home directory.
  claudeDir ??= home === undefined && process.env.CLAUDE_CONFIG_DIR || undefined;
  home ??= homedir();
  const more = [join(home, '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'].join(':');
  return ids.map(id => {
    try {
      const binary = bins ? bins[id] : program(id) ?? program(id, more);
      if (!binary) return { id, state: 'missing' };
      if (id === 'codex') {
        const raw = codexList ? codexList() : capture(binary, ['mcp', 'list', '--json']);
        const rows = JSON.parse(raw).filter(row => row.name === 'pelote');
        if (rows.length > 1) throw new Error();
        return { id, state: classify(rows[0]) };
      }
      if (id === 'gemini' && !realpathSync(binary).includes('/@google/gemini-cli/')) throw new Error();
      const file = join(id === 'claude' && claudeDir || home, {
        claude: '.claude.json', vibe: '.vibe/config.toml', gemini: '.gemini/settings.json'
      }[id]);
      const stat = lstatSync(file);
      if (!stat.isFile() || stat.size > 2_000_000) throw new Error();
      if (id !== 'vibe') return { id, state: classify(jsonDeclaration(file)) };
      const python = ['/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3'].find(executable);
      if (!python) throw new Error();
      const row = JSON.parse(capture(python, ['-I', '-B', '-S', '-c', vibeProjection, file]));
      if (row && !row.disabled && !row.transport) throw new Error();
      return { id, state: classify(row) };
    } catch { return { id, state: 'unknown' }; }
  });
}

if (isMain(import.meta.filename)) {
  const server = await verify();
  const clients = inspectClients();
  console.log(JSON.stringify({ schema: 'pelote.links.v1', at: new Date().toISOString(), server, clients, versions: toolVersions() }));
}
