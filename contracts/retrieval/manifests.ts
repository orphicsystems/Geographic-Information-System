/** D1 manifest profile using the existing WLS codec; no admission authority. */
import {canonical,digest,type Json} from '../codec.ts';
const PROFILE='wls.manifest-chunk-profile.v1',LIMIT=512*1024;
const kinds=new Set(['eligible-records','prerequisite-edges','ontology-revisions','historical-policy-revisions','identity-adjudications','semantic-coverage']);
function wireText(v:Json):string{
 if(v===null||typeof v==='boolean'||typeof v==='string')return JSON.stringify(v);
 if(typeof v==='number'){if(!Number.isSafeInteger(v)||Object.is(v,-0))throw Error('manifest-wire-type');return JSON.stringify(v);}
 if(Array.isArray(v))return '['+v.map(wireText).join(',')+']';
 return '{'+Object.keys(v).sort((a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b))).map(k=>JSON.stringify(k)+':'+wireText(v[k])).join(',')+'}';
}
export const wire=(v:Json)=>{canonical(v);return Buffer.from(wireText(v),'utf8');};
const fits=(v:Json)=>canonical(v).length<=LIMIT&&wire(v).length<=LIMIT;
type Key=(string|number)[];
function compare(a:Key,b:Key){if(a.length!==b.length)throw Error('manifest-order-type');for(let i=0;i<a.length;i++){if(typeof a[i]!==typeof b[i])throw Error('manifest-order-type');const c=typeof a[i]==='string'?Buffer.compare(Buffer.from(a[i] as string),Buffer.from(b[i] as string)):(a[i] as number)-(b[i] as number);if(c)return c;}return 0;}
export function manifest(kind:string,entries:Json[],orderingProfile:string,key:(v:any)=>Key){
 if(!kinds.has(kind)||!orderingProfile||entries.length>1000000)throw Error('manifest-profile');
 const typed=entries.map(entry=>{wire(entry);const k=key(entry);if(!k.length||k.some(x=>typeof x!=='string'&&(typeof x!=='number'||!Number.isSafeInteger(x))))throw Error('manifest-order-key');return {entry,k};}).sort((a,b)=>compare(a.k,b.k));
 if(typed.some((v,i)=>i>0&&compare(typed[i-1].k,v.k)===0))throw Error('manifest-duplicate-key');
 const base={codec:'wls-canonical-v1',profile:PROFILE,kind},blocks:Record<string,Json>={},leaves:{digest:string;entryCount:number}[]=[];let cursor=0;
 while(cursor<typed.length||!leaves.length){const chunk:Json[]=[];while(cursor<typed.length&&chunk.length<512){const trial={schema:'wls.manifest-leaf.v1',...base,chunkIndex:leaves.length,entries:[...chunk,typed[cursor].entry]};if(!fits(trial)){if(!chunk.length)throw Error('manifest-single-entry-size');break;}chunk.push(typed[cursor++].entry);}const leaf={schema:'wls.manifest-leaf.v1',...base,chunkIndex:leaves.length,entries:chunk},ref=digest(leaf);blocks[ref]=leaf;leaves.push({digest:ref,entryCount:chunk.length});}
 let level=0,children=leaves;
 while(children.length>1){if(++level>8)throw Error('manifest-tree-height');const parents:typeof children=[];for(let i=0;i<children.length;i+=128){const group=children.slice(i,i+128),node={schema:'wls.manifest-node.v1',...base,level,nodeIndex:parents.length,children:group};if(!fits(node))throw Error('manifest-node-size');const ref=digest(node);blocks[ref]=node;parents.push({digest:ref,entryCount:group.reduce((s,v)=>s+v.entryCount,0)});}children=parents;}
 const root={schema:'wls.manifest-root.v1',...base,orderingProfile,totalEntryCount:entries.length,leafCount:leaves.length,treeHeight:level,topDigest:children[0].digest};if(!fits(root))throw Error('manifest-root-size');const ref=digest(root);blocks[ref]=root;return {rootDigest:ref,root,blocks};
}
const semanticFields=['schema','contractProfile','adapterVersions','ontologyManifestRoot','dependencyRoleRegistryRevision','knowledgeMode','cutoff','effectiveScope','canonicalSelectionPredicate','product','purpose','historicalPolicyManifestRoot','identityAdjudicationManifestRoot','recordManifestRoot','dependencyManifestRoot','coverageManifestRoot'].sort();
export function semanticIdentity(v:Record<string,Json>){if(Object.keys(v).sort().join(',')!==semanticFields.join(',')||v.schema!=='wls.semantic-projection.v1')throw Error('semantic-projection-fields');return digest(v);}
