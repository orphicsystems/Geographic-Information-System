import {jsonWire} from '../../contracts/json-wire.ts';
import {Server}from'@modelcontextprotocol/sdk/server/index.js';
import {StdioServerTransport}from'@modelcontextprotocol/sdk/server/stdio.js';
import {ListToolsRequestSchema,CallToolRequestSchema}from'@modelcontextprotocol/sdk/types.js';
import{readFileSync}from'node:fs';
import{fileURLToPath}from'node:url';
import{retainedDossiers}from'./dossiers.mjs';
import{measurementReader}from'./measurement.mjs';
import{fixtureReader}from'./query.mjs';import{descriptors,read}from'./read-surface.mjs';
export function createMcp(reader){
 const server=new Server({name:'world-logistics-systems-read',version:'0.1.0'},{capabilities:{tools:{}}});
 server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:descriptors()}));
 server.setRequestHandler(CallToolRequestSchema,async(request,extra)=>{
  try{const value=await read(reader,request.params.name,request.params.arguments??{},{signal:extra.signal});await reader.authorizeDelivery?.(value);if(Buffer.byteLength(JSON.stringify(value))>1048576)throw Error('read-output-limit');return{content:[{type:'text',text:jsonWire(value)}],isError:false};}
  catch(error){return{content:[{type:'text',text:JSON.stringify({code:error.code??'unavailable',message:error.code?error.message:'Read unavailable'})}],isError:true};}
 });return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const reader=fixtureReader(readFileSync(new URL('../../fixtures/synthetic/investigations.json',import.meta.url),'utf8'));
 Object.assign(reader,retainedDossiers(Object.fromEntries(['materials','corridor','procurement'].map(product=>[product,JSON.parse(readFileSync(new URL(`../../fixtures/offline-dossiers/${product}.json`,import.meta.url),'utf8'))]))));
 Object.assign(reader,measurementReader(reader,JSON.parse(readFileSync(new URL('../../fixtures/followup/inspector.json',import.meta.url),'utf8'))));
 await createMcp(reader).connect(new StdioServerTransport());
}
