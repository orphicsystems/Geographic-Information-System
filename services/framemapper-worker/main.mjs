/** Fixed trusted-code worker, stdin/stdout only. No caller module/URL selection. */
import {readSync} from 'node:fs';
import {parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {inspectEconomy} from '../../adapters/framemapper/economy.ts';
const bytes=Buffer.alloc(1048577);let size=0;while(size<bytes.length){const n=readSync(0,bytes,size,bytes.length-size,null);if(n===0)break;size+=n;}if(size>1048576)throw Error('economy-input-limit');const raw=bytes.subarray(0,size);
const result=inspectEconomy(parseStrict(raw.toString('utf8'))),wire=jsonWire(result);
if(Buffer.byteLength(wire)>1048576)throw Error('economy-output-limit');process.stdout.write(wire);
