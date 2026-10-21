import test from'node:test';import assert from'node:assert/strict';
import{Client}from'@modelcontextprotocol/sdk/client/index.js';import{StdioClientTransport}from'@modelcontextprotocol/sdk/client/stdio.js';
import{fileURLToPath}from'node:url';
test('actual MCP initialize/list/call over bounded stdio; read-only capability',async()=>{
 const client=new Client({name:'wls-qualification',version:'1'},{capabilities:{}});
 const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../services/query-api/mcp.mjs',import.meta.url))],stderr:'pipe'});
 try{
  await client.connect(transport);
  const tools=await client.listTools();assert.deepEqual(tools.tools.map(t=>t.name),['wls_projection','wls_dossier','wls_analysis','wls_findings','wls_findings_context','wls_scientific_context','wls_analysis_context','wls_investigation_context','wls_domain_context','wls_evidence','wls_measurement_context','wls_retrieval','wls_retrieval_artifact']);
  const scoped=tools.tools.find(t=>t.name==='wls_analysis_context');
  assert.equal(scoped.inputSchema.additionalProperties,false);
  assert.deepEqual(Object.keys(scoped.inputSchema.properties),['product','projectionRef','cutoff']);
  const graph=tools.tools.find(t=>t.name==='wls_domain_context');assert.equal(graph.inputSchema.additionalProperties,false);assert.deepEqual(Object.keys(graph.inputSchema.properties),['product','projectionRef','cutoff','ref']);
  assert.equal((await client.callTool({name:'wls_domain_context',arguments:{execute:'yes'}})).isError,true);
  const r=await client.callTool({name:'wls_projection',arguments:{product:'procurement'}});
  assert.equal(r.isError,false);assert.equal(JSON.parse(r.content[0].text).dataMode,'synthetic-main');
  const retained=await client.callTool({name:'wls_analysis',arguments:{product:'materials'}});assert.equal(retained.isError,false);assert.equal(JSON.parse(retained.content[0].text).payload.observedTotal,'90');
  const refused=await client.callTool({name:'wls_execute',arguments:{command:'shell'}});assert.equal(refused.isError,true);
  for(const args of [{product:'materials',projectionRef:'unbound',cutoff:'2026-10-19T00:00:00Z'},
   {product:'materials',execute:'yes'}]){
   const unavailable=await client.callTool({name:'wls_analysis_context',arguments:args});assert.equal(unavailable.isError,true);
  }
 }finally{await client.close();}
});
