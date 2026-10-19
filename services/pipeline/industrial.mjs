/** Admitted industrial representations -> fixed FrameMapper rule -> native NCP.
 * Owner-only composition. No caller-supplied trusted context crosses this API.
 */
import {sha} from '../../adapters/persistent-ledger.mjs';
import {parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {parseTime} from '../query-api/query.mjs';
import {recordClosure,closureGuard,assertGuard,refs} from './lineage.mjs';
import {eligible,pipelineCall,pipelineBytes,retainDocument,requireExecutionAuthor} from './runtime.mjs';

const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const text=v=>typeof v==='string'&&v.length>0&&v.length<=256&&!v.includes('\0');
const sameRefs=(a,b)=>Array.isArray(a)&&a.length===new Set(a).size&&JSON.stringify([...a].sort())===JSON.stringify([...new Set(b)].sort());
export async function inspectIndustrialRetained(ledger,{inputRef,product,cutoff,authority,conditions,signal}){
 requireExecutionAuthor(authority,conditions);
 if(!['materials','corridor','procurement'].includes(product))throw Error('INDUSTRIAL_PRODUCT');
 const closure=await recordClosure(ledger,[inputRef],cutoff),guard=await closureGuard(ledger,closure,product,cutoff);
 const evidence=[],sources=new Map(),visited=new Set();let mode=null;
 function qualify(item){
  const m=item.row.data.candidate.assertion.metadata,b=m?.accessBinding,q=closure.records.get(b?.qualificationRef);
  if(!exact(b,['qualificationRef','sourceId'])||q?.row.predicate!=='wls:rights-qualification')throw Error('INDUSTRIAL_ACCESS_BINDING');
  const d=parseStrict(q.bytes.toString('utf8'));
  if(!Array.isArray(d.recordRefs)||!d.recordRefs.includes(item.row.recordId)||!d.allowedPurposes?.includes('industrial-representation-inspection'))throw Error('INDUSTRIAL_QUALIFICATION_SCOPE');
  for(const action of ['access','retention','transformation','internal-display'])for(const at of [parseTime(cutoff),Date.now()])if(!eligible(d,b.sourceId,product,action,at))throw Error('INDUSTRIAL_RIGHTS_BLOCKED');
  return b.sourceId;
 }
 const visiting=new Set();
 function visit(id){
  if(visiting.has(id))throw Error('INDUSTRIAL_DEPENDENCY_CYCLE');if(visited.has(id))return;
  if(visited.size+visiting.size>=64)throw Error('INDUSTRIAL_EVIDENCE_LIMIT');visiting.add(id);
  const item=closure.records.get(id);
  if(item?.row.predicate!=='wls:industrial-evidence')throw Error('INDUSTRIAL_EVIDENCE_RECORD');
  const d=parseStrict(item.bytes.toString('utf8')),m=item.row.data.candidate.assertion.metadata,sourceId=qualify(item);
  if(!exact(d,['schema','sourceProfileRef','artifactRef','sourceVersion','mode','subjectClass','evidenceClass','dependencyRefs','subjectRef','times','payload'])||d.schema!=='wls.industrial-evidence.v1'||!text(d.sourceVersion)||!text(d.artifactRef)||!text(d.sourceProfileRef)||!Array.isArray(d.dependencyRefs)||d.dependencyRefs.length>32||(d.dependencyRefs.length&&!refs(d.dependencyRefs,32))||!sameRefs(m.inputRefs,[d.artifactRef,d.sourceProfileRef,...d.dependencyRefs]))throw Error('INDUSTRIAL_EVIDENCE_BINDING');
  const profile=closure.records.get(d.sourceProfileRef);
  if(profile?.row.predicate!=='wls:industrial-source-profile'||qualify(profile)!==sourceId)throw Error('INDUSTRIAL_SOURCE_PROFILE');
  const p=parseStrict(profile.bytes.toString('utf8'));
  if(!exact(p,['schema','sourceId','accessClass','adapter','yields','mode'])||p.schema!=='wls.industrial-source-profile.v1'||p.sourceId!==sourceId||p.mode!==d.mode||!['operational','synthetic'].includes(p.mode)||!['open','registered','licensed'].includes(p.accessClass)||!text(p.adapter)||!Array.isArray(p.yields)||!p.yields.length||p.yields.length>6||p.yields.some(y=>!['entity','observation','flow','event','dependency','capacity'].includes(y))||new Set(p.yields).size!==p.yields.length)throw Error('INDUSTRIAL_SOURCE_PROFILE');
  const source={sourceId:p.sourceId,accessClass:p.accessClass,adapter:p.adapter,yields:p.yields};
  // A source ID cannot silently select one of two conflicting profile revisions.
  if(sources.has(sourceId)&&sources.get(sourceId).ref!==d.sourceProfileRef)throw Error('INDUSTRIAL_SOURCE_PROFILE_CONFLICT');
  sources.set(sourceId,{ref:d.sourceProfileRef,source});if(sources.size>32)throw Error('INDUSTRIAL_SOURCE_LIMIT');
  if(mode!==null&&mode!==d.mode)throw Error('INDUSTRIAL_MODE_MISMATCH');mode=d.mode;
  const raw=closure.records.get(d.artifactRef),rawMeta=raw?.row.data.candidate.assertion.metadata;
  if(!raw||qualify(raw)!==sourceId||!['wls:collector-document','wls:authored-declaration'].includes(raw.row.predicate)||rawMeta.inputRefs?.length||rawMeta.rawRecordRef||rawMeta.qualificationRecordRef)throw Error('INDUSTRIAL_ORIGINAL_ARTIFACT_REQUIRED');
  if(d.mode==='operational'&&(raw.row.predicate!=='wls:collector-document'||rawMeta.capture?.sourceId!==sourceId||rawMeta.capture.artifactDigest!==sha(raw.bytes)))throw Error('INDUSTRIAL_CAPTURE_REQUIRED');
  // Retrieval clock comes from immutable capture metadata, never from a payload
  // assertion that could freshen or backdate the same source bytes.
  const received=rawMeta.capture?.receivedAt??raw.row.data.candidate.provenance.capturedAt;
  if(!d.times||parseTime(d.times.retrievedAt)!==parseTime(received)||parseTime(received)>parseTime(raw.row.data.candidate.knownAt)||parseTime(received)>parseTime(raw.row.data.ruling.ruledAt))throw Error('INDUSTRIAL_RECEIPT_CLOCK_BINDING');
  for(const ref of d.dependencyRefs)visit(ref);
  evidence.push({evidenceId:id,artifactId:d.artifactRef,sourceId,sourceVersion:d.sourceVersion,mode:d.mode,subjectClass:d.subjectClass,evidenceClass:d.evidenceClass,dependencies:d.dependencyRefs,subjectRef:d.subjectRef,times:d.times,payload:d.payload});
  visiting.delete(id);visited.add(id);
 }
 visit(inputRef);
 const operation='wls.framemapper.inspect-industrial.v1',payload={schema:'wls.framemapper-industrial-request.v1',inputRef,mode,sources:[...sources.values()].map(v=>v.source),evidence};
 // Bound the complete trusted transport before starting a native occurrence.
 if(Buffer.byteLength(jsonWire(payload))>1048576)throw Error('INDUSTRIAL_INPUT_LIMIT');
 await assertGuard(ledger,guard);
 const occurrence=await pipelineCall({action:'analyze',operation,inputRefs:[inputRef],payload},{signal});
 const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),metadata:{inputRefs:[inputRef],product,cutoff,operation,nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 await assertGuard(ledger,guard);return {...saved,status:occurrence.execution.status,occurrence};
}
