import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {retainDocument} from '../services/pipeline/runtime.mjs';
import {inspectAttachmentRetained,reopenAttachmentRetained} from '../services/pipeline/attachments.mjs';
const at='2026-10-19T00:00:00Z',cutoff='2026-10-19T01:00:00Z',purpose='fixture-attachment-inspection',authority='fixture:reviewer';
const conditions=['Authored technical fixture only; no actual source authorization.'];
const request={inputRef:'fixture:attachment',product:'procurement',purpose,cutoff,authority,conditions};

async function fixture(t,{raw=Buffer.from('Original français\r\n2 mm\n'),mediaType='text/plain',rights={}}={}){
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-10-19T12:00:00Z')});
 const root=await mkdtemp('/tmp/wls-attachment-');let ledger=await openLedger(root);
 const doc=(id,kind,bytes,metadata={})=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(bytes)?bytes:Buffer.from(JSON.stringify(bytes)),metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
 await doc('fixture:terms','wls:source-terms',Buffer.from('Technical fixture terms.'));
 await doc('fixture:rights','wls:rights-qualification',{sourceId:'fixture:source',recordRefs:['fixture:attachment'],allowedProducts:['procurement'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,{...gate,...rights}])),...rights.qualification});
 await doc('fixture:attachment','wls:source-attachment',raw,{mediaType,purpose,accessBinding:{qualificationRef:'fixture:rights',sourceId:'fixture:source'}});
 t.after(async()=>{await ledger.close();await rm(root,{recursive:true,force:true});});
 return {get ledger(){return ledger;},doc,async restart(){await ledger.close();ledger=await openLedger(root);return ledger;}};
}

test('retained attachment inspection keeps original text and exact NCP identities across restart and reopen',async t=>{
 // Authored one-member ZIP, not a captured source document.
 const raw=Buffer.from('UEsDBBQAAAAIAAAAIVwKQJEKGwAAABkAAAAMAAAAbG90L3NwZWMudHh08y/KTM/MS8xRSCtKzDu8PDGzmJfLSCE3lwsAUEsBAhQDFAAAAAgAAAAhXApAkQobAAAAGQAAAAwAAAAAAAAAAAAAAIABAAAAAGxvdC9zcGVjLnR4dFBLBQYAAAAAAQABADoAAABFAAAAAAA=','base64');
 const f=await fixture(t,{raw,mediaType:'application/zip'}),first=await inspectAttachmentRetained(f.ledger,request);
 assert.equal(first.status,'completed');
 const output=first.occurrence.result.data.nativeOutput;
 assert.equal(output.status,'extracted');assert.equal(output.members[0].text,'Original français\r\n2 mm\n');
 assert.equal(output.members[0].locator.byteSpace,'decoded-zip-member');
 assert.equal(output.members[0].locator.memberPath,'lot/spec.txt');
 const count=(await f.ledger.list()).length;await f.restart();
 const reopened=await reopenAttachmentRetained(f.ledger,{id:first.id,product:'procurement',purpose});
 assert.equal(reopened.execution.execution_id,first.occurrence.execution.execution_id);
 assert.equal(reopened.result.result_id,first.occurrence.result.result_id);
 assert.equal((await f.ledger.list()).length,count,'Reopen performs no admission or execution');
 await assert.rejects(reopenAttachmentRetained(f.ledger,{id:first.id,product:'procurement',purpose:'wrong'}),/REOPEN_SCOPE/);
 const next=await inspectAttachmentRetained(f.ledger,request);
 assert.notEqual(next.id,first.id,'Explicit execution creates a new native occurrence');
 t.mock.timers.setTime(Date.parse('2027-01-01T00:00:00Z'));
 await assert.rejects(reopenAttachmentRetained(f.ledger,{id:first.id,product:'procurement',purpose}),/CURRENT_ACCESS_FENCE/);
 t.mock.timers.setTime(Date.parse('2026-10-19T12:00:00Z'));
 await f.doc('fixture:revoke','wls:rights-revocation',{qualificationRef:'fixture:rights',reason:'Technical revocation'});
 await assert.rejects(reopenAttachmentRetained(f.ledger,{id:first.id,product:'procurement',purpose}),/CURRENT_ACCESS_FENCE/);
 await assert.rejects(inspectAttachmentRetained(f.ledger,request),/CURRENT_ACCESS_FENCE/);
});

test('maximum escaped attachment fits the actual sealed pipeline and retained reopen wire',async t=>{
 const f=await fixture(t,{raw:Buffer.from('"\\\n\t'.repeat(4096))});
 const first=await inspectAttachmentRetained(f.ledger,request);
 assert.equal(first.status,'completed');assert.equal(first.occurrence.result.data.nativeOutput.status,'extracted');
 const reopened=await reopenAttachmentRetained(f.ledger,{id:first.id,product:'procurement',purpose});
 assert.equal(reopened.result.result_id,first.occurrence.result.result_id);
 assert.equal(reopened.result.data.nativeOutput.members[0].byteLength,16384);
});

