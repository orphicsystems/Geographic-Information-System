/** The application owns a database binding, never Ledger's admission decision. */
import {AsyncLocalStorage} from 'node:async_hooks';
const binding=new AsyncLocalStorage();
export const withLedgerDatabase=(database,operation)=>binding.run(database,operation);
export const db=new Proxy({}, {get(_target,key){
 const database=binding.getStore();if(!database)throw Error('LEDGER_DATABASE_NOT_BOUND');
 const value=database[key];return typeof value==='function'?value.bind(database):value;
}});
