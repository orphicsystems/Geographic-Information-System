import {createHash} from 'node:crypto';
import {parseStrict,digest} from '../../contracts/codec.ts';
export class QueryError extends Error { constructor(code,message){super(message);this.code=code;} }
const fail=(code,message)=>{throw new QueryError(code,message);};
const sha=text=>'sha256:'+createHash('sha256').update(text).digest('hex');
export function parseTime(text) {
  if(typeof text!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(text)||!Number.isFinite(Date.parse(text))) fail('malformed','Explicit RFC3339 time required');
  // The fixture query precision is milliseconds. Finer requests are refused, not rounded.
  if(/\.\d{4,}/.test(text)) fail('unsupported','Sub-millisecond fixture cutoff unsupported');
  const local=text.match(/^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d):(\d\d)/);
  if(Number(local[2])>23||Number(local[3])>59||Number(local[4])>59||new Date(local[1]+'T00:00:00Z').toISOString().slice(0,10)!==local[1]) fail('malformed','Invalid calendar time');
  return Date.parse(text);
}
export function fixtureReader(raw) {
  const bundle=parseStrict(raw), seed=bundle.projection;
  if(seed.schemaId!=='wls.ProjectionEnvelope.v1'||seed.schemaVersion!=='1.0.0'||seed.dataMode!=='synthetic-main'||seed.canonicalAdmission!==false||seed.admissionRef!==null) fail('unsupported','Only synthetic v1 fixture input accepted');
  const ids=new Set();
  for(const row of seed.rows){
    if(ids.has(row.id)) fail('malformed','Duplicate row');ids.add(row.id);
    parseTime(row.availableAt);
    if(row.assertion.availableAt!==row.availableAt||row.assertion.clocks.usable.value!==row.availableAt) fail('malformed','Availability mismatch');
    if(row.summary!==row.assertion.value||row.summary!==row.assertion.support[0]?.exactText) fail('unavailable','Summary integrity mismatch');
    for(const support of row.assertion.support){
      const a=bundle.artifacts[support.artifactRef];
      if(!a||sha(a.text)!==support.digest||a.digest!==support.digest||a.text!==support.exactText) fail('unavailable','Fixture evidence failed integrity');
    }
  }
  const seedDigest=sha(raw);
  return {
    query(params,signal){
      if(signal?.aborted) fail('cancelled','Request cancelled');
      for(const key of params.keys()) if(!['product','cutoff','mode','effectiveAt','limit','cursor','snapshot'].includes(key)) fail('malformed','Unknown query parameter');
      for(const key of new Set(params.keys())) if(params.getAll(key).length!==1) fail('malformed','Duplicate query parameter');
      const product=params.get('product')??'corridor',cutoff=params.get('cutoff')??seed.cutoff,mode=params.get('mode')??'system-available-as-of';
      if(!['materials','corridor','procurement'].includes(product)) fail('malformed','Unknown product');
      if(!['system-available-as-of','current-retained','valid-at-system-as-of'].includes(mode)) fail('unsupported','Knowledge mode unsupported; no WHAT_THE_SOURCE_KNEW');
      const cutoffMs=parseTime(cutoff);
      if(mode==='current-retained'&&cutoff!==seed.cutoff) fail('malformed','Current fixture view uses its retained cutoff');
      const effectiveAt=params.get('effectiveAt');
      if((mode==='valid-at-system-as-of')!==Boolean(effectiveAt)) fail('malformed','Effective time belongs only to valid-at-system-as-of');
      const effective=effectiveAt?parseTime(effectiveAt):null;
      const limitText=params.get('limit')??'100';
      if(!/^[1-9][0-9]{0,2}$/.test(limitText)||Number(limitText)>100) fail('limit-exceeded','Page limit 1..100');
      const limit=Number(limitText), binding=digest({seedDigest,product,cutoff,mode,effectiveAt});
      const snapshot='fixture-projection:'+binding.slice(7);
      if(params.has('snapshot')&&params.get('snapshot')!==snapshot) fail('stale','Snapshot does not match query');
      let offset=0;
      if(params.has('cursor')){
        if(!params.has('snapshot')) fail('stale','Pagination requires snapshot');
        try{
          const token=params.get('cursor');if(token.length>1024||!/^[A-Za-z0-9_-]+$/.test(token)) throw Error();
          const cursor=parseStrict(Buffer.from(token,'base64url').toString('utf8'));
          if(Object.keys(cursor).sort().join(',')!=='binding,limit,offset'||cursor.binding!==binding||cursor.limit!==limit||!Number.isSafeInteger(cursor.offset)||cursor.offset<0) throw Error();
          offset=cursor.offset;
        }catch{fail('stale','Cursor binding mismatch');}
      }
      const eligible=seed.rows.filter(r=>r.product===product&&parseTime(r.availableAt)<=cutoffMs && (effective===null || (r.effectiveAt!==null&&parseTime(r.effectiveAt)<=effective && (r.assertion.clocks.effectiveEnd.value===null||effective<parseTime(r.assertion.clocks.effectiveEnd.value)))));
      if(offset>eligible.length) fail('stale','Cursor out of range');
      const next=offset+limit<eligible.length?Buffer.from(JSON.stringify({binding,offset:offset+limit,limit})).toString('base64url'):null;
      const rows=structuredClone(eligible.slice(offset,offset+limit));
      if(rows.some(r=>r.assertion.support.some(s=>bundle.artifacts[s.artifactRef].internalDisplay!==true))) fail('rights-blocked','Fixture evidence display unavailable under its declared scope');
      // Status is derived only from versions available in this snapshot.
      if(product==='procurement'&&eligible.some(r=>r.id==='fixture-row:proc-v2')) for(const r of rows) if(r.id==='fixture-row:proc-v1') r.status='superseded';
      return {...structuredClone(seed),id:snapshot,cutoff,queryMode:mode,rows,nextCursor:next,parameters:[{name:'product',value:product},...(effectiveAt?[{name:'effectiveAt',value:effectiveAt}]:[])],outputRefs:rows.map(r=>r.id)};
    },
    evidence(id){
      if(typeof id!=='string'||id.length>256) fail('malformed','Invalid evidence identity');
      const a=bundle.artifacts[id];
      if(!a) fail('not-found','Evidence not found');
      if(a.internalDisplay!==true) fail('rights-blocked','Fixture evidence display unavailable under its declared scope');
      if(sha(a.text)!==a.digest) fail('unavailable','Integrity failed');
      return structuredClone(a);
    }
  };
}
