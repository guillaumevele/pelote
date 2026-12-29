// Reads a deliberately narrow gh export from standard input. No GitHub token or API access.
import { z } from 'zod';
import { decodeSnapshot, limit, id, projectStatus, parseJSON } from './contract.mjs';
import { writeFile } from 'node:fs/promises';

const rows = z.array(z.strictObject({
  number:z.int().positive(),
  title:z.string().trim().min(1).max(512),
  state:z.enum(['OPEN','CLOSED']),
  stateReason:z.enum(['COMPLETED','NOT_PLANNED','REOPENED','DUPLICATE','']).nullable()
}));

export function fromIssues(input, meta) {
  const {key,name,status}=z.strictObject({
    key:id,name:z.string().trim().min(1).max(100),status:projectStatus
  }).parse(meta);
  const seen=new Set();
  const tasks=rows.parse(input).map(issue=>{
    if(seen.has(issue.number))throw new Error('Duplicate issue');
    seen.add(issue.number);
    const closed=issue.state==='CLOSED';
    if(!closed&&issue.stateReason&&!['REOPENED'].includes(issue.stateReason))throw new Error('Conflicting state');
    if(closed&&issue.stateReason==='REOPENED')throw new Error('Conflicting state');
    // A closed ticket with no reason is a review item, not evidence that work was delivered.
    const status=!closed?'todo':issue.stateReason==='COMPLETED'?'done':issue.stateReason?'stopped':'review';
    return {title:'#'+issue.number+' '+issue.title,status};
  });
  return decodeSnapshot({
    schema:'pelote.v1',source:'local',at:new Date().toISOString(),
    projects:[{id:key,name,status,phase:null,next:null,agents:[],tasks,usage:[],machines:[]}]
  });
}

if(import.meta.main){
  try {
    const [key,name,status,...extra]=process.argv.slice(2);
    const save=extra.length===1&&extra[0]==='--save';
    if((extra.length&&!save)||!status)throw new Error();
    let size=0;
    const chunks=[];
    for await(const part of process.stdin){
      size+=part.length;
      if(size>limit)throw new Error();
      chunks.push(part);
    }
    const input=parseJSON(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
    const data=fromIssues(input,{key,name,status});
    const result=JSON.stringify(data)+'\n';
    if(Buffer.byteLength(result)>limit)throw new Error();
    if(save)await writeFile('pelote-import.json',result,{flag:'wx',mode:0o600});
    else process.stdout.write(result);
  } catch (error) {
    console.error(error.code==='EEXIST'?'pelote-import.json already exists. Nothing was replaced.':
      'Import refused. Check the four fields, the identifiers and the snapshot size.');
    process.exitCode=1;
  }
}
