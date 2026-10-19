/** World-validity selection over the already authorized computational DAG.
 * Availability/current access still apply to every prerequisite. Only named
 * domain subjects, not artifacts/policies/executions, have world-valid time.
 */
import {parseTime} from './query.mjs';
import {readFileSync} from 'node:fs';
import {z} from 'zod';
const validitySchema=z.fromJSONSchema(JSON.parse(readFileSync(new URL('../../contracts/json-schema/wls.retrieval-validity.v1.json',import.meta.url),'utf8')));
export const TEMPORAL_PROFILE='wls:retrieval-temporal-cpu.v1';
export const DEPENDENCY_ROLES=['derived-from','extracted-from','execution-input','model-input'];
const fields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
export const worldSubject=r=>['wls:retrieval-node','wls:retrieval-relation'].includes(r.kind);
export function validityDescriptor(value,declared){
 if(!value||!Object.hasOwn(value,'effective_from')||!Object.hasOwn(value,'effective_to'))throw Error('validity-subject-contract');
 const start=value.effective_from,end=value.effective_to;
 if(start!==null)parseTime(start);if(end!==null)parseTime(end);
 if(start===null&&end!==null||start!==null&&end!==null&&parseTime(end)<=parseTime(start))throw Error('validity-interval');
 if(declared===undefined)return {start,end,end_kind:end===null?'declared-open':'declared'};
 validitySchema.parse(declared);
 if(!fields(declared,['schema','start','end','end_kind'])||declared.schema!=='wls.retrieval-validity.v1'||declared.start!==start||declared.end!==end||!['declared','declared-open','unknown'].includes(declared.end_kind)||end!==null&&declared.end_kind!=='declared'||end===null&&declared.end_kind==='declared')throw Error('validity-native-binding');
 return {start,end,end_kind:declared.end_kind};
}
export function roleRegistry(record){
 const v=record?.value;
 if(record?.kind!=='wls:dependency-role-registry'||!v||v.schema!=='wls.dependency-role-registry.v1'||!fields(v.roles,DEPENDENCY_ROLES)||Object.values(v.roles).some(r=>!fields(r,['world_valid_required'])||typeof r.world_valid_required!=='boolean'))throw Error('validity-role-registry');
 return v.roles;
}
export function qualifiedWorldRoots(records,edges,{roots,required,roles,effective,budget=()=>{}}){
 const outgoing=new Map(),memo=new Map(),active=new Set();
 for(const e of edges){if(!Object.hasOwn(roles,e.role)||!records.has(e.source.id)||!records.has(e.target.id))throw Error('validity-dependency-binding');const a=outgoing.get(e.source.id)??[];a.push(e);outgoing.set(e.source.id,a);}
 const world=id=>{const r=records.get(id);if(!r)throw Error('validity-record-missing');if(!worldSubject(r))return {eligible:true,unknown:false};const v=r.validity;if(!v)throw Error('validity-descriptor-missing');const unknown=v.start===null||v.end_kind==='unknown';return {eligible:!unknown&&parseTime(v.start)<=effective&&(v.end===null||effective<parseTime(v.end)),unknown};};
 function dependencies(id){
  budget();if(memo.has(id))return memo.get(id);if(active.has(id))throw Error('validity-dependency-cycle');active.add(id);let eligible=true,unknown=false;
  for(const edge of outgoing.get(id)??[]){const target=roles[edge.role].world_valid_required?world(edge.target.id):{eligible:true,unknown:false},nested=dependencies(edge.target.id);eligible&&=target.eligible&&nested.eligible;unknown||=target.unknown||nested.unknown;}
  active.delete(id);const result={eligible,unknown};memo.set(id,result);return result;
 }
 const qualify=id=>{const a=world(id),b=dependencies(id);return {eligible:a.eligible&&b.eligible,unknown:a.unknown||b.unknown};};
 for(const id of required)if(!qualify(id).eligible)throw Error('validity-required-scope-unavailable');
 let unknown=false;const selected=[];
 for(const id of roots){const result=qualify(id);unknown||=result.unknown;if(result.eligible)selected.push(id);}
 const kept=new Set();function retain(id){budget();if(kept.has(id))return;kept.add(id);for(const e of outgoing.get(id)??[])retain(e.target.id);}
 for(const id of [...required,...selected])retain(id);
 return {selected:new Set(selected),kept,unknown};
}
