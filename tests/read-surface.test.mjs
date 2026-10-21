import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync}from'node:fs';
import {fixtureReader}from'../services/query-api/query.mjs';import{read,descriptors}from'../services/query-api/read-surface.mjs';
import{previewExport,command}from'../services/query-api/control-policy.mjs';
const reader=fixtureReader(readFileSync(new URL('../fixtures/synthetic/investigations.json',import.meta.url),'utf8'));
test('read MCP dispatch shares projection semantics and refuses authority escalation',()=>{
 const p=read(reader,'wls_projection',{product:'corridor'});assert.equal(p.dataMode,'synthetic-main');
 for(const name of ['execute','admit','fetch','sql','shell','send','export','freight_write'])assert.throws(()=>read(reader,name,{}),/not registered/);
 assert.throws(()=>read(reader,'wls_projection',{url:'https://example.org'}));assert.deepEqual(descriptors().map(d=>d.name).sort(), ['wls_projection','wls_dossier','wls_analysis','wls_findings','wls_findings_context','wls_scientific_context','wls_analysis_context','wls_investigation_context','wls_domain_context','wls_evidence','wls_measurement_context','wls_retrieval','wls_retrieval_artifact'].sort());
 for(const args of [{execute:'yes'},{purpose:'owner'},{url:'https://example.invalid'}])
  for(const name of ['wls_analysis_context','wls_domain_context'])assert.throws(()=>read(reader,name,args),/Bounded read arguments/);
});
test('read role and external sharing fail closed',()=>{
 for(const op of ['admission','collection','adjudication','execution','export'])assert.equal(command('read',op).executed,false);
 const p=previewExport({actor:'owner',recipient:'review@example.invalid',bytes:Buffer.from('private report'),rightsAllowed:true});
 assert.equal(p.enabled,false);assert.equal(p.transmitted,false);assert.equal(p.requiredApproval.contentDigest,p.contentDigest);
});
