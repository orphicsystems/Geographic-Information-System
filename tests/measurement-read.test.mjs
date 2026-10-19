import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync}from'node:fs';
import {fixtureReader}from'../services/query-api/query.mjs';import {measurementReader}from'../services/query-api/measurement.mjs';import {read}from'../services/query-api/read-surface.mjs';import {digest}from'../contracts/codec.ts';
const source=readFileSync(new URL('../fixtures/synthetic/investigations.json',import.meta.url),'utf8');
const inspector=JSON.parse(readFileSync(new URL('../fixtures/followup/inspector.json',import.meta.url),'utf8'));
test('three public products keep original projections and get separately identified scoped v2 inspectors with no worker',()=>{
 const reader=fixtureReader(source);Object.assign(reader,measurementReader(reader,inspector));
 for(const product of ['materials','corridor','procurement']){
  const p=reader.query(new URLSearchParams({product})),before=digest(p);assert.ok(p.rows.length);
  const v=read(reader,'wls_measurement_context',{product,cutoff:p.cutoff,id:p.rows[0].id});
  assert.equal(v.cutoff,p.cutoff);assert.equal(v.projectionId,p.id);assert.equal(v.selectionId,p.rows[0].id);
  assert.equal(v.uncertainty.kind,'unknown');assert.equal(v.uncertainty.covariance,null);assert.equal(digest(p),before);
  assert.throws(()=>reader.measurement({product,cutoff:'2026-10-18T01:00:00Z',id:p.rows[0].id}),/unavailable/);
 }
});
test('four retained scientific contexts reopen read-only and reject execution arguments or digest substitution',()=>{
 const reader=fixtureReader(source);Object.assign(reader,measurementReader(reader,inspector));
 for(const walkthrough of ['public','supplier','geoai','geometry']){
  const one=read(reader,'wls_measurement_context',{walkthrough}),two=read(reader,'wls_measurement_context',{walkthrough});
  assert.deepEqual(one,two);assert.ok(one.context.verificationScope);
 }
 assert.equal(reader.measurement({walkthrough:'geoai'}).context.uncertainty.kind,'model-score');
 assert.throws(()=>reader.measurement({walkthrough:'supplier',execute:true}));
 const bad=structuredClone(inspector);bad.walkthroughs[0].context.uncertainty.kind='standard-error';assert.throws(()=>measurementReader(reader,bad),/integrity/);
});
