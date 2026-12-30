// End-to-end check of the snapshot tools. Only prints counts, never project text.
import './needs-node.mjs';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { decodeSnapshot } from './contract.mjs';

const custom = process.argv[2];
const file = custom ?? join(import.meta.dirname,'demo.json');
const args = [join(import.meta.dirname, 'server.mjs')];
args.push(...custom ? ['--snapshot', custom] : ['--demo']);
const transport = new StdioClientTransport({command:process.execPath,args,stderr:'pipe'});
const client = new Client({name:'pelote-check',version:'1.0.0'});
let errors = 0;
transport.stderr.on('data',()=>{errors++});
function check(ok) { if (!ok) throw new Error('Inconsistent data'); }
async function call(name, parameters={}) {
  const result = await client.callTool({name, arguments:parameters});
  check(!result.isError && result.structuredContent?.schema==='pelote.v1');
  return result.structuredContent;
}
try{
  decodeSnapshot(await readFile(file,'utf8'));
  await client.connect(transport);
  const {tools}=await client.listTools();
  check(tools.length===5 && tools.every(t=>t.annotations?.readOnlyHint===true));
  const {projects}=await call('pelote_list_projects');
  const data=JSON.parse(await readFile(file,'utf8'));
  check(projects.length===data.projects.length);
  const usage=await call('pelote_usage');
  const tasks=await call('pelote_list_tasks');
  let total=0, measured=false;
  for (const p of data.projects) {
    const {project}=await call('pelote_get_project',{id:p.id});
    check(project.tasks.length===p.tasks.length && project.agents.length===p.agents.length);
    check(tasks.projects.find(t=>t.id===p.id)?.tasks.length===p.tasks.length);
    const count=p.usage.length?p.usage.reduce((s,u)=>s+u.input+u.output,0):null;
    check(usage.projects.find(t=>t.id===p.id)?.total===count);
    if(count!==null){total+=count;measured=true}
  }
  check(!errors);
  console.log('OK · 5 tools · %d %s · %s tokens / 24h', projects.length, projects.length===1?'project':'projects', measured?String(total):'not measured');
} catch (error) {
  console.error('Check failed. '+(error.code==='ENOENT'?'File not found.':error.message.startsWith('Invalid snapshot')?error.message:'Verify the file and the dependencies.'));
  process.exitCode=1;
} finally {
  await client.close();
}
