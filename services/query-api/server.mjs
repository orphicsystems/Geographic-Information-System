import http from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {fixtureReader,QueryError} from './query.mjs';
export function createServer(reader){
 return http.createServer({maxHeaderSize:8192,requestTimeout:3000,headersTimeout:3000},(req,res)=>{
  const send=(status,value)=>{const bytes=JSON.stringify(value);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Connection':'close'});res.end(bytes);};
  try{
   if(req.method!=='GET') throw new QueryError('unauthorized','Fixture service is read-only');
   if(![`127.0.0.1:${req.socket.localPort}`,`localhost:${req.socket.localPort}`].includes(req.headers.host)) throw new QueryError('unauthorized','Host not allowed');
   if(!req.url?.startsWith('/')||req.url.startsWith('//')) throw new QueryError('malformed','Relative read route required');
   if(req.headers.origin || req.headers['sec-fetch-site']==='cross-site') throw new QueryError('unauthorized','Browser cross-origin access refused');
   if((req.url?.length??0)>4096) throw new QueryError('limit-exceeded','Request too long');
   const url=new URL(req.url,'http://127.0.0.1');
   if(url.pathname==='/v1/projection') return send(200,reader.query(url.searchParams));
   if(url.pathname==='/v1/evidence'&&[...url.searchParams.keys()].join(',')==='id') return send(200,reader.evidence(url.searchParams.get('id')));
   throw new QueryError('not-found','Unknown read route');
  }catch(error){
   const code=error instanceof QueryError?error.code:'unavailable';
   send(code==='unauthorized'?403:code==='not-found'?404:400,{schemaId:'wls.ErrorEnvelope.v1',schemaVersion:'1.0.0',id:'fixture-error:request',code,message:error instanceof QueryError?error.message:'Fixture request unavailable',retryable:false});
  }
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const reader=fixtureReader(readFileSync(new URL('../../fixtures/synthetic/investigations.json',import.meta.url),'utf8'));
 createServer(reader).listen(8173,'127.0.0.1',()=>process.stdout.write('Synthetic read-only fixture service: http://127.0.0.1:8173\n'));
}
