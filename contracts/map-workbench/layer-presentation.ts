/** Inert presentation only. Source identity and rights are never client intent. */
export type LayerPresentation={id:'records'|'previous';visible:boolean;opacity:number;order:number};
export const defaultLayerPresentation=():LayerPresentation[]=>[
 {id:'records',visible:true,opacity:.85,order:0},
 {id:'previous',visible:true,opacity:.85,order:1},
];
export function layerPresentation(value:unknown):LayerPresentation[]{
 if(!Array.isArray(value)||value.length!==2)throw Error('layer-presentation-budget');
 const ids=new Set(),orders=new Set();
 for(const row of value){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='id,opacity,order,visible'
   ||!['records','previous'].includes(row.id)||ids.has(row.id)||typeof row.visible!=='boolean'
   ||typeof row.opacity!=='number'||!Number.isFinite(row.opacity)||row.opacity<0||row.opacity>1
   ||!Number.isSafeInteger(row.order)||row.order<0||row.order>1||orders.has(row.order))throw Error('layer-presentation-fields');
  ids.add(row.id);orders.add(row.order);
 }
 return structuredClone(value);
}
export function presentationOf(layers:any[]):LayerPresentation[]{
 return layerPresentation(layers.map(({id,visible,opacity,order})=>({id,visible,opacity,order})));
}
