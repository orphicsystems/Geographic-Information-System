/** A bounded planar degree policy for authored sketches, not surveyed measurements. */
import {mapTime} from './time.ts';
export const geometryPolicy='wls.planar-degree-simple.v1';
export type Geometry={type:'Point';coordinates:number[]}|{type:'LineString';coordinates:number[][]}|{type:'Polygon';coordinates:number[][][]};
const exact=(v:any,keys:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const same=(a:number[],b:number[])=>a[0]===b[0]&&a[1]===b[1];
const cross=(a:number[],b:number[],c:number[])=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const epsilon=1e-12;
function point(p:any):asserts p is number[]{if(!Array.isArray(p)||p.length!==2||p.some(n=>typeof n!=='number'||!Number.isFinite(n))||Math.abs(p[0])>180||Math.abs(p[1])>90)throw Error('annotation_coordinates');}
function on(a:number[],b:number[],p:number[]){return Math.abs(cross(a,b,p))<=epsilon&&p[0]>=Math.min(a[0],b[0])-epsilon&&p[0]<=Math.max(a[0],b[0])+epsilon&&p[1]>=Math.min(a[1],b[1])-epsilon&&p[1]<=Math.max(a[1],b[1])+epsilon;}
function intersects(a:number[],b:number[],c:number[],d:number[]){const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);return (x>0&&y<0||x<0&&y>0)&&(z>0&&w<0||z<0&&w>0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);}
export function annotationGeometry(value:unknown):Geometry{
 const g=value as any;if(!exact(g,['type','coordinates']))throw Error('annotation_geometry_fields');
 if(g.type==='Point'){point(g.coordinates);return structuredClone(g);}
 if(!['LineString','Polygon'].includes(g.type))throw Error('annotation_geometry_type');
 const polygon=g.type==='Polygon';if(polygon&&(!Array.isArray(g.coordinates)||g.coordinates.length!==1))throw Error('annotation_single_ring');
 const p=polygon?g.coordinates[0]:g.coordinates;
 if(!Array.isArray(p)||p.length<(polygon?4:2)||p.length>64)throw Error('annotation_vertex_budget');p.forEach(point);
 if(Math.max(...p.map((v:number[])=>v[0]))-Math.min(...p.map((v:number[])=>v[0]))>=180)throw Error('annotation_dateline_ambiguous');
 if(polygon&&!same(p[0],p.at(-1)))throw Error('annotation_ring_not_closed');
 for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)if(!(polygon&&i===0&&j===p.length-1)&&same(p[i],p[j]))throw Error('annotation_repeated_vertex');
 for(let i=1;i<p.length;i++)if(Math.abs(p[i][0]-p[i-1][0])>=180)throw Error('annotation_dateline_ambiguous');
 for(let i=1;i<p.length-1;i++)if(Math.abs(cross(p[i-1],p[i],p[i+1]))<=epsilon&&(p[i][0]-p[i-1][0])*(p[i+1][0]-p[i][0])+(p[i][1]-p[i-1][1])*(p[i+1][1]-p[i][1])<=0)throw Error('annotation_degenerate');
 for(let i=0;i<p.length-1;i++)for(let j=i+2;j<p.length-1;j++)if(!(polygon&&i===0&&j===p.length-2)&&intersects(p[i],p[i+1],p[j],p[j+1]))throw Error('annotation_self_intersection');
 if(polygon){let area=0;const first=p[0];for(let i=1;i<p.length-1;i++)area+=cross(first,p[i],p[i+1]);if(Math.abs(area)<=epsilon)throw Error('annotation_degenerate');
  if(Math.abs(cross(p.at(-2),first,p[1]))<=epsilon&&(first[0]-p.at(-2)[0])*(p[1][0]-first[0])+(first[1]-p.at(-2)[1])*(p[1][1]-first[1])<=0)throw Error('annotation_degenerate');}
 return structuredClone(g);
}
export function annotationScope(value:unknown){
 const v=value as any;if(!exact(v,['product','cutoff','projectionId','projectionRef','dataMode'])||!['materials','corridor','procurement'].includes(v.product)||typeof v.projectionId!=='string'||!v.projectionId.trim()||v.projectionId.length>256||!['synthetic-main','recorded'].includes(v.dataMode)||!(v.projectionRef===null||typeof v.projectionRef==='string'&&v.projectionRef.trim()&&v.projectionRef.length<=256))throw Error('annotation_scope');
 mapTime(v.cutoff,true);if(v.dataMode==='recorded'&&v.projectionRef===null)throw Error('annotation_scope');return structuredClone(v);
}
