/** Disabled commands describe gates; this module cannot transmit or execute. */
import {createHash} from 'node:crypto';
export function previewExport({actor,recipient,bytes,rightsAllowed}){
 if(typeof actor!=='string'||!actor||typeof recipient!=='string'||!recipient||!(bytes instanceof Uint8Array)||bytes.length>1048576)throw Error('invalid-export-preview');
 const contentDigest='sha256:'+createHash('sha256').update(bytes).digest('hex');
 return {schema:'wls.export-preview.v1',actor,recipient,contentDigest,sizeBytes:bytes.length,
   rightsAllowed:rightsAllowed===true,enabled:false,transmitted:false,
   requiredApproval:{recipient,contentDigest,scope:'exact final content and recipient'},
   reason:rightsAllowed===true?'external-sending-disabled':'source-rights-blocked'};
}
export function command(role,operation){
 return {schema:'wls.command-refusal.v1',actorRole:role,targetOperation:operation,status:'refused',
   reason:role==='read'?'read-role-cannot-command':'privileged-controls-disabled',executed:false};
}
