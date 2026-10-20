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
test('pinned geometry v2 displays full line, parent and scope without changing v1 interpretation',()=>{
 const first=annotationRevision(null,draft()),view={product:'corridor',cutoff:'2026-10-18T17:00:00Z',projectionId:'fixture:projection',projectionRef:null,dataMode:'synthetic-main'};
 const next=annotationRevision(first,{...draft(),schema:'wls.annotation-edit.v2',parentRevision:0,parentRef:first.assertionId,coordinateUnits:'degrees',view,geometry:{type:'LineString',coordinates:[[-81,43],[-80,44]]}});
 const row=pinnedAnnotationRows([next],['row:original'],[next.assertionId])[0];assert.equal(row.geometry.type,'LineString');assert.equal(row.parentRef,first.assertionId);assert.deepEqual(row.view,view);assert.equal(row.longitude,null);
 assert.throws(()=>pinnedAnnotationRows([{...next,coordinateUnits:'m'}],['row:original'],[next.assertionId]),/binding/);
});
