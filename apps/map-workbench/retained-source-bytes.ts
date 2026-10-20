/** Bounded original-source byte reads for internal inspection. */
type Expected={byteLength:number;mediaType:string};
const HANDLE=/^asset_[A-Za-z0-9_-]{43}$/;
async function boundedBody(response:Response,limit:number):Promise<Uint8Array>{
 if(!response.body)throw Error('source-body-unavailable');
 const reader=response.body.getReader(),buffer=new Uint8Array(limit);let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;if(size+value.byteLength>limit)throw Error('source-byte-limit');buffer.set(value,size);size+=value.byteLength;}
  return buffer.slice(0,size);
 }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
}
/** The caller's shared access-failure handler clears all protected views. */
export function retainedSourceBytes(sessionToken:()=>string,appSignal:AbortSignal,accessFailure:(code:string)=>void){
 return async(handle:string,expected:Expected,signal:AbortSignal):Promise<Uint8Array>=>{
  if(!HANDLE.test(handle)||!Number.isSafeInteger(expected.byteLength)||expected.byteLength<1||expected.byteLength>32768
   ||expected.mediaType!=='application/geo+json')throw Error('source-byte-profile');
  const response=await fetch('/api/spatial-asset-bytes?'+new URLSearchParams({handle}),{
   method:'GET',headers:{'x-wls-session':sessionToken(),Accept:expected.mediaType},
   credentials:'omit',redirect:'error',cache:'no-store',
   signal:AbortSignal.any([signal,appSignal,AbortSignal.timeout(4000)]),
  });
  if(!response.ok){
   if(response.status===403){accessFailure('access-revoked');await response.body?.cancel().catch(()=>{});throw Error('access-revoked');}
   const bytes=await boundedBody(response,4096);
   let code='source-unavailable';try{const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(typeof value?.code==='string'&&/^[a-z][a-z0-9_-]{0,80}$/.test(value.code))code=value.code;}catch{}
   accessFailure(code);throw Error(code);
  }
  if(response.status!==200||response.redirected||response.headers.get('content-type')!==expected.mediaType
   ||response.headers.has('content-encoding')||response.headers.has('content-range')
   ||response.headers.get('content-length')!==String(expected.byteLength)){
   await response.body?.cancel();throw Error('source-response-binding');
  }
  const bytes=await boundedBody(response,expected.byteLength);
  if(bytes.byteLength!==expected.byteLength)throw Error('source-byte-length');
  return bytes;
 };
}
