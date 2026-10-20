/** Trusted fixed diagnostic entrypoints, sharing the existing process owner. */
import {ownedNativeProcess} from './native-owned-process.mjs';
export const nativeDiagnosticAttemptProcess=(request,options)=>ownedNativeProcess(request,options,'diagnostic');
export const nativeDiagnosticArtifactProcess=(request,options)=>ownedNativeProcess(request,options,'diagnostic-artifact');
