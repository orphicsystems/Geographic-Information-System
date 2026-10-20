/** Fixed framed entrypoint; observations are synchronous private control data. */
import {ownedNativeProcess} from './native-owned-process.mjs';
export const nativeAsyncAttemptProcess=(request,options)=>ownedNativeProcess(request,options,'async');
