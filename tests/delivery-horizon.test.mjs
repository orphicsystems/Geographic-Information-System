/** Clock-crossing regressions use authored in-memory rows and real HTTP/MCP
 * adapters. They exercise read delivery, not native admission/source rights. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {createServer} from '../services/query-api/server.mjs';
import {createMcp} from '../services/query-api/mcp.mjs';
import {documentRequest,sha} from '../adapters/persistent-ledger.mjs';
import {digest} from '../contracts/codec.ts';
import {recordClosure,describeLineage} from '../services/pipeline/lineage.mjs';
import {recordedPacketContext,reopenRecordedPacket} from '../services/pipeline/packets.mjs';
import {attachRecordedPackets} from '../services/query-api/recorded-packets.mjs';
import {assembleNativePacket} from '../services/query-api/retrieval-packet.mjs';

const START=Date.parse('2026-10-20T12:00:00Z'),SOON=START+500,LATER=START+60000;
const PAST='2026-10-19T00:00:00Z',iso=ms=>new Date(ms).toISOString();
function serializationFixture(t,{cross=true}={}){
 t.mock.timers.enable({apis:['Date'],now:START});
 let armed=false;
 const value=new Proxy({schema:'fixture:private-evidence',secret:'original-authored-sample'},{
  ownKeys(target){if(armed&&cross)t.mock.timers.setTime(SOON);return Reflect.ownKeys(target);},
 });
 return {async evidence(){armed=false;return value;},async authorizeDelivery(){armed=true;return Object.freeze({validUntil:SOON});}};
}
for(const cross of [true,false])test('HTTP checks the returned access horizon after serialization: '+cross,{timeout:10000},async t=>{
 const server=createServer(serializationFixture(t,{cross}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/v1/evidence?id=fixture:one');
  assert.equal(response.status,cross?403:200);
  const body=await response.json();
  if(cross){assert.equal(body.code,'rights-blocked');assert.equal(Object.hasOwn(body,'secret'),false);}
  else assert.equal(body.secret,'original-authored-sample');
 }finally{await new Promise(resolve=>server.close(resolve));}
});
for(const cross of [true,false])test('MCP checks the returned access horizon after serialization: '+cross,{timeout:10000},async t=>{
 const server=createMcp(serializationFixture(t,{cross}));
 const client=new Client({name:'delivery-horizon-fixture',version:'1'},{capabilities:{}});
 const [clientTransport,serverTransport]=InMemoryTransport.createLinkedPair();
 try{
  await server.connect(serverTransport);await client.connect(clientTransport);
  const response=await client.callTool({name:'wls_evidence',arguments:{id:'fixture:one'}});
  assert.equal(response.isError,cross);
  const body=JSON.parse(response.content[0].text);
  if(cross){assert.equal(body.code,'rights-blocked');assert.equal(Object.hasOwn(body,'secret'),false);}
  else assert.equal(body.secret,'original-authored-sample');
 }finally{await client.close();await server.close();}
});

async function packetFixture(t,{sourceDisplayUntil=LATER,sourceBytesUntil=LATER,authoredBytesUntil=LATER}={}){
 t.mock.timers.enable({apis:['Date'],now:START});
 const records=new Map();let hook=async()=>{};
 function doc(id,kind,value,metadata={}){
  const bytes=Buffer.from(JSON.stringify(value)),request=documentRequest({id,kind,bytes,metadata,
   publishedAt:PAST,capturedAt:PAST,availableAt:PAST,ruledAt:PAST,authority:'fixture:horizon-author',
   conditions:['Authored clock-crossing fixture only.'],rightsDecision:'PERMITTED'});
  records.set(id,{bytes,row:{recordId:id,predicate:kind,data:{candidate:request.candidate,ruling:{ruledAt:PAST}}}});
 }
 const gate=expiresAt=>({state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:'fixture:horizon-author',
  rightsVersion:'fixture:1',reviewedAt:PAST,effectiveFrom:PAST,expiresAt:iso(expiresAt)});
 const qualification=(sourceId,displayUntil,bytesUntil)=>({sourceId,allowedProducts:['corridor'],
  gates:Object.fromEntries(['retention','transformation','internal-display','redistribution'].map(action=>[
   action,gate(action==='redistribution'?bytesUntil:displayUntil),
  ]))});
 doc('fixture:terms','wls:source-terms',{scope:'Authored in-memory fixture'});
 doc('fixture:source-rights','wls:rights-qualification',qualification('fixture:source',sourceDisplayUntil,sourceBytesUntil));
 doc('fixture:target','wls:authored-test',{sample:'original'},
  {accessBinding:{qualificationRef:'fixture:source-rights',sourceId:'fixture:source'}});
 doc('fixture:authored-terms','wls:source-terms',{scope:'Separate authored fixture terms'});
 const all=['fixture:terms','fixture:source-rights','fixture:target','fixture:authored-rights','fixture:authored-terms'];
 doc('fixture:authored-rights','wls:rights-qualification',{
  ...qualification('wls:authored-documents',LATER,authoredBytesUntil),
  gates:Object.fromEntries(Object.entries(qualification('wls:authored-documents',LATER,authoredBytesUntil).gates).map(([action,g])=>[action,{...g,reviewedTermsRef:'fixture:authored-terms'}])),recordRefs:all,referenceRefs:all,
 });
 const ledger={
  async read(id){await hook(id);const item=records.get(id);if(!item)throw Error('fixture-missing');return {row:item.row,bytes:Buffer.from(item.bytes)};},
  async list(){return [...records].map(([id,item])=>({id,kind:item.row.predicate,availableAt:PAST,admittedAt:PAST}));},
 };
 const targetRefs=['fixture:target'],roots=[...targetRefs,'fixture:authored-rights'];
 const closure=await recordClosure(ledger,roots,PAST),artifactsHex=Object.fromEntries([...closure.records].map(([id,item])=>[id,item.bytes.toString('hex')]));
 const body={schema:'wls.recorded-evidence-packet.v1',product:'corridor',inputCutoff:PAST,viewCutoff:PAST,
  targetRefs,verificationRefs:[],correctionRefs:[],authoredQualificationRef:'fixture:authored-rights',createdAt:PAST,
  policyEpochAtBuild:'fixture:unused-build-epoch',executionBindings:[],
  manifest:[...closure.records].sort(([a],[b])=>a.localeCompare(b)).map(([id,item])=>({
   id,kind:item.row.predicate,digest:sha(item.bytes),sizeBytes:item.bytes.length,included:true,disposition:'qualified-scope',
   sourceQualificationRefs:['fixture:authored-rights','fixture:authored-terms'].includes(id)?[]:['fixture:source-rights'],availableAt:PAST,admittedAt:PAST,
  })),artifactsHex,lineage:describeLineage(closure,roots,PAST),externalDelivery:false,physicalTruthAttested:false,limitations:['Authored fixture.']};
 const packet={...body,packetDigest:digest(body)},id='wls:packet:'+packet.packetDigest.slice(7);
 doc(id,'wls:recorded-evidence-packet',packet,{inputRefs:roots,product:'corridor',inputCutoff:PAST,viewCutoff:PAST});
 return {ledger,id,records,arm(next){hook=next;}};
}
test('packet context carries the first source grant across a later authored-grant read',async t=>{
 const f=await packetFixture(t,{sourceDisplayUntil:SOON}),context=await recordedPacketContext(f.ledger,f.id);
 f.arm(async id=>{if(id==='fixture:authored-rights')t.mock.timers.setTime(SOON);});
 await assert.rejects(context.authorizeContext(),error=>error.code==='rights-blocked');
});
for(const grant of ['source','authored'])test('included packet '+grant+' redistribution expiry survives later context awaits',async t=>{
 const f=await packetFixture(t,grant==='source'?{sourceBytesUntil:SOON}:{authoredBytesUntil:SOON});
 const reopened=await reopenRecordedPacket(f.ledger,f.id);
 await reopened.authorizeDelivery();
 f.arm(async id=>{if(id==='fixture:authored-rights')t.mock.timers.setTime(SOON);});
 await assert.rejects(reopened.authorizeDelivery(),error=>error.code==='rights-blocked');
});
test('recorded packet attachment returns the original earliest current permit',async t=>{
 const f=await packetFixture(t,{sourceBytesUntil:SOON});
 const reader=attachRecordedPackets({},f.ledger,{packetRefs:{corridor:f.id}}),packet=await reader.dossier('corridor');
 assert.equal((await reader.authorizeDelivery(packet)).validUntil,SOON);
 t.mock.timers.setTime(SOON);
 await assert.rejects(reader.authorizeDelivery(packet),error=>error.code==='rights-blocked');
});
test('native packet byte checks expose redistribution expiry synchronously',async t=>{
 const f=await packetFixture(t,{sourceBytesUntil:SOON});
 const q=f.records.get('fixture:source-rights'),policy=JSON.parse(q.bytes.toString());
 policy.allowedPurposes=['fixture:horizon'];q.bytes=Buffer.from(JSON.stringify(policy));q.row.data.candidate.provenance.artifactDigest=sha(q.bytes);
 const ref=id=>({id,revision:sha(f.records.get(id).bytes)});
 const selected=ref('fixture:target'),rights=ref('fixture:source-rights');
 const frozen={records:[{record:selected,kind:'wls:authored-test'},{record:rights,kind:'wls:rights-qualification'}],
  documents:[{record:selected,text:'original',embedding:null}],prerequisites:[{source:selected,target:rights,role:'execution-input'}]};
 const result=await assembleNativePacket(f.ledger,frozen,[selected],{product:'corridor',purpose:'fixture:horizon',cutoff:PAST,createdAt:iso(START)});
 const permit=result.authorizeBytes();assert.equal(permit instanceof Promise,false);assert.equal(permit.validUntil,SOON);
 t.mock.timers.setTime(SOON);assert.throws(()=>result.authorizeBytes(),/REDISTRIBUTION|access/);
});
