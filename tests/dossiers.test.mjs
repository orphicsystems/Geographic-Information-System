import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';
import{retainedDossiers}from'../services/query-api/dossiers.mjs';import{read}from'../services/query-api/read-surface.mjs';
const packets=()=>Object.fromEntries(['materials','corridor','procurement'].map(p=>[p,JSON.parse(readFileSync(new URL(`../fixtures/offline-dossiers/${p}.json`,import.meta.url),'utf8'))]));
test('retained dossiers, analyses and findings share bounded read surface without replay',()=>{
 const reader=retainedDossiers(packets());
 const a=read(reader,'wls_analysis',{product:'materials'});assert.equal(a.payload.observedTotal,'90');assert.equal(a.canonicalAdmission,false);
 assert.equal(read(reader,'wls_dossier',{product:'procurement'}).investigation.product,'procurement');
 assert.ok(read(reader,'wls_findings',{product:'corridor'}).payload.some(f=>f.outcome==='unknown'));
 assert.throws(()=>read(reader,'wls_dossier',{product:'../secret'}));
});
test('mutated retained result is refused; no regenerated fixture fallback',()=>{
 const p=packets();p.materials.investigation.result.data.nativeOutput.observedTotal='100';assert.throws(()=>retainedDossiers(p),/integrity/);
});
