/** WLS semantic view boundary inspired by REF-02. No upstream renderer or code import. */
export type Mode = 'synthetic-main'|'synthetic-scene'|'internal-industrial';
export interface View {mode:Mode;selectedId:string|null;fraction:number;playing:boolean;generation:number;layers:Record<string,boolean>}
export function command(view:View,name:string,args:Record<string,unknown>,ids:ReadonlySet<string>):View {
 if(!args||Object.getPrototypeOf(args)!==Object.prototype||Object.values(Object.getOwnPropertyDescriptors(args)).some(d=>d.get||d.set))throw Error('plain data arguments required');
 const allowed:Record<string,string[]>={select_entity:['id'],set_time:['fraction'],set_playing:['playing'],set_layer:['layer','visible'],get_state:[]};
 if(!Object.hasOwn(allowed,name)||Object.keys(args).sort().join(',')!==allowed[name].toSorted().join(','))throw Error('unsupported command or arguments');
 const next=structuredClone(view);
 if(name==='select_entity'){if(typeof args.id!=='string'||!ids.has(args.id))throw Error('unknown domain id');next.selectedId=args.id;}
 if(name==='set_time'){if(typeof args.fraction!=='number'||!Number.isFinite(args.fraction)||args.fraction<0||args.fraction>1)throw Error('invalid fraction');next.fraction=args.fraction;next.generation++;}
 if(name==='set_playing'){if(typeof args.playing!=='boolean')throw Error('invalid boolean');next.playing=args.playing;}
 if(name==='set_layer'){if(typeof args.layer!=='string'||!Object.hasOwn(next.layers,args.layer)||typeof args.visible!=='boolean')throw Error('invalid layer');next.layers[args.layer]=args.visible;}
 return next;
}
export function admitMode(mode:Mode,retainedIndustrialCapture:boolean):{mode:Mode;canonicalAdmission:false}{
 if(!['synthetic-main','synthetic-scene','internal-industrial'].includes(mode))throw Error('unknown mode');
 if(mode==='internal-industrial'&&!retainedIndustrialCapture)throw Error('missing retained industrial capture');
 return {mode,canonicalAdmission:false}; // Presence is not Ledger admission.
}
export function verticalFrame(a:string,b:string):void {
 if(a!==b||!['WGS84-ellipsoid','NAVD88'].includes(a))throw Error('unqualified vertical transform');
}
