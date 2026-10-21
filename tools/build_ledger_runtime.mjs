/** Bundle the pinned, unmodified native admission path against a scoped DB binding. */
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
const root=resolve(import.meta.dirname,'..'),reference=resolve(root,'adapters/vendor/ledger');
const context=pathToFileURL(resolve(root,'adapters/ledger-context.mjs')).href;
mkdirSync(resolve(root,'local-results'),{recursive:true});
await build({stdin:{contents:`export {admitRecords} from ${JSON.stringify(reference+'/src/db/admitRecords.ts')};
export * as schema from ${JSON.stringify(reference+'/src/db/schema.ts')};
export {readImmutableFile,publishImmutableFile} from ${JSON.stringify(reference+'/src/data-os/local-files.ts')};`,resolveDir:root,loader:'ts'},
 bundle:true,platform:'node',format:'esm',outfile:resolve(root,'local-results/ledger-runtime.mjs'),nodePaths:[root+'/node_modules'],
 alias:{'@':reference+'/src'},external:['drizzle-orm','drizzle-orm/*','zod',context],
 plugins:[{name:'scoped-ledger-database',setup(b){b.onResolve({filter:/^\.\/index$/},args=>{const same=p=>p.split(String.fromCharCode(92)).join("/");return same(args.importer)===same(reference+'/src/db/admitRecords.ts')?{path:context,external:true}:null;});}}]});
