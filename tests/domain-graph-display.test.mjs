import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {domainGraph,graphRecord,verifyGraphContent} from '../contracts/map-workbench/domain-graph.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/domain-graph-display-corpus.json',import.meta.url),'utf8'));
for(const c of corpus.cases)test('shared domain graph display: '+c.name,async()=>{
 const state=structuredClone({graph:corpus.graph,detail:corpus.detail});
 for(const change of c.changes){
  if(change.path===''){state[change.target]=structuredClone(change.value);continue;}
  const parts=change.path.slice(1).split('/');let at=state[change.target];
  for(const part of parts.slice(0,-1))at=at[part];at[parts.at(-1)]=structuredClone(change.value);
 }
 const check=async()=>{
  if(c.kind==='graph')domainGraph(state.graph,corpus.scope);
  else{graphRecord(state.detail,corpus.scope,state.graph,corpus.detail.record.id);await verifyGraphContent(state.detail);}
 };
 if(c.valid)await check();else await assert.rejects(check);
});
