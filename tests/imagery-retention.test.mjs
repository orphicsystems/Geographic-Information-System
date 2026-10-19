import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {parseStrict,digest} from '../contracts/codec.ts';
import {jsonWire} from '../contracts/json-wire.ts';
import {retainDocument,reopenRetained} from '../services/pipeline/runtime.mjs';
import {analyzeImageryRetained} from '../services/pipeline/imagery.mjs';
const at='2026-10-19T01:00:00Z',authority='fixture:imagery-reviewer',purpose='fixture-imagery-baseline';
const conditions=['Authored pixel fixture; no genuine source, trained model, independent labels or physical claim.'];
test('Ledger-resolved paired imagery -> bounded NCP -> exact reopen and purpose revocation',{timeout:30000},async()=>{
 const root=await mkdtemp('/tmp/wls-imagery-');let ledger=await openLedger(root);
 const doc=async(id,kind,value,metadata={})=>retainDocument(ledger,{id,kind,bytes:Buffer.from(jsonWire(value)),metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 try{
  const p=parseStrict(execFileSync('.venv/bin/python',['-c',"import sys,json;sys.path.insert(0,'tests');from test_imagery_pipeline import payload;print(json.dumps(payload()))"],{encoding:'utf8'}));
  const bindings={before:'fixture:before',after:'fixture:after',model:'fixture:model'},inputRef='fixture:imagery-input';
  await doc('fixture:terms','wls:source-terms',{scope:'Author-owned test fixture only'});
  const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  await doc('fixture:rights','wls:rights-qualification',{sourceId:'fixture:imagery',recordRefs:[inputRef,...Object.values(bindings)],allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(k=>[k,gate]))});
  const accessBinding={sourceId:'fixture:imagery',qualificationRef:'fixture:rights'};
  for(const [role,id]of Object.entries(bindings)){const value=p[role];value.metadata.id=id;value.metadata.licenseReviewRef='fixture:rights';if(role!=='model'){value.preparationRef=id;value.metadata.cloudMaskRef=id;value.metadata.validPixelMaskRef=id;const {preparedDigest,...body}=value;value.preparedDigest=digest(body);}else value.metadata.offlineBundleRef=id;await doc(id,'wls:scientific-artifact',value,{accessBinding,purpose,inputRefs:[]});}
  const request={schema:'wls.retained-imagery-request.v1',operation:'wls.imagery.absolute-difference.v1',cutoff:at,purpose,bindings};
  await doc(inputRef,'wls:scientific-input',request,{accessBinding,purpose,inputRefs:Object.values(bindings)});
  const args={inputRef,product:'corridor',cutoff:at,authority,conditions};
  const first=await analyzeImageryRetained(ledger,args);assert.equal(first.status,'completed',JSON.stringify(first.occurrence));
  assert.equal(first.occurrence.result.data.nativeOutput.candidatePixels,2);
  const second=await analyzeImageryRetained(ledger,args);assert.notEqual(first.occurrence.execution.execution_id,second.occurrence.execution.execution_id);
  const before=(await ledger.list()).length;await ledger.close();ledger=await openLedger(root);
  assert.equal((await reopenRetained(ledger,first.id)).result.result_id,first.occurrence.result.result_id);assert.equal((await ledger.list()).length,before);
  await doc('fixture:revocation','wls:rights-revocation',{qualificationRef:'fixture:rights',reason:'Fixture revocation'});
  await assert.rejects(analyzeImageryRetained(ledger,args),/CURRENT_ACCESS/);assert.equal((await ledger.list()).length,before+1);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
