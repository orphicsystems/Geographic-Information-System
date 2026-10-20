import {jsonWire} from '../../contracts/json-wire.ts';
import {optionalDeliveryPermit} from '../pipeline/delivery-permit.mjs';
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
  try{
   const value=await read(reader,request.params.name,request.params.arguments??{},{signal:extra.signal});
   const permit=await reader.authorizeDelivery?.(value,{signal:extra.signal}),wire=jsonWire(value);
   if(Buffer.byteLength(wire)>1048576)throw Error('read-output-limit');
   const result={content:[{type:'text',text:wire}],isError:false};
   // This fences the server handler return. The MCP SDK owns the subsequent
   // transport write; this is not a promise of a later wire-delivery deadline.
   optionalDeliveryPermit(permit);return result;
  }
  catch(error){return{content:[{type:'text',text:JSON.stringify({code:error.code??'unavailable',message:error.code?error.message:'Read unavailable'})}],isError:true};}
 });return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const reader=fixtureReader(readFileSync(new URL('../../fixtures/synthetic/investigations.json',import.meta.url),'utf8'));
 Object.assign(reader,retainedDossiers(Object.fromEntries(['materials','corridor','procurement'].map(product=>[product,JSON.parse(readFileSync(new URL(`../../fixtures/offline-dossiers/${product}.json`,import.meta.url),'utf8'))]))));
 Object.assign(reader,measurementReader(reader,JSON.parse(readFileSync(new URL('../../fixtures/followup/inspector.json',import.meta.url),'utf8'))));
 await createMcp(reader).connect(new StdioServerTransport());
}
