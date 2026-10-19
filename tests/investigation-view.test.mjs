import test from 'node:test';
import assert from 'node:assert/strict';
import {contextRows,compareProjections} from '../apps/map-workbench/investigation.ts';
const projection=(rows,product='procurement',mode='recorded')=>({id:'projection:'+rows.map(r=>r.id).join('-'),cutoff:'2026-10-19T00:00:00Z',dataMode:mode,parameters:[{name:'product',value:product}],rows});
test('source field views preserve unknowns, original text, exact values and source support',()=>{
 const r=contextRows(projection([{id:'r:1',summary:'Originalų tekstą',value:'9007199254740993',unit:'USD',deadline:null,assertion:{support:[{artifactRef:'artifact:1',exactText:'Originalų tekstą'}]}}]))[0];
 assert.equal(r.value,'9007199254740993');assert.equal(r.deadline,null);assert.equal(r.supports[0].text,'Originalų tekstą');assert.equal(r.entity,'Unknown');
});
test('revision comparison pairs only immutable IDs or explicit predecessor links',()=>{
 const old=projection([{id:'v:1',summary:'Original',specification:'20 MPa',deadline:'2026-11-01',support:[{artifactRef:'a:1',exactText:'20 MPa'}]}]);
 const next=projection([{id:'v:2',summary:'Amendment',supersedes:'v:1',specification:'30 MPa',deadline:'2026-11-02',support:[{artifactRef:'a:2',exactText:'30 MPa'}]}]);
 const diff=compareProjections(old,next);assert.equal(diff.changes.length,1);assert.equal(diff.changes[0].kind,'changed');assert.equal(diff.changes[0].previousId,'v:1');
 assert.deepEqual(diff.changes[0].fields.find(f=>f.field==='specification'),{field:'specification',before:'20 MPa',after:'30 MPa'});
 assert.equal(diff.changes[0].beforeSupport[0].text,'20 MPa');assert.equal(diff.changes[0].afterSupport[0].text,'30 MPa');
 delete next.rows[0].supersedes;assert.deepEqual(compareProjections(old,next).changes.map(c=>c.kind),['added','removed']);
 assert.throws(()=>compareProjections(old,projection([],'materials')),/scope/);assert.throws(()=>compareProjections(old,projection([],'procurement','synthetic-main')),/scope/);
});
test('original TED field names and a status-only cancellation remain visible',()=>{
 const before=projection([{id:'v:1',noticeVersion:'01',originalLanguage:'FRA',status:'open',summary:'Original'}]);
 const after=projection([{id:'v:2',supersedes:'v:1',noticeVersion:'02',originalLanguage:'FRA',status:'cancelled',summary:'Original',changedNoticeIdentifier:'source-notice-01',revisionDecisionRefs:['review:1']}]);
 const row=contextRows(after)[0];assert.equal(row.version,'02');assert.equal(row.language,'FRA');assert.deepEqual(row.revisionReviews,['review:1']);
 const changes=compareProjections(before,after).changes[0].fields;assert.equal(changes.find(f=>f.field==='status').after,'cancelled');
});
