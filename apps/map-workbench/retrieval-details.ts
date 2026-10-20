/** Presentation of already delivered artifacts. No fetch, admission or execution. */
import {graphPaths} from '../../contracts/retrieval/graph-paths.ts';
import {renderGraphPaths} from './graph-paths.ts';
export function readDetails(result:any,artifact:any,mapping:any=null,sidecar:any=null){
 if(!result||!Array.isArray(result.outputs)||result.outputs.length>16)throw Error('read-result-shape');
 const ref=result.outputs[0]?.ref;if(!ref)return {records:[],packet:null,bindings:[],graph:null};
 if(artifact?.schema!=='wls.retrieval-artifact.v1'||artifact.id!==ref)throw Error('read-artifact-binding');
 const p=artifact.value,adapter=result.evidence_packet_adapter;
 if(!adapter){const records=p.record_refs??p.generation_candidates??[];if(!Array.isArray(records)||records.length>40)throw Error('read-record-budget');return {records,packet:null,bindings:[],graph:graphPaths(result,artifact)};}
 if(adapter.native_packet_ref!==ref||p.schema!=='wls.evidence-packet.v1'||p.packetDigest!==adapter.native_packet_digest||p.externalDelivery!==false||mapping?.id!==adapter.mapping_manifest_ref||sidecar?.id!==adapter.retrieval_sidecar_ref||mapping?.value?.schema!=='wls.retrieval-packet-mapping.v1'||mapping.value.native_packet_digest!==p.packetDigest||sidecar?.value?.schema!=='wls.retrieval-packet-sidecar.v1')throw Error('read-packet-binding');
 for(const k of ['normalized_request_ref','semantic_snapshot_ref','build_manifest_ref','current_access_attestation_ref','candidate_manifest_ref','exposure_manifest_ref'])if(sidecar.value[k]!==result[k])throw Error('read-sidecar-binding');
 if(sidecar.value.native_packet_ref!==ref||sidecar.value.native_packet_digest!==p.packetDigest||sidecar.value.mapping_manifest_ref!==mapping.id||!Array.isArray(p.manifest)||p.manifest.length>128||!Array.isArray(mapping.value.entries)||mapping.value.entries.length!==p.manifest.length||!Array.isArray(mapping.value.execution_bindings)||mapping.value.execution_bindings.length>16)throw Error('read-packet-membership');
 const seen=new Set();const records=p.manifest.map((e:any)=>{const m=mapping.value.entries.find((m:any)=>m.native_evidence_ref===e.id);if(!m||seen.has(e.id)||m.retrieval_record?.id!==e.id||m.retrieval_record.revision!==e.digest||m.byte_disposition!==e.disposition||!Array.isArray(m.source_anchors))throw Error('read-packet-revision');seen.add(e.id);return {...m.retrieval_record,included:e.included,disposition:e.disposition,sizeBytes:e.sizeBytes,rightsRef:e.rightsRef,anchors:m.source_anchors};});
 return {records,packet:p.packetDigest,bindings:mapping.value.execution_bindings,graph:null};
}
export function renderReadDetails(host:HTMLElement,detail:ReturnType<typeof readDetails>){
 host.replaceChildren();const note=document.createElement('p');note.textContent=detail.packet?'Retained packet · original bytes and reference-only exclusions are distinct. No external delivery, preparation or replay.':'Eligible retained candidate revisions · selection is not an exhaustive corpus count.';host.append(note);
 const table=document.createElement('table'),head=document.createElement('thead'),line=document.createElement('tr'),body=document.createElement('tbody');
 for(const label of ['Record','Revision','Byte disposition']){const th=document.createElement('th');th.scope='col';th.textContent=label;line.append(th);}head.append(line);table.append(head,body);
 for(const record of detail.records){const row=document.createElement('tr');for(const text of [record.id,record.revision,record.disposition??'Not an export view']){const cell=document.createElement('td');cell.textContent=String(text??'Unknown');row.append(cell);}body.append(row);}
 host.append(table);
 renderGraphPaths(host,detail.graph);
 for(const record of detail.records.filter((r:any)=>r.anchors)){const disclosure=document.createElement('details'),title=document.createElement('summary');title.textContent='Source locators and rights · '+record.id;disclosure.append(title);const content=document.createElement('pre');content.textContent=JSON.stringify({record:record.id,revision:record.revision,includedBytes:record.included,sizeBytes:record.sizeBytes,rightsRef:record.rightsRef,sourceAnchors:record.anchors},null,2);disclosure.append(content);host.append(disclosure);}
 if(detail.bindings.length){const title=document.createElement('h3');title.textContent='Original retained NCP identities · no replay';const p=document.createElement('pre');p.textContent=JSON.stringify(detail.bindings,null,2);host.append(title,p);}
}
