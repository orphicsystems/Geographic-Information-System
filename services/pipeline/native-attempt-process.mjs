/** Fixed synchronous entrypoint; shared ownership waits for actual settlement. */
import {ownedNativeProcess} from './native-owned-process.mjs';
export const nativeAttemptProcess=(request,options)=>ownedNativeProcess(request,options,'sync');
