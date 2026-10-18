import test from 'node:test';import assert from 'node:assert/strict';
import {command,admitMode,verticalFrame} from '../adapters/globe-compat/view.ts';
const initial={mode:'synthetic-main',selectedId:null,fraction:0,playing:true,generation:0,layers:{'transport.road':true}};
const ids=new Set(['fixture-row:1']);
test('view commands retain false, semantic identity and time generation',()=>{
 let v=command(initial,'select_entity',{id:'fixture-row:1'},ids);assert.equal(v.selectedId,'fixture-row:1');
 v=command(v,'set_playing',{playing:false},ids);assert.equal(v.playing,false);
 v=command(v,'set_layer',{layer:'transport.road',visible:false},ids);assert.equal(v.layers['transport.road'],false);
 v=command(v,'set_time',{fraction:0.5},ids);assert.equal(v.generation,1);assert.equal(initial.selectedId,null);
});
for(const [name,args] of [['execute',{}],['set_time',{fraction:NaN}],['set_time',{fraction:'0.5'}],['set_time',{fraction:1.1}],['set_playing',{playing:0}],['set_layer',{layer:'unknown',visible:true}],['select_entity',{id:'ecs:1'}],['get_state',{code:'run'}],['get_state',null]])test('refuse view command '+name+JSON.stringify(args),()=>assert.throws(()=>command(initial,name,args,ids)));
test('arguments cannot execute getters or inherit authority',()=>{assert.throws(()=>command(initial,'set_time',{get fraction(){assert.fail('getter invoked');}},ids));assert.throws(()=>command(initial,'set_time',Object.create({fraction:0.5}),ids));});
test('three data modes remain distinct and none grants admission',()=>{for(const m of ['synthetic-main','synthetic-scene'])assert.deepEqual(admitMode(m,false),{mode:m,canonicalAdmission:false});assert.throws(()=>admitMode('internal-industrial',false),/missing/);assert.equal(admitMode('internal-industrial',true).canonicalAdmission,false);});
test('ellipsoid and NAVD88 cannot mix; NAD27 unavailable',()=>{assert.throws(()=>verticalFrame('WGS84-ellipsoid','NAVD88'));assert.throws(()=>verticalFrame('NAD27','NAD27'));verticalFrame('NAVD88','NAVD88');});
