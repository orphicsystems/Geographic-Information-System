/** Explicit owner local config only; never a browser path or a source fetch. */
import {open} from 'node:fs/promises';
import {parseStrict} from '../../contracts/codec.ts';
import {catalog} from '../../contracts/retrieval/read-recipes.ts';
export async function loadReadRecipes(path){
 const file=await open(path,'r');try{const stat=await file.stat();if(!stat.isFile())throw Error('read-recipe-config-file');if(stat.size>16384)throw Error('read-recipe-catalog-budget');const bytes=Buffer.alloc(16385);let size=0;while(size<bytes.length){const {bytesRead}=await file.read(bytes,size,bytes.length-size,size);if(!bytesRead)break;size+=bytesRead;}if(size>16384)throw Error('read-recipe-catalog-budget');return catalog(parseStrict(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size))));}finally{await file.close();}
}
