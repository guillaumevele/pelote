import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {fromIssues} from './from-issues.mjs';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';

const metadata={key:'website',name:'Website',status:'decision'};
const issue={number:14,title:'Review demo',state:'OPEN',stateReason:null};
test('Ambiguous state and overwriting a previous import are rejected',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'pelote-gh-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const run=input=>spawnSync(process.execPath,[join(import.meta.dirname,'from-issues.mjs'),'website','Website','active','--save'],{input,cwd,encoding:'utf8'});
  const bad=run('[{"number":1,"title":"demo","state":"OPEN","state":"CLOSED","stateReason":"COMPLETED"}]');
  assert.equal(bad.status,1);
  assert.equal(run(JSON.stringify([issue])).status,0);
  const name=join(cwd,'pelote-import.json');
  const before=readFileSync(name,'utf8');
  assert.equal(JSON.parse(before).projects[0].tasks[0].title,'#14 Review demo');
  assert.equal(run('[]').status,1);
  assert.equal(readFileSync(name,'utf8'),before);
});
test('An open ticket, an abandoned one and a completed one have distinct meanings',()=>{
  const rows=[issue,...['COMPLETED','NOT_PLANNED','DUPLICATE',null].map((stateReason,index)=>({
    ...issue,number:20+index,state:'CLOSED',stateReason
  }))];
  const snapshot=fromIssues(rows,metadata);
  const [p]=snapshot.projects;
  assert.equal(snapshot.source,'local');
  assert.deepEqual(p.tasks.map(t=>t.status),['todo','done','stopped','stopped','review']);
  assert.deepEqual(p.usage,[]);
  assert.deepEqual(p.agents,[]);
  assert.throws(()=>fromIssues([issue,issue],metadata));
  assert.throws(()=>fromIssues([{...issue,stateReason:'COMPLETED'}],metadata));
});
test('A wider export is rejected before the adapter emits any data',()=>{
  const run=row=>spawnSync(process.execPath,[join(import.meta.dirname,'from-issues.mjs'),'website','Website','active'],{
    input:JSON.stringify([row]),encoding:'utf8'
  });
  const result=run({...issue,body:'MARKER-NOT-FOR-EXPORT'});
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.ok(!result.stderr.includes('MARKER-NOT-FOR-EXPORT'));
  const large=run({...issue,title:'x'.repeat(2_000_001)});
  assert.match(large.stderr,/larger than 2 MB/);
  const good=run(issue);
  assert.equal(good.status,0);
  assert.equal(JSON.parse(good.stdout).projects[0].tasks[0].title,'#14 Review demo');
});
test('An open issue labelled needs-decision is what the project waits for',()=>{
  const label=name=>[{id:'x',name,description:'MARKER',color:'fff'}];
  const rows=[{...issue,number:1,state:'CLOSED',stateReason:'COMPLETED',labels:label('needs-decision')},
    {...issue,number:2,labels:label('bug')},{...issue,number:3,title:'Pick a cover',labels:label('Needs-Decision')}];
  const snapshot=fromIssues(rows,{...metadata,status:'active'});
  const [p]=snapshot.projects;
  assert.equal(p.status,'decision');
  assert.equal(p.next,'#3 Pick a cover');
  assert.deepEqual(p.tasks.map(t=>t.status),['done','todo','waiting']);
  assert.ok(!JSON.stringify(snapshot).includes('MARKER'));
  const asks=n=>fromIssues(Array.from({length:n},(_,i)=>({...issue,number:i+1,title:'T',labels:label('needs-decision')})),metadata).projects[0].next;
  assert.equal(asks(2),'#1 T · #2 T');
  assert.equal(asks(7),'#1 T · #2 T · #3 T · #4 T · #5 T · And 2 more.');
  assert.equal(fromIssues(rows.slice(0,2),{...metadata,status:'active'}).projects[0].status,'active');
});
test('An identifier the server would refuse is refused at once, with the right one',()=>{
  const run=key=>spawnSync(process.execPath,[join(import.meta.dirname,'from-issues.mjs'),key,'studio/.github','active'],{
    input:JSON.stringify([issue]),encoding:'utf8'
  });
  assert.equal(run('studio--github').status,1);
  assert.match(run('github').stderr,/use studio-github instead/);
  assert.equal(run('studio-github').status,0);
});
