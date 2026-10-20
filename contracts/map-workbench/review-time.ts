/** Original pinned reviewer testimony at an independently selected time. */
import {domainGraph} from './domain-graph.ts';
import {retainedInstant,type ScientificScope} from './scientific.ts';
import {jsonWire} from '../json-wire.ts';
const bytes=(s:string)=>new TextEncoder().encode(s);
const order=(a:string,b:string)=>{
 const x=bytes(a),y=bytes(b);
 for(let i=0;i<Math.min(x.length,y.length);i++)if(x[i]!==y[i])return x[i]-y[i];return x.length-y.length;
};
export function reviewAt(graph:unknown,scope:ScientificScope,effectiveAt:string){
 const g=domainGraph(graph,scope),instant=retainedInstant(effectiveAt);
 const byId=new Map<string,any>(g.reviewHistory.map((r:any)=>[r.id,r]));
 const grouped=new Map<string,any[]>();
 for(const r of g.reviewHistory){const group=grouped.get(r.scopeKey)??[];group.push(r);grouped.set(r.scopeKey,group);}
 const scopes=[...grouped].sort(([a],[b])=>order(a,b)).map(([scopeKey,reviews])=>{
  const eligible=reviews.filter(r=>retainedInstant(r.effectiveFrom)<=instant&&(r.effectiveTo===null||instant<retainedInstant(r.effectiveTo)));
  const superseded=new Set<string>(eligible.flatMap(r=>r.supersedesRefs));
  const headRefs=eligible.filter(r=>!superseded.has(r.id)).map(r=>r.id).sort(order);
  return {scopeKey,pinnedRefs:reviews.map(r=>r.id).sort(order),eligibleRefs:eligible.map(r=>r.id).sort(order),headRefs,
   omittedPredecessorRefs:[...new Set<string>(reviews.flatMap(r=>r.supersedesRefs).filter(id=>!byId.has(id)))].sort(order),
   status:headRefs.length>1?'conflicting-pinned-reviews':headRefs.length===0?'no-effective-pinned-review':byId.get(headRefs[0]).status+'-testimony'};
 });
 const result={schema:'wls.original-review-time.v1',scope:{...scope},purpose:g.purpose,effectiveAt,
  coverage:'owner-pinned-review-roots',physicalTruthAttested:false,scopes,
  relations:g.relations.map((e:any)=>({relationRef:e.id,
   scopes:[...new Set<string>(e.reviewRefs.map((id:string)=>byId.get(id).scopeKey))].sort(order).map(key=>{
    const group=scopes.find(s=>s.scopeKey===key)!;
    return {scopeKey:key,status:group.headRefs.length===1&&!byId.get(group.headRefs[0]).relationRefs.includes(e.id)
     ?'active-scope-head-for-another-relation':group.status};
   }),
  }))};
 jsonWire(result);return result;
}
