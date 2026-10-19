import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {createMcp} from '../services/query-api/mcp.mjs';
test('actual MCP awaits read results, passes cancellation, bounds arguments and fences artifact delivery',async()=>{
 let denied=false,calls=0,checks=0;
 const reader={async retrieval(raw,{signal}){assert.equal(typeof signal.aborted,'boolean');await Promise.resolve();calls++;return {schema:'fixture:read-result',request:JSON.parse(raw)};},async retrievalArtifact(ref){await Promise.resolve();return {schema:'fixture:artifact',id:ref};},async authorizeDelivery(){checks++;if(denied)throw Object.assign(Error('current permission denied'),{code:'rights-blocked'});}};
 const server=createMcp(reader),client=new Client({name:'wls-read-test',version:'1'},{capabilities:{}}),[a,b]=InMemoryTransport.createLinkedPair();
 try{
  await server.connect(b);await client.connect(a);
  const read=await client.callTool({name:'wls_retrieval',arguments:{request:'{"request_id":"fixture:one"}'}});assert.equal(read.isError,false);assert.equal(JSON.parse(read.content[0].text).request.request_id,'fixture:one');assert.equal(calls,1);assert.equal(checks,1);
  const extra=await client.callTool({name:'wls_retrieval',arguments:{request:'{}',command:'execute'}});assert.equal(extra.isError,true);assert.equal(calls,1);
  const oversized=await client.callTool({name:'wls_retrieval',arguments:{request:'é'.repeat(9000)}});assert.equal(oversized.isError,true);assert.equal(calls,1);
  const artifact=await client.callTool({name:'wls_retrieval_artifact',arguments:{ref:'fixture:artifact'}});assert.equal(artifact.isError,false);assert.equal(JSON.parse(artifact.content[0].text).id,'fixture:artifact');
  denied=true;const refused=await client.callTool({name:'wls_retrieval_artifact',arguments:{ref:'fixture:artifact'}});assert.equal(refused.isError,true);assert.equal(JSON.parse(refused.content[0].text).code,'rights-blocked');
 }finally{await client.close();await server.close();}
});
