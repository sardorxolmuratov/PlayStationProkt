import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('./',import.meta.url));

export const schema=` CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL UNIQUE,email TEXT UNIQUE,secret TEXT NOT NULL,favorites TEXT NOT NULL DEFAULT '[]',cart TEXT);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER REFERENCES users(id),expires INTEGER);
 CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users(id),created INTEGER,details TEXT NOT NULL,total INTEGER NOT NULL,requested TEXT NOT NULL,address TEXT NOT NULL,note TEXT NOT NULL,requestId TEXT,UNIQUE(uid,requestId));
 CREATE TABLE IF NOT EXISTS tg_drafts(id TEXT PRIMARY KEY,payload TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS tg_users(tg_id INTEGER PRIMARY KEY,first_name TEXT NOT NULL DEFAULT '',last_name TEXT NOT NULL DEFAULT '',username TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',contact_phone TEXT NOT NULL DEFAULT '',step TEXT NOT NULL DEFAULT 'idle',cart TEXT,draft_order TEXT,favorites TEXT NOT NULL DEFAULT '[]',is_admin INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS tg_orders(id INTEGER PRIMARY KEY AUTOINCREMENT,tg_id INTEGER NOT NULL,customer_name TEXT NOT NULL,username TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',contact_phone TEXT NOT NULL,details TEXT NOT NULL,total INTEGER NOT NULL,requested TEXT NOT NULL,address TEXT NOT NULL,lat REAL,lon REAL,note TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'new',created INTEGER NOT NULL);`;

let connecting,connectedKey;

async function connect(){
 if(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN){
  const {createClient}=await import('@libsql/client/web');
  const client=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN});
  await client.executeMultiple(schema);
  return {
   query:(sql,args)=>client.execute({sql,args}),
   batch:statements=>client.batch(statements,'write')
  };
 }
 if(process.env.VERCEL)throw Error('Database unavailable');
 const {DatabaseSync}=await import('node:sqlite');
 const dbPath=process.env.PROKAT_DB||join(root,'data/prokat.sqlite');
 if(dbPath!==':memory:')mkdirSync(join(root,'data'),{recursive:true});
 const db=new DatabaseSync(dbPath);
 db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;'+schema);
 return {
  query(sql,args){
   const stmt=db.prepare(sql);
   return /^\s*(SELECT|WITH|PRAGMA)\b/i.test(sql)?{rows:stmt.all(...args)}:stmt.run(...args);
  },
  batch(statements){
   db.exec('BEGIN IMMEDIATE');
   try{for(const {sql,args} of statements)db.prepare(sql).run(...args);db.exec('COMMIT')}
   catch(e){db.exec('ROLLBACK');throw e}
  }
 };
}

export function database(){
 const key=`${process.env.TURSO_DATABASE_URL||''}|${process.env.PROKAT_DB||''}|${process.env.VERCEL||''}`;
 if(connecting&&connectedKey===key)return connecting;
 connectedKey=key;
 connecting=connect().catch(err=>{connecting=null;throw err});
 return connecting;
}

export const run=async(sql,...args)=>(await database()).query(sql,args);
export const get=async(...args)=>(await run(...args)).rows[0];
