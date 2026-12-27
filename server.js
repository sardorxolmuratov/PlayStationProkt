import {createServer} from 'node:http';

import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {readFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,extname} from 'node:path';
import {gzipSync} from 'node:zlib';
import {library,quote} from './js/catalog.js';
const root=fileURLToPath(new URL('./',import.meta.url));
const derive=promisify(scrypt);
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8'};
const port=Number(process.env.PORT||3588);
const site=process.env.SITE_URL||(process.env.VERCEL?'https://'+(process.env.VERCEL_PROJECT_PRODUCTION_URL||process.env.VERCEL_URL||'localhost:3588'):null);
const publicUrl=site?new URL(site).origin:`http://localhost:${port}`;
const secure=publicUrl.startsWith('https://');
const schema=` CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL UNIQUE,email TEXT UNIQUE,secret TEXT NOT NULL,favorites TEXT NOT NULL DEFAULT '[]',cart TEXT);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER REFERENCES users(id),expires INTEGER);
 CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users(id),created INTEGER,details TEXT NOT NULL,total INTEGER NOT NULL,requested TEXT NOT NULL,address TEXT NOT NULL,note TEXT NOT NULL,requestId TEXT,UNIQUE(uid,requestId));`;
let connecting;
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
 mkdirSync(join(root,'data'),{recursive:true});
 const db=new DatabaseSync(process.env.PROKAT_DB||join(root,'data/prokat.sqlite'));
 db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;'+schema);
 return {
  query(sql,args){
   const stmt=db.prepare(sql);
   return sql.startsWith('SELECT')?{rows:stmt.all(...args)}:stmt.run(...args);
  },
  batch(statements){
   db.exec('BEGIN IMMEDIATE');
   try{for(const {sql,args} of statements)db.prepare(sql).run(...args);db.exec('COMMIT')}
   catch(e){db.exec('ROLLBACK');throw e}
  }
 };
}
const database=()=>connecting??=connect().catch(err=>{connecting=null;throw err});
const run=async(sql,...args)=>(await database()).query(sql,args);
const get=async(...args)=>(await run(...args)).rows[0];
const hash=str=>createHash('sha256').update(str).digest('hex');
const clean=(str,max=160)=>typeof str==='string'?str.trim().slice(0,max):'';
const phoneNumber=v=>{let digits=clean(v).replace(/[\s()+-]/g,'');if(/^\d{9}$/.test(digits))digits='998'+digits;return /^998\d{9}$/.test(digits)?'+'+digits:''};
const reject=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})};
const checkCart=c=>{
  try{quote(c)}catch(e){reject(e.message)}
  const {model,hours,pads,kit,extras,request}=c;
  return {model,hours,pads,kit,extras,request};
};
const rates=new Map();
function limit(key,max){
 const t=Date.now();
 if(!rates.has(key)||rates.get(key).end<t)rates.set(key,{end:t+600000,count:0});
 if(++rates.get(key).count>max)reject('Urinishlar juda ko‘p. Biroz kutib qayta urinib ko‘ring.',429);
}
setInterval(()=>{for(const [k,v] of rates)if(v.end<Date.now())rates.delete(k);if(connecting)run('DELETE FROM sessions WHERE expires<?',Date.now()).catch(()=>{})},600000).unref();
const cookie=(sid,age)=>'psprokat='+sid+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+age+(secure?'; Secure':'');
async function state(uid){
 if(!uid)return {user:null};
 const {id,name,phone,email,favorites,cart}=await get('SELECT id,name,phone,email,favorites,cart FROM users WHERE id=?',uid);
 const orders=(await run('SELECT id,created,details,total,requested,address,note FROM orders WHERE uid=? ORDER BY id DESC',uid)).rows.map(o=>({...o,details:JSON.parse(o.details)}));
 return {user:{id,name,phone,email},favorites:JSON.parse(favorites),cart:JSON.parse(cart),orders};
}
const tzDate=()=>new Date(Date.now()+5*3600000).toISOString().slice(0,10);
async function api(req,res,path){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=obj=>res.end(JSON.stringify(obj));
 if(process.env.VERCEL&&(!process.env.TURSO_DATABASE_URL||!process.env.TURSO_AUTH_TOKEN)){
  if(path==='/api/me')return send({user:null,phoneOnly:true});
  reject('Buyurtma uchun +998 99 890 73 03 raqamiga telefon qiling.',503);
 }
 const sid=hash(req.headers.cookie?.match(/(?:^|; *)psprokat=([a-f0-9]{64})(?:;|$)/)?.[1]||'');
 const uid=(await get('SELECT uid FROM sessions WHERE token=? AND expires>?',sid,Date.now()))?.uid;
 if(path==='/api/me' && req.method==='GET')return send(await state(uid));
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))reject('Noto‘g‘ri so‘rov.',405);
 if(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin && req.headers.origin!==publicUrl && req.headers.origin!==(secure?'https://':'http://')+req.headers.host))reject('So‘rov rad etildi.',403);
 let buf=[],len=0,body;
 if(process.env.VERCEL && req.body!==undefined){
  body=req.body;
  if(Buffer.byteLength(JSON.stringify(body))>32768)reject('Limit',413);
 }else{
 for await(const chunk of req){len+=chunk.length;if(len>32768)reject('So‘rov juda katta.',413);buf.push(chunk)}
 try{body=JSON.parse(Buffer.concat(buf))}catch{reject('JSON xato.')}
 }
 if(!body||typeof body!=='object'||Array.isArray(body))reject('So‘rov xato.');
 if(path==='/api/logout'){
   await run('DELETE FROM sessions WHERE token=?',sid);res.setHeader('Set-Cookie',cookie('',0));return send({user:null});
 }
 if(path==='/api/register'||path==='/api/login'){
   const pass=body.password;
   limit(req.socket.remoteAddress+'-auth',40);
   if(typeof pass!=='string'||pass.length>128||pass.length<8)reject('Parol 8–128 ta belgidan iborat bo‘lishi kerak.');
   const login=clean(body.login).toLowerCase();
   const mail=clean(body.email).toLowerCase()||null;
   const name=clean(body.name,60),phone=phoneNumber(body.phone);
   let id;
   if(path==='/api/register'){
     if(!name||!phone||mail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail))reject('Ism, telefon yoki emailni tekshiring.');
     const salt=randomBytes(16).toString('hex'),secret=salt+':'+(await derive(pass,salt,64)).toString('hex');
     if(await get('SELECT id FROM users WHERE phone=? OR email=?',phone,mail))reject('Bu raqam yoki email bilan profil mavjud. Kirishni tanlang.',409);
     id=Number((await run('INSERT INTO users(name,phone,email,secret) VALUES (?,?,?,?)',name,phone,mail,secret)).lastInsertRowid);
   }else{
     const entry=await get('SELECT id,secret FROM users WHERE email=? OR phone=?',login,phoneNumber(login));
     const [salt,key]=(entry?.secret||'missing:').split(':');
     const test=await derive(pass,salt,64);
     if(!entry||!timingSafeEqual(Buffer.from(key,'hex'),test))reject('Telefon, email yoki parol noto‘g‘ri.',401);
     id=entry.id;
   }
   const token=randomBytes(32).toString('hex');
   await run('DELETE FROM sessions WHERE token=?',sid);
   await run('INSERT INTO sessions VALUES(?,?,?)',hash(token),id,Date.now()+2592000000);
   res.setHeader('Set-Cookie',cookie(token,2592000));return send(await state(id));
 }
 if(!uid||uid!==body.uid)reject('Profilga qayta kiring.',401);
 if(path==='/api/state'){
   const {favorites,cart}=body;
   if(!Array.isArray(favorites)||favorites.some(n=>!library.has(n)))reject('O‘yin topilmadi.');
   await run('UPDATE users SET favorites=?,cart=? WHERE id=?',JSON.stringify([...new Set(favorites)]),cart===null?null:JSON.stringify(checkCart(cart)),uid);
   return send({ok:true});
 }
 if(path==='/api/order'){
   const cart=checkCart(body.cart),total=quote(cart);
   const address=clean(body.address,250);
   const date=clean(body.date,10),note=clean(body.note,500),key=clean(body.requestId,70);
   if(!/^[a-z\d-]{15,70}$/i.test(key)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<tzDate()||address.length<4)reject('Sana va manzilni tekshiring.');
   if(!await get('SELECT id FROM orders WHERE uid=? AND requestId=?',uid,key)){
     limit(uid+'-orders',12);
     await (await database()).batch([
       {sql:'INSERT INTO orders(uid,created,details,total,requested,address,note,requestId) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(uid,requestId) DO NOTHING',args:[uid,Date.now(),JSON.stringify(cart),total,date,address,note,key]},
       {sql:'UPDATE users SET cart=NULL WHERE id=?',args:[uid]}
     ]);
   }
   return send(await state(uid));
 }
 reject('Topilmadi.',404);
}
const zipped=new Map();
function serve(req,res,path){
 if(!['GET','HEAD'].includes(req.method))reject('Ruxsat yo‘q.',405);
 if(path==='/robots.txt'){res.setHeader('Content-Type','text/plain');return res.end('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+publicUrl+'/sitemap.xml\n')}
 if(path==='/sitemap.xml'){res.setHeader('Content-Type','application/xml');return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+publicUrl+'/</loc></url></urlset>')}
 if(path==='/')path='/index.html';
 if(!/^\/(index\.html|credits\.html|style\.css|(?:assets|js)\/[a-z0-9._/-]+)$/i.test(path)||path.includes('..'))reject('Topilmadi.',404);
 const file=join(root,path),mime=types[extname(file)];
 if(!mime||!existsSync(file)||!statSync(file).isFile())reject('Topilmadi.',404);
 res.setHeader('Content-Type',mime);
 res.setHeader('Cache-Control',mime==='model/gltf-binary'||mime==='font/ttf'?'public, max-age=86400':'no-cache');
 const zip=/\bgzip\b/.test(req.headers['accept-encoding'])&&/text|model|font|svg/.test(mime);
 res.setHeader('Vary','Accept-Encoding');
 const stamp=statSync(file).mtimeMs;
 if(zip)res.setHeader('Content-Encoding','gzip');
 if(zip&&zipped.get(file)?.stamp===stamp)return res.end(zipped.get(file).data);
 let data=readFileSync(file);
 if(path==='/index.html')data=Buffer.from(data.toString().replace('<!-- page-url -->',`<link rel="canonical" href="${publicUrl}/"><meta property="og:url" content="${publicUrl}/"><meta property="og:image" content="${publicUrl}/assets/share.png"><meta name="twitter:image" content="${publicUrl}/assets/share.png">`));
 if(zip){data=gzipSync(data,{level:5});zipped.set(file,{stamp,data})}
 res.end(data);
}
export async function handleRequest(req,res){
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path.startsWith('/api/'))await api(req,res,path);
  else serve(req,res,path);
 }catch(e){
  if(!e.status)console.error(e.message);
  res.statusCode=e.status||500;
  res.end(JSON.stringify({error:e.status?e.message:'Server xatosi. Qayta urinib ko‘ring.'}));
 }
}
if(!process.env.VERCEL&&process.argv[1]===fileURLToPath(import.meta.url)){
 createServer(handleRequest).listen(port,process.env.HOST||'127.0.0.1',()=>console.log('PlayStation Prokat '+publicUrl));
}
