import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function openLocalDB(filename=':memory:'){
  const raw=new DatabaseSync(filename);raw.exec('PRAGMA busy_timeout = 5000;');
  const exists=raw.prepare("SELECT name FROM sqlite_master WHERE name='metadata'").get();
  if(!exists)raw.exec(readFileSync(new URL('../drizzle/0000_shared_state.sql',import.meta.url),'utf8'));
  if(!raw.prepare("SELECT name FROM sqlite_master WHERE name='guest_sessions'").get())raw.exec(readFileSync(new URL('../drizzle/0001_guest_sessions.sql',import.meta.url),'utf8'));
  if(!raw.prepare("SELECT name FROM sqlite_master WHERE name='storage_guard_profiles_insert'").get())raw.exec(readFileSync(new URL('../drizzle/0002_storage_migration_guard.sql',import.meta.url),'utf8'));
  const runSync=Symbol('runSync');
  function prepare(sql){let args=[];return {bind(...values){args=values;return this;},async first(){return raw.prepare(sql).get(...args)||null;},async all(){return {results:raw.prepare(sql).all(...args)};},[runSync](){const r=raw.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}};},async run(){return this[runSync]();}};}
  return {prepare,async batch(commands){raw.exec('BEGIN');try{const out=commands.map(c=>c[runSync]());raw.exec('COMMIT');return out;}catch(e){raw.exec('ROLLBACK');throw e;}},close(){raw.close();}};
}