test('attachment authority, purpose, historical rights and record scope refuse before NCP execution',async t=>{
 const f=await fixture(t,{rights:{effectiveFrom:'2026-10-19T02:00:00Z'}}),count=(await f.ledger.list()).length;
 await assert.rejects(inspectAttachmentRetained(f.ledger,{...request,authority:''}),/AUTHOR_SCOPE/);
 await assert.rejects(inspectAttachmentRetained(f.ledger,{...request,purpose:'wrong'}),/DEPENDENCY_SCOPE/);
 await assert.rejects(inspectAttachmentRetained(f.ledger,request),/HISTORICAL_RIGHTS/);
 assert.equal((await f.ledger.list()).length,count);
});

test('attachment qualification must include the exact immutable record',async t=>{
 const f=await fixture(t,{rights:{qualification:{recordRefs:['fixture:other']}}});
 await assert.rejects(inspectAttachmentRetained(f.ledger,request),/QUALIFICATION_SCOPE/);
 assert.equal((await f.ledger.list()).filter(r=>r.kind==='wls:ncp-occurrence').length,0);
});

test('PDF quarantine and cancellation retain distinct inspectable outcomes',async t=>{
 const f=await fixture(t,{raw:Buffer.from('%PDF-1.7\nfixture only'),mediaType:'application/pdf'});
 const quarantined=await inspectAttachmentRetained(f.ledger,request);
 assert.equal(quarantined.status,'completed');
 assert.equal(quarantined.occurrence.result.data.nativeOutput.status,'quarantined');
 assert.equal(quarantined.occurrence.result.data.nativeOutput.reason,'attachment-pdf-not-enabled');
 assert.deepEqual(quarantined.occurrence.result.data.nativeOutput.members,[]);
 const controller=new AbortController();controller.abort();
 const cancelled=await inspectAttachmentRetained(f.ledger,{...request,signal:controller.signal});
 assert.equal(cancelled.status,'refused');assert.equal(cancelled.disposition,'cancelled');assert.equal(cancelled.occurrence.result,null);
 const reopened=await reopenAttachmentRetained(f.ledger,{id:cancelled.id,product:'procurement',purpose});
 assert.equal(reopened.result,null);assert.equal(reopened.execution.execution_id,cancelled.occurrence.execution.execution_id);
});

test('policy change during outcome retention preserves occurrence but refuses its delivery',async t=>{
 const f=await fixture(t);
 const changing={...f.ledger,async admit(input){const result=await f.ledger.admit(input);await f.doc('fixture:revoke','wls:rights-revocation',{qualificationRef:'fixture:rights',reason:'Revoked while retaining'});return result;}};
 await assert.rejects(inspectAttachmentRetained(changing,request),/CURRENT_ACCESS_FENCE/);
 const occurrences=(await f.ledger.list()).filter(r=>r.kind==='wls:ncp-occurrence');assert.equal(occurrences.length,1);
 await assert.rejects(reopenAttachmentRetained(f.ledger,{id:occurrences[0].id,product:'procurement',purpose}),/CURRENT_ACCESS_FENCE/);
});

test('explicit pinned PDF profile retains page derivation and reopens exact identities after restart',async t=>{
 const raw=await readFile(new URL('../fixtures/source-schema/authored-static.pdf',import.meta.url));
 const f=await fixture(t,{raw,mediaType:'application/pdf'});
 const inspected=await inspectAttachmentRetained(f.ledger,{...request,profile:'wls.attachment.inspect-pdf.v1'});
 assert.equal(inspected.status,'completed');
 const output=inspected.occurrence.result.data.nativeOutput;
 assert.equal(output.status,'extracted');assert.equal(output.members[0].text,'Authored technical fixture: Original 2 mm');
 assert.equal(output.members[0].locator.byteSpace,'derived-pdf-page-text');
 assert.equal(output.members[0].locator.pageNumber,1);assert.notEqual(output.members[0].contentDigest,output.sourceDigest);
 const count=(await f.ledger.list()).length;await f.restart();
 const reopened=await reopenAttachmentRetained(f.ledger,{id:inspected.id,product:'procurement',purpose});
 assert.equal(reopened.result.result_id,inspected.occurrence.result.result_id);assert.equal((await f.ledger.list()).length,count);
 await f.doc('fixture:revoke','wls:rights-revocation',{qualificationRef:'fixture:rights',reason:'Technical revocation'});
 await assert.rejects(reopenAttachmentRetained(f.ledger,{id:inspected.id,product:'procurement',purpose}),/CURRENT_ACCESS_FENCE/);
});
