import {jsonWire} from '../../contracts/json-wire.ts';
import {optionalDeliveryPermit} from '../pipeline/delivery-permit.mjs';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {retainedDossiers} from './dossiers.mjs';
import {measurementReader} from './measurement.mjs';
import {fixtureReader,QueryError} from './query.mjs';
export function createServer(reader){
 return http.createServer({maxHeaderSize:8192,requestTimeout:3000,headersTimeout:3000},async(req,res)=>{
  const send=async(status,value,options={})=>{
   const permit=status===200?await reader.authorizeDelivery?.(value,options):undefined;
   const bytes=jsonWire(value);
   if(Buffer.byteLength(bytes)>1048576)throw new QueryError('limit-exceeded','Response exceeds the bounded read profile');
   if(status===200&&(options.signal?.aborted
    ||options.deadline!==undefined&&performance.now()>=options.deadline))
    throw new QueryError('unavailable','Read cancelled or its delivery budget expired');
   // Generic fixture readers can have no authorizer. A returned recorded permit
   // must still be live after serialization, immediately before HTTP commit.
   try{optionalDeliveryPermit(permit);}catch{throw new QueryError('rights-blocked','Current access permission expired before delivery');}
   if(res.destroyed)return;
   res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Connection':'close'});res.end(bytes);
  };
  try{
   if(req.method!=='GET'&&!(req.method==='POST'&&['/v1/retrieval','/v1/retrieval/reopen'].includes(req.url))) throw new QueryError('unauthorized','Fixture service is read-only');
   if(![`127.0.0.1:${req.socket.localPort}`,`localhost:${req.socket.localPort}`].includes(req.headers.host)) throw new QueryError('unauthorized','Host not allowed');
   if(!req.url?.startsWith('/')||req.url.startsWith('//')) throw new QueryError('malformed','Relative read route required');
   if(req.headers.origin || req.headers['sec-fetch-site']==='cross-site') throw new QueryError('unauthorized','Browser cross-origin access refused');
   if((req.url?.length??0)>4096) throw new QueryError('limit-exceeded','Request too long');
   const url=new URL(req.url,'http://127.0.0.1');
   if(req.method==='POST'&&['/v1/retrieval','/v1/retrieval/reopen'].includes(url.pathname)&&!url.search){
    const method=url.pathname.endsWith('/reopen')?'reopenRetrieval':'retrieval';
    if(typeof reader[method]!=='function')throw new QueryError('unavailable','Retrieval reader is unbound');
    if(req.headers['content-type']!=='application/json')throw new QueryError('malformed','JSON required');
    const abort=new AbortController();req.once('aborted',()=>abort.abort());res.once('close',()=>{if(!res.writableEnded)abort.abort();});
    let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>1048576)throw new QueryError('limit-exceeded','Request exceeds the bounded read profile');chunks.push(chunk);}
    return await send(200,await reader[method](Buffer.concat(chunks).toString('utf8'),{signal:abort.signal}));
   }
   if(url.pathname==='/v1/retrieval-artifact'&&[...url.searchParams.keys()].join(',')==='id'){
    if(typeof reader.retrievalArtifact!=='function')throw new QueryError('unavailable','Retrieval reader is unbound');
    return await send(200,await reader.retrievalArtifact(url.searchParams.get('id')));
   }
   if(url.pathname==='/v1/projection') return await send(200,await reader.query(url.searchParams));
   if(url.pathname==='/v1/evidence'&&[...url.searchParams.keys()].join(',')==='id') return await send(200,await reader.evidence(url.searchParams.get('id')));
   if(['/v2/scientific-context','/v2/analysis-context','/v2/domain-context','/v2/investigation-context'].includes(url.pathname)){
    const method={'/v2/scientific-context':'scientificContext','/v2/analysis-context':'analysisContext','/v2/domain-context':'domainContext','/v2/investigation-context':'investigationContext'}[url.pathname];
    if(typeof reader[method]!=='function')throw new QueryError('unavailable','Scoped retained reader unbound');
    const args={};for(const[k,v]of url.searchParams){
     if(Object.hasOwn(args,k)||!(method==='investigationContext'?['cutoff']:['product','cutoff','projectionRef',...(method!=='analysisContext'?['ref']:[])]).includes(k)||Buffer.byteLength(v)>256)
      throw new QueryError('malformed','Bounded unique retained arguments required');
     args[k]=v;
    }
    const abort=new AbortController();req.once('aborted',()=>abort.abort());
    res.once('close',()=>{if(!res.writableEnded)abort.abort();});
    const options={signal:abort.signal,deadline:performance.now()+8000};
    return await send(200,await reader[method](args,options),options);
   }
   if(url.pathname==='/v2/findings-context'){
    if(typeof reader.findingsContext!=='function')throw new QueryError('unavailable','Findings context unbound');
    const args={};for(const[k,v]of url.searchParams){if(Object.hasOwn(args,k)||!['product','cutoff','projectionRef'].includes(k)||v.length>256)throw new QueryError('malformed','Bounded unique findings arguments required');args[k]=v;}
    if(Object.keys(args).sort().join(',')!=='cutoff,product,projectionRef')throw new QueryError('malformed','Complete findings scope required');
    return await send(200,await reader.findingsContext(args));
   }
   if(url.pathname==='/v2/measurement-context'){
    if(typeof reader.measurement!=='function')throw new QueryError('unavailable','Measurement reader unbound');
    const args={};for(const[k,v]of url.searchParams){if(Object.hasOwn(args,k)||!['product','cutoff','id','walkthrough'].includes(k)||v.length>256)throw new QueryError('malformed','Bounded unique measurement arguments required');args[k]=v;}
    return await send(200,reader.measurement(args));
   }
   if(['/v1/dossier','/v1/analysis','/v1/findings'].includes(url.pathname)&&[...url.searchParams.keys()].join(',')==='product'){
    const method=url.pathname.slice(4);if(typeof reader[method]!=='function')throw new QueryError('unavailable','Dossier reader unbound');
    return await send(200,await reader[method](url.searchParams.get('product')));
   }
   throw new QueryError('not-found','Unknown read route');
  }catch(error){
   const code=error instanceof QueryError||error.code==='rights-blocked'?error.code:'unavailable';
   return await send(['unauthorized','rights-blocked'].includes(code)?403:code==='not-found'?404:400,{schemaId:'wls.ErrorEnvelope.v1',schemaVersion:'1.0.0',id:'fixture-error:request',code,message:error instanceof QueryError?error.message:'Fixture request unavailable',retryable:false});
  }
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const reader=fixtureReader(readFileSync(new URL('../../fixtures/synthetic/investigations.json',import.meta.url),'utf8'));
 Object.assign(reader,retainedDossiers(Object.fromEntries(['materials','corridor','procurement'].map(product=>[product,JSON.parse(readFileSync(new URL(`../../fixtures/offline-dossiers/${product}.json`,import.meta.url),'utf8'))]))));
 Object.assign(reader,measurementReader(reader,JSON.parse(readFileSync(new URL('../../fixtures/followup/inspector.json',import.meta.url),'utf8'))));
 createServer(reader).listen(8173,'127.0.0.1',()=>process.stdout.write('Synthetic read-only fixture service: http://127.0.0.1:8173\n'));
}
