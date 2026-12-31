// A model that lives on this machine: real clients talk to it, so no account and no key are needed.
// node fake-model.mjs <port file> <question | command | pelote>. It asks for one tool, then says "Done.".
// What the tool answered goes in <port file>.answer, and one line per request in <port file>.log.
import http from 'node:http';
import { appendFileSync, writeFileSync } from 'node:fs';

const [, , portFile, scenario] = process.argv;
const questions = [{ question: 'Blue or green cover?', header: 'Cover', multiSelect: false, id: 'cover',
  options: [{ label: 'Blue', description: 'Calm' }, { label: 'Green', description: 'Fresh' }] }];
const command = 'sleep 2; touch made-by-test.txt', slow = command.replace('2', '8');
const callPelote = `async function main() {
  for (const group of Object.values(tools)) for (const [name, run] of Object.entries(group)) if (/list_?projects$/i.test(name)) return await run({});
  throw new Error('no such tool in ' + JSON.stringify(Object.entries(tools).map(([group, all]) => [group, Object.keys(all)])));
}`;
const usage = { input_tokens: 5, output_tokens: 5 };

function anthropic(res, body, wanted) {
  const tool = scenario === 'question' ? ['AskUserQuestion', { questions: questions.map(({ id, ...q }) => q) }] : ['Bash', { command, description: 'Create a file' }];
  const go = wanted && (body.tools ?? []).some(t => t.name === tool[0]) && !JSON.stringify(body.messages.at(-1)).includes('tool_result');
  const base = { id: 'msg_' + Date.now(), type: 'message', role: 'assistant', model: body.model, stop_sequence: null, usage };
  const content = go ? { type: 'tool_use', id: 'toolu_' + Date.now(), name: tool[0], input: {} } : { type: 'text', text: '' };
  if (!body.stream) return json(res, { ...base, content: [{ type: 'text', text: 'Done.' }], stop_reason: 'end_turn' });
  events(res, [
    { type: 'message_start', message: { ...base, content: [], stop_reason: null } },
    { type: 'content_block_start', index: 0, content_block: content },
    { type: 'content_block_delta', index: 0, delta: go ? { type: 'input_json_delta', partial_json: JSON.stringify(tool[1]) } : { type: 'text_delta', text: 'Done.' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: go ? 'tool_use' : 'end_turn', stop_sequence: null }, usage },
    { type: 'message_stop' }]);
}

function responses(res, body, wanted) {
  const input = JSON.stringify(body.input);
  const ask = input.includes('GOPELOTE-QUESTION');
  const tools = body.tools ?? [];
  const available = ask ? tools.some(t => t.name === 'message_user' && t.tools?.some(u => u.name === 'request_user_input'))
    : tools.some(t => t.name === 'exec_command');
  const call = ask ? { namespace: 'message_user', name: 'request_user_input', arguments: JSON.stringify({ questions }) }
    : { name: 'exec_command', arguments: JSON.stringify({ cmd: command, sandbox_permissions: 'require_escalated', justification: 'Create the file?' }) };
  const go = wanted && !input.includes('call_output') && available;
  const item = go ? { type: 'function_call', id: 'fc_1', call_id: 'call_1', ...call }
    : { type: 'message', id: 'm1', role: 'assistant', content: [{ type: 'output_text', text: 'Done.' }] };
  events(res, [{ type: 'response.created', response: { id: 'r1' } }, { type: 'response.output_item.done', output_index: 0, item },
    { type: 'response.completed', response: { id: 'r1', usage: { ...usage, input_tokens_details: null, output_tokens_details: null, total_tokens: 10 } } }]);
}

function completions(res, body, wanted) {
  const shape = { question: /question/i, command: /(^|[._])bash$/i, pelote: /pelote_list_projects$/ }[scenario];
  const names = (body.tools ?? []).map(t => t.function?.name);
  // Vibe gives the tools of an MCP server to the programs that the model writes, and not to the model itself.
  const program = scenario === 'pelote' && names.includes('run_typescript') && !names.some(n => shape.test(n));
  const name = program ? 'run_typescript' : names.find(n => shape.test(n));
  const answer = body.messages.filter(m => m.role === 'tool');
  if (wanted && answer.length) writeFileSync(portFile + '.answer', JSON.stringify(answer));
  const go = wanted && name && !answer.length;
  const message = go ? { role: 'assistant', content: '', tool_calls: [{ index: 0, id: 'call00001', type: 'function', function: { name,
    arguments: JSON.stringify(scenario === 'question' ? { questions: questions.map(({ id, multiSelect, ...q }) => q) } : program ? { code: callPelote } : scenario === 'pelote' ? {} : { command: JSON.stringify(body.messages).includes('GOPELOTE-SLOW') ? slow : command, description: 'Create a file' }) } }] } : { role: 'assistant', content: 'Done.' };
  const base = { id: 'c1', created: 1, model: body.model }, finish_reason = go ? 'tool_calls' : 'stop';
  const counts = { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 };
  if (!body.stream) return json(res, { ...base, object: 'chat.completion', choices: [{ index: 0, message, finish_reason }], usage: counts });
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const choices of [[{ index: 0, delta: message, finish_reason: null }], [{ index: 0, delta: {}, finish_reason }]])
    res.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices, usage: counts })}\n\n`);
  res.end('data: [DONE]\n\n');
}

function events(res, rows) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const row of rows) res.write(`event: ${row.type}\ndata: ${JSON.stringify(row)}\n\n`);
  res.end();
}

function json(res, value) {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(value));
}

const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  let body = {};
  try { body = JSON.parse(Buffer.concat(chunks)); } catch { /* not a model request */ }
  const wanted = JSON.stringify(body.messages ?? body.input ?? '').includes('GOPELOTE');
  appendFileSync(portFile + '.log', `${new Date().toISOString().slice(11, 19)} ${req.url} ${wanted ? 'the test' : 'other'} ${(body.messages ?? []).map(m => m.role)} ${(body.tools ?? []).map(t => t.name ?? t.function?.name)}\n`);
  const answer = req.url.includes('count_tokens') ? undefined : req.url.includes('/messages') ? anthropic
    : req.url.includes('/responses') ? responses : req.url.includes('/chat/completions') ? completions : undefined;
  if (answer) answer(res, body, wanted); else json(res, { input_tokens: 5, data: [], models: [] });
});
server.listen(0, '127.0.0.1', () => writeFileSync(portFile, String(server.address().port)));
setTimeout(() => process.exit(), 600_000);
