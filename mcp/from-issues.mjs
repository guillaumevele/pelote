// Reads a deliberately narrow gh export from standard input. No GitHub token or API access.
import { isMain } from './main.mjs';
import { addImport } from './lists.mjs';
import { peloteHome, plain } from './live.mjs';
import { z } from 'zod';
import { decodeSnapshot, limit, id, projectStatus, parseJSON, repositoryId } from './contract.mjs';
import { writeFile } from 'node:fs/promises';

const decision = 'needs-decision';
const rows = z.array(z.strictObject({
  number:z.int().positive(),
  title:z.string().trim().min(1).max(512),
  state:z.enum(['OPEN','CLOSED']),
  stateReason:z.enum(['COMPLETED','NOT_PLANNED','REOPENED','DUPLICATE','']).nullable(),
  // Only the label names are read, to find the issues waiting for a person.
  labels:z.array(z.object({name:z.string()})).optional()
}));

export function fromIssues(input, meta) {
  const {key,name,status}=z.strictObject({
    key:id,name:z.string().trim().min(1).max(100),status:projectStatus
  }).parse(meta);
  const seen=new Set();
  const asks=[];
  const tasks=rows.parse(input).map(issue=>{
    if(seen.has(issue.number))throw new Error('Duplicate issue');
    seen.add(issue.number);
    const closed=issue.state==='CLOSED';
    if(!closed&&issue.stateReason&&!['REOPENED'].includes(issue.stateReason))throw new Error('Conflicting state');
    if(closed&&issue.stateReason==='REOPENED')throw new Error('Conflicting state');
    // A closed ticket with no reason is a review item, not evidence that work was delivered.
    const waiting=!closed&&issue.labels?.some(l=>l.name.trim().toLowerCase()===decision);
    if(waiting)asks.push('#'+issue.number+' '+issue.title);
    const status=waiting?'waiting':!closed?'todo':issue.stateReason==='COMPLETED'?'done':issue.stateReason?'stopped':'review';
    return {title:'#'+issue.number+' '+issue.title,status};
  });
  // Every decision counts: none may hide behind the first one.
  const next=asks.length?asks.slice(0,5).join(' · ')+(asks.length>5?` · And ${asks.length-5} more.`:''):null;
  return decodeSnapshot({
    schema:'pelote.v1',source:'local',at:new Date().toISOString(),
    projects:[{id:key,name,status:next?'decision':status,phase:null,next,agents:[],tasks,usage:[],machines:[]}]
  });
}

// The same reading for an import by hand and for "pelote refresh".
export function importIssues(text, name, status, key=repositoryId(name)) {
  const data=fromIssues(parseJSON(text),{key,name,status});
  if(Buffer.byteLength(JSON.stringify(data))>=limit)throw new RangeError();
  return data;
}

if (isMain(import.meta.filename)){
  try {
    const [key,name,status,...extra]=process.argv.slice(2);
    if(name?.includes('/')&&key!==repositoryId(name)){
      console.error(plain(`Import refused. For ${name}, use ${repositoryId(name)} instead of ${key}.`));
      process.exit(1);
    }
    const save=extra.length===1&&extra[0]==='--save';
    const add=extra.length===1&&extra[0]==='--add';
    if((extra.length&&!save&&!add)||!status)throw new Error();
    let size=0;
    const chunks=[];
    for await(const part of process.stdin){
      size+=part.length;
      if(size>limit)throw new RangeError();
      chunks.push(part);
    }
    const data=importIssues(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)),name,status,key);
    const result=JSON.stringify(data)+'\n';
    if(save)await writeFile('pelote-import.json',result,{flag:'wx',mode:0o600});
    else if(add){
      const count=addImport(name.trim(),data,peloteHome(),status);
      console.log(plain(`${name.trim()}: ${count===1?'1 decision':count+' decisions'} in the list of "pelote waiting". To read GitHub again, run "node pelote.mjs refresh" in this folder.`));
    } else process.stdout.write(result);
  } catch (error) {
    console.error(error.code==='EEXIST'?'pelote-import.json already exists. Nothing was replaced.':
      error instanceof RangeError?'Import refused. The export is larger than 2 MB: lower --limit.':
      'Import refused. '+(error.issues?.[0]?plain(`${error.issues[0].path.join('.')||'input'}: ${error.issues[0].message}`):
        'Usage: node from-issues.mjs owner-repo OWNER/REPO decision|active|idle [--save|--add], with the gh export on standard input.'));
    process.exitCode=1;
  }
}
