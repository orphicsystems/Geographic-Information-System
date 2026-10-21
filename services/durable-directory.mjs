/** Directory entry flush. Windows rejects FlushFileBuffers on a directory handle. */
import {open} from 'node:fs/promises';
export async function syncDirectory(path){
 const dir=await open(path,'r');
 try{await dir.sync();}
 catch(e){if(process.platform!=='win32'||e.code!=='EPERM'&&e.code!=='EINVAL')throw e;}
 finally{await dir.close();}
}
