import {createServer} from 'node:http';
import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,extname} from 'node:path';
import {gzipSync} from 'node:zlib';
import {loadEnv} from './env.js';
import {database,run,get} from './db.js';
import {library,quote} from './js/catalog.js';
import {encodeCartParam} from './js/deeplink.js';
import {createBot} from './bot-core.js';

loadEnv();

const root=fileURLToPath(new URL('./',import.meta.url));
const derive=promisify(scrypt);
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8'};
const port=Number(process.env.PORT||3588);
const getPublicUrl=()=>{
 const site=process.env.SITE_URL||(process.env.VERCEL?'https://'+(process.env.VERCEL_PROJECT_PRODUCTION_URL||process.env.VERCEL_URL||'localhost:3588'):null);
 return site?new URL(site).origin:`http://localhost:${port}`;
};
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
setInterval(()=>{for(const [k,v] of rates)if(v.end<Date.now())rates.delete(k);run('DELETE FROM sessions WHERE expires<?',Date.now()).catch(()=>{})},600000).unref();
const cookie=(sid,age,secure)=>'psprokat='+sid+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+age+(secure?'; Secure':'');
async function state(uid){
 if(!uid)return {user:null};
 const {id,name,phone,email,favorites,cart}=await get('SELECT id,name,phone,email,favorites,cart FROM users WHERE id=?',uid);
 const orders=(await run('SELECT id,created,details,total,requested,address,note FROM orders WHERE uid=? ORDER BY id DESC',uid)).rows.map(o=>({...o,details:JSON.parse(o.details)}));
 return {user:{id,name,phone,email},favorites:JSON.parse(favorites),cart:JSON.parse(cart),orders};
}
const tzDate=()=>new Date(Date.now()+5*3600000).toISOString().slice(0,10);

async function readJsonBody(req){
 if(process.env.VERCEL && req.body!==undefined){
  const body=req.body;
  if(Buffer.byteLength(JSON.stringify(body))>65536)reject('Limit',413);
  return body;
 }
 let buf=[],len=0;
 for await(const chunk of req){len+=chunk.length;if(len>65536)reject('So‘rov juda katta.',413);buf.push(chunk)}
 try{return JSON.parse(Buffer.concat(buf))}catch{reject('JSON xato.')}
}

async function api(req,res,path,queryStr){
 const publicUrl=getPublicUrl();
 const secure=publicUrl.startsWith('https://');
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=obj=>res.end(JSON.stringify(obj));

 if(path==='/api/telegram'){
  if(req.method!=='POST')reject('Noto‘g‘ri so‘rov.',405);
  const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
  if(secret&&req.headers['x-telegram-bot-api-secret-token']!==secret)reject('Ruxsat yo‘q.',403);
  const token=process.env.TELEGRAM_BOT_TOKEN;
  if(!token)reject('TELEGRAM_BOT_TOKEN sozlanmagan.',503);
  const update=await readJsonBody(req);
  const bot=createBot({token,getPublicUrl});
  await bot.handleUpdate(update);
  return send({ok:true});
 }

 if(path==='/api/geocode' && req.method==='GET'){
  const sp=new URLSearchParams(queryStr);
  const lat=Number(sp.get('lat')),lon=Number(sp.get('lon'));
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)reject('Koordinata noto‘g‘ri.');
  const fallback=`${lat.toFixed(6)}, ${lon.toFixed(6)}`;
  try{
   const r=await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=uz`,{
    headers:{'User-Agent':'PlayStationProkat/1.0 (+https://t.me/playstationorder_bot)'},
    signal:AbortSignal.timeout(3500)
   });
   const d=r.ok?await r.json():null;
   return send({address:clean(d?.display_name||'',240)||fallback,lat,lon});
  }catch{return send({address:fallback,lat,lon})}
 }

 if(process.env.VERCEL&&(!process.env.TURSO_DATABASE_URL||!process.env.TURSO_AUTH_TOKEN)){
  if(path==='/api/me')return send({user:null,phoneOnly:true});
  if(path==='/api/tg-draft' && req.method==='POST'){
   const body=await readJsonBody(req);
   const cart=checkCart(body.cart);
   return send({id:null,param:encodeCartParam(cart)});
  }
  reject('Buyurtma uchun +998 99 890 73 03 raqamiga telefon qiling.',503);
 }

 const sid=hash(req.headers.cookie?.match(/(?:^|; *)psprokat=([a-f0-9]{64})(?:;|$)/)?.[1]||'');
 const uid=(await get('SELECT uid FROM sessions WHERE token=? AND expires>?',sid,Date.now()))?.uid;
 if(path==='/api/me' && req.method==='GET')return send(await state(uid));
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))reject('Noto‘g‘ri so‘rov.',405);
 if(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin && req.headers.origin!==publicUrl && req.headers.origin!==(secure?'https://':'http://')+req.headers.host))reject('So‘rov rad etildi.',403);
 const body=await readJsonBody(req);
 if(!body||typeof body!=='object'||Array.isArray(body))reject('So‘rov xato.');

 if(path==='/api/tg-draft'){
  limit((req.socket?.remoteAddress||'local')+'-draft',60);
  const cart=checkCart(body.cart);
  const id=randomBytes(6).toString('base64url');
  await run('INSERT INTO tg_drafts(id,payload,created) VALUES(?,?,?)',id,JSON.stringify(cart),Date.now());
  return send({id,param:'d_'+id});
 }
 if(path==='/api/logout'){
   await run('DELETE FROM sessions WHERE token=?',sid);res.setHeader('Set-Cookie',cookie('',0,secure));return send({user:null});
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
   res.setHeader('Set-Cookie',cookie(token,2592000,secure));return send(await state(id));
 }
 if(!uid||uid!==body.uid)reject('Profilga qayta kiring.',401);
 if(path==='/api/state'){
   const {favorites,cart}=body;
   if(!Array.isArray(favorites)||favorites.some(n=>!library.has(n)))reject('O‘yin topilmadi.');
   await run('UPDATE users SET favorites=?,cart=? WHERE id=?',JSON.stringify([...new Set(favorites)]),cart===null?null:JSON.stringify(checkCart(cart)),uid);
   return send({ok:true});
 }
 if(path==='/api/order'){
   const cart=checkCart(body.cart);
   const address=clean(body.address,250);
   const date=clean(body.date,10),note=clean(body.note,500),key=clean(body.requestId,70);
   if(!/^[a-z\d-]{15,70}$/i.test(key)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<tzDate()||address.length<4)reject('Sana va manzilni tekshiring.');
   const total=quote(cart,date);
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
 const publicUrl=getPublicUrl();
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
  const parsedUrl=new URL(req.url,'http://localhost');
  if(parsedUrl.pathname.startsWith('/api/'))await api(req,res,parsedUrl.pathname,parsedUrl.search);
  else serve(req,res,parsedUrl.pathname);
 }catch(e){
  if(!e.status)console.error(e.message);
  res.statusCode=e.status||500;
  res.end(JSON.stringify({error:e.status?e.message:'Server xatosi. Qayta urinib ko‘ring.'}));
 }
}
if(!process.env.VERCEL&&process.argv[1]===fileURLToPath(import.meta.url)){
 const publicUrl=getPublicUrl();
 createServer(handleRequest).listen(port,process.env.HOST||'127.0.0.1',async ()=>{
  console.log('PlayStation Prokat '+publicUrl);
  if(process.env.TELEGRAM_BOT_TOKEN&&process.env.TELEGRAM_MODE!=='webhook'&&process.env.DISABLE_BOT!=='1'){
   const {startBotPolling}=await import('./bot.js');
   startBotPolling();
  }
 });
}
