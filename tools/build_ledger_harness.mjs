/** Compile selected unmodified Ledger modules; no Next.js, browser assets or copied authority. */
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
const root=resolve(import.meta.dirname,'..');
const reference=resolve(process.argv[2]??root+'/adapters/vendor/ledger');
const slash=p=>p.replace(/\\/g,'/');
mkdirSync(resolve(root,'local-results'),{recursive:true});
await build({stdin:{contents:`export {admitRecords} from ${JSON.stringify(reference+'/src/db/admitRecords.ts')};
export * as schema from ${JSON.stringify(reference+'/src/db/schema.ts')};
export {readImmutableFile,publishImmutableFile} from ${JSON.stringify(reference+'/src/data-os/local-files.ts')};`,resolveDir:root,loader:'ts'},
 bundle:true,platform:'node',format:'esm',outfile:resolve(root,'local-results/ledger-native.mjs'),
 nodePaths:[resolve(root,'node_modules')],alias:{'@':reference+'/src'},external:['drizzle-orm','drizzle-orm/*','zod'],
 plugins:[{name:'operator-db-binding',setup(b){b.onResolve({filter:/^\.\/index$/},args=>slash(args.importer)===slash(reference+'/src/db/admitRecords.ts')?{path:'operator-db',namespace:'wls'}:null);
 b.onLoad({filter:/.*/,namespace:'wls'},()=>({contents:'export const db = new Proxy({}, {get(_target,key){ const db=globalThis.__wlsQualificationLedgerDb;if(!db) throw Error("LEDGER_NOT_BOUND"); const value=db[key]; return typeof value==="function"?value.bind(db):value; }});',loader:'js'}));}}]});
console.log('Built actual Ledger admission and retention harness; database binding required.');
