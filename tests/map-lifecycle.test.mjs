import test from 'node:test';
import assert from 'node:assert/strict';
import {MapLifecycle} from '../apps/map-workbench/lifecycle.ts';
class MapDouble{
 listeners=new Map();sources=new Map();layers=new Map();controls=new Set();order=[];loaded=true;
 on(name,...args){const fn=args.at(-1);if(!this.listeners.has(name))this.listeners.set(name,new Set());this.listeners.get(name).add(fn);}
 off(name,...args){this.listeners.get(name)?.delete(args.at(-1));}
 emit(name){for(const fn of [...this.listeners.get(name)??[]])fn();}
 isStyleLoaded(){return this.loaded;}
 addSource(id,v){assert(!this.sources.has(id));this.sources.set(id,{data:v.data,setData(data){this.data=data;}});}
 getSource(id){return this.sources.get(id);}
 removeSource(id){assert(![...this.layers.values()].some(l=>l.source===id));this.sources.delete(id);}
 addLayer(v){assert(!this.layers.has(v.id));this.layers.set(v.id,structuredClone(v));this.order.push(v.id);this.emit('styledata');}
 getLayer(id){return this.layers.get(id);}
 removeLayer(id){this.layers.delete(id);this.order=this.order.filter(i=>i!==id);}
 getStyle(){return {layers:this.order.map(id=>({id}))};}
 getPaintProperty(id,key){return this.layers.get(id).paint[key];}
 getLayoutProperty(id,key){return this.layers.get(id).layout?.[key];}
 setPaintProperty(id,key,value){this.layers.get(id).paint[key]=value;this.emit('styledata');}
 setLayoutProperty(id,key,value){this.layers.get(id).layout??={};this.layers.get(id).layout[key]=value;this.emit('styledata');}
 moveLayer(id){this.order=this.order.filter(i=>i!==id);this.order.push(id);this.emit('styledata');}
 addControl(c){c.onAdd?.(this);this.controls.add(c);}
 removeControl(c){c.onRemove?.(this);this.controls.delete(c);}
 resetStyle(){this.sources.clear();this.layers.clear();this.order=[];this.emit('style.load');}
 setStyle(){this.resetStyle();}
}
test('owner style replacement captures presentation changes before the next styledata frame',()=>{
 const map=new MapDouble(),owner=new MapLifecycle(map,()=>{});
 owner.localPointLayers(()=>({type:'FeatureCollection',features:[]}));
 // Actual MapLibre batches these notifications. No event arrives before reset.
 map.layers.get('records').layout={visibility:'none'};
 map.layers.get('records').paint['circle-opacity']=.2;
 map.order=['previous','records'];owner.replaceStyle({version:8,sources:{},layers:[]});
 assert.equal(map.getLayoutProperty('records','visibility'),'none');
 assert.equal(map.getPaintProperty('records','circle-opacity'),.2);
 assert.deepEqual(map.order,['previous','records']);owner.dispose();
 assert.throws(()=>owner.replaceStyle({}),/disposed/);
});
test('style replacement restores bounded source data, visibility, opacity and ordering without duplicate controls',()=>{
 const map=new MapDouble(),messages=[],owner=new MapLifecycle(map,m=>messages.push(m));
 let version=1;const sync=owner.localPointLayers(name=>({type:'FeatureCollection',features:[{id:name+':'+version}]}));
 const control={};owner.control('layers',control);owner.control('layers',{});assert.equal(map.controls.size,1);
 map.setLayoutProperty('records','visibility','none');map.setPaintProperty('records','circle-opacity',.3);map.moveLayer('records');
 version=2;map.resetStyle();sync();
 assert.equal(map.sources.size,2);assert.equal(map.layers.size,2);assert.equal(map.controls.size,1);
 assert.equal(map.getSource('records').data.features[0].id,'records:2');
 assert.equal(map.getLayoutProperty('records','visibility'),'none');assert.equal(map.getPaintProperty('records','circle-opacity'),.3);
 assert.deepEqual(map.order,['previous','records']);assert.deepEqual(messages,[]);
 owner.dispose();assert(owner.controller.signal.aborted);assert.equal(map.controls.size,0);assert.equal(map.sources.size,0);assert.equal(map.layers.size,0);
 map.resetStyle();assert.equal(map.sources.size,0,'Disposed listeners cannot resurrect layers');owner.dispose();
});
test('repeated replacement and failed plugins leave no active listeners, resources or duplicate controls',()=>{
 const map=new MapDouble();let cleanup=0,errors=0;
 for(let i=0;i<20;i++){
  const owner=new MapLifecycle(map,()=>errors++);owner.localPointLayers(()=>({type:'FeatureCollection',features:[]}));
  owner.control('failing',{onAdd(){throw Error('plugin failed');},onRemove(){cleanup++;}});
  owner.listen('click',()=>{throw Error('untrusted control error');},'records');map.emit('click');owner.dispose();
  assert.equal([...map.listeners.values()].reduce((sum,s)=>sum+s.size,0),0);
  assert.equal(map.controls.size,0);assert.equal(map.layers.size,0);assert.equal(map.sources.size,0);
 }
 assert.equal(cleanup,20);assert.equal(errors,40);
});
test('host-owned presentation overrides transient map edits through style replacement',()=>{
 const map=new MapDouble(),owner=new MapLifecycle(map,()=>{});
 let host=[{id:'records',visible:false,opacity:.37,order:1},{id:'previous',visible:true,opacity:.8,order:0}];
 const sync=owner.localPointLayers(()=>({type:'FeatureCollection',features:[]}),()=>host);
 map.setLayoutProperty('records','visibility','visible');map.setPaintProperty('records','circle-opacity',1);
 owner.replaceStyle({});assert.equal(map.getLayoutProperty('records','visibility'),'none');
 assert.equal(map.getPaintProperty('records','circle-opacity'),.37);assert.deepEqual(map.order,['previous','records']);
 host=[{id:'records',visible:true,opacity:.12,order:0},{id:'previous',visible:false,opacity:.8,order:1}];sync();
 assert.equal(map.getLayoutProperty('records','visibility'),'visible');assert.equal(map.getLayoutProperty('previous','visibility'),'none');
 assert.equal(map.getPaintProperty('records','circle-opacity'),.12);assert.deepEqual(map.order,['records','previous']);owner.dispose();
});
