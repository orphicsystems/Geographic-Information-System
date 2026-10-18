import test from'node:test';import assert from'node:assert/strict';
import{economyProjection,inspectQuality}from'../adapters/framemapper/projection.ts';
test('headless FrameMapper projection preserves both provider candidates and failed source coverage',()=>{
 const a={id:'a',providerId:'native:one',entityId:'entity:x',availableAt:'2026-10-18T08:00:00Z',admissionRef:null,value:'A',evidenceRefs:['artifact:one']};
 const b={...a,id:'b',providerId:'native:two',value:'B'};
 const p=economyProjection([a,b],'2026-10-18T09:00:00Z',[{sourceId:'failed',reason:'timeout'}]);
 assert.equal(p.entities[0].status,'conflict');assert.equal(p.entities[0].canonicalValue,null);
 assert.equal(p.entities[0].alternatives.length,2);assert.equal(p.coverageWarnings.length,1);
});
test('actual upstream industrial validator refuses unregistered evidence and invented confidence',()=>{
 const invalid=inspectQuality({schemaVersion:'industrial-observation-quality.v1',evidenceId:'artifact:missing'},{mode:'operational',sources:[],evidence:new Map()});
 assert.equal(invalid.disposition,'REJECTED');assert.ok(invalid.reasonCodes.includes('EVIDENCE_NOT_FOUND'));
 const e={evidenceId:'fixture:e',artifactId:'fixture:a',sourceId:'fixture:s',sourceVersion:'v1',mode:'synthetic',subjectClass:'industrial',evidenceClass:'feed_query',dependencies:[],subjectRef:'entity:x',times:{eventWindow:null,measurementWindow:{start:'2026-10-18T08:00:00Z',end:'2026-10-18T09:00:00Z'},publishedAt:null,retrievedAt:'2026-10-18T09:00:00Z'},payload:{kind:'FEED_GAP',feedRef:'fixture:feed',queryRef:'fixture:query',returnedRecords:0}};
 const ctx={mode:'synthetic',sources:[],evidence:new Map([[e.evidenceId,e]])};
 assert.equal(inspectQuality({schemaVersion:'industrial-observation-quality.v1',evidenceId:e.evidenceId},ctx).disposition,'REPRESENTED');
 e.payload.confidence=.99;
 assert.equal(inspectQuality({schemaVersion:'industrial-observation-quality.v1',evidenceId:e.evidenceId},ctx).disposition,'REJECTED');
});
