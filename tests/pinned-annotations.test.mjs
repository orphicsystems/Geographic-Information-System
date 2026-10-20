import test from 'node:test';
import assert from 'node:assert/strict';
import {annotationRevision} from '../contracts/map-workbench/state.ts';
import {pinnedAnnotationRows} from '../apps/map-workbench/pinned-annotations.ts';
const draft=()=>({id:'draft:fixture',parentRevision:null,author:'fixture:author',reason:'Original interpretation',geometry:{type:'Point',coordinates:[-0,42]},frame:'EPSG:4326/lon-lat',evidenceRefs:['row:original'],status:'draft'});
test('pinned annotation inspection preserves exact revision, signed-zero coordinates and evidence selection',()=>{
 const original=annotationRevision(null,draft());
 const updated=annotationRevision({id:original.id,revision:0},{...draft(),parentRevision:0,reason:'Later interpretation'});
 const row=pinnedAnnotationRows([original],['row:original'],[original.assertionId])[0];
 assert.equal(row.reason,'Original interpretation');assert.equal(row.revision,0);assert.equal(row.ref,original.assertionId);
 assert.notEqual(row.ref,updated.assertionId);assert(Object.is(row.longitude,-0));assert.deepEqual(row.evidenceRefs,['row:original']);
 assert.equal(pinnedAnnotationRows([updated],['row:original'],[updated.assertionId])[0].revision,1);
 assert.throws(()=>pinnedAnnotationRows([updated],['row:original'],[original.assertionId]),/binding/);
});
test('malformed, wrong-projection and duplicate pinned annotation displays refuse',()=>{
 const original=annotationRevision(null,draft());
 for(const patch of [{revision:1},{canonicalAdmission:true},{frame:'surveyed'},{transientHandle:7}]){
  assert.throws(()=>pinnedAnnotationRows([{...original,...patch}],['row:original'],[original.assertionId]));
 }
 assert.throws(()=>pinnedAnnotationRows([original],['row:other'],[original.assertionId]),/binding/);
 assert.throws(()=>pinnedAnnotationRows([original,original],['row:original'],[original.assertionId,original.assertionId]),/revision/);
 assert.throws(()=>pinnedAnnotationRows(Array(33).fill(original),['row:original'],Array(33).fill(original.assertionId)),/budget/);
});
