import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {existsSync} from 'node:fs';
import {onRequest,offers,models,library,quote,mismatch,delivery} from '../js/catalog.js';
import {covers,coverSrc} from '../js/covers.js';

// Exercise the same handler in process. No network or production database is required.
const url='https://test.example.invalid';
process.env.SITE_URL=url;
for (const key of ['VERCEL','TURSO_DATABASE_URL','TURSO_AUTH_TOKEN'])delete process.env[key];
process.env.PROKAT_DB=':memory:';
const {handleRequest}=await import('../server.js');
async function sendRequest(path,{method='GET',headers={},body}={}){
 const req=Readable.from(body?[Buffer.from(body)]:[]);
 req.url=new URL(path).pathname;
 req.method=method;
 req.socket={remoteAddress:'127.0.0.1'};
 req.headers=Object.fromEntries(new Headers(headers));
 const result=new Headers();
 const res={statusCode:200,setHeader:(k,v)=>result.set(k,v),end(data){this.body=data}};
 await handleRequest(req,res);
 return new Response(res.body,{status:res.statusCode,headers:result});
}
function client(){
 let cookie='';
 return async (path,data,status=200)=>{
  const res=await sendRequest(url+'/api/'+path,{method:data?'POST':'GET',headers:{cookie,'Content-Type':'application/json',origin:url},body:JSON.stringify(data)});
  const result=await res.json();
  assert.equal(res.status,status,JSON.stringify(result));
  if(res.headers.has('set-cookie')){
   const session=res.headers.get('set-cookie');
   assert.match(session,/HttpOnly; SameSite=Lax/);
   cookie=session.split(';')[0];
  }
  return result;
 };
}

const cart={model:'PS5',kit:1,hours:20,pads:4,extras:[],request:''};
test('All 15 rental options have the correct 20-hour bundled price',()=>{
 assert.deepEqual(models.map(m=>offers[m].kits.length),[1,9,5]);
 for(const model of models)for(let kit=1;kit<=offers[model].kits.length;kit++){
   const expected=model==='PS3'?100000:model==='PS5'?400000:150000;
   const weekend={PS3:150000,PS4:200000,PS5:300000}[model];
   for(const [date,price] of [['2027-01-01',expected],['2027-01-02',weekend],['2027-01-03',weekend],['2027-01-04',expected]])
    assert.equal(quote({...cart,model,kit},date),price);
 }
 assert.equal(delivery('PS5'),'Shahar ichida bepul');
 for(const model of ['PS3','PS4'])assert.equal(delivery(model),'Manzilga qarab');
});
test('Every PS5 includes GTA 6, PS3 titles by request, all local covers exist',()=>{
 assert.equal(offers.PS3.kits[0].games.length,0);
 for(const k of offers.PS5.kits)assert.ok(k.games.includes('GTA 6'));
 assert.deepEqual(library.get('GTA 6'),['PS5']);
 assert.deepEqual(library.get('GTA 5'),models);
 assert.equal(covers.size,library.size);
 for(const name of library.keys())assert.ok(existsSync(coverSrc(name)),name);
});
test('Reject invalid rentals, duplicates, oversized requests and incompatible titles',()=>{
 assert.throws(()=>quote(null));
 for(const invalid of [{model:'PS2'},{kit:0},{kit:6},{kit:1.1},{pads:3},{hours:24},{extras:['GTA 6']},{request:'A'.repeat(251)},{extras:['UFC 5','UFC 5']}]){
  assert.throws(()=>quote({...cart,...invalid}));
 }
 assert.throws(()=>quote({...cart,model:'PS4',extras:['GTA 6']}),{message:mismatch});
 assert.throws(()=>quote({...cart,extras:['Blur']}),{message:mismatch});
 assert.equal(quote({...cart,model:'PS3',extras:['Blur']},'2027-01-01'),100000);
 assert.equal(quote({...cart,extras:['UFC 5']},'2027-01-01'),400000);
});
test('Registration, persistent cart, login by phone and email, orders and user separation',async()=>{
 const request=client(),other=client();
 const input={name:'Test A',phone:'+998 00 000 00 01',email:'test@example.invalid',password:'TryInMemoryOnly'};
 assert.deepEqual(await request('me'),{user:null});
 await request('register',{...input,phone:'abc'},400);
 const account=await request('register',input);
 const uid=account.user.id;
 assert.equal(account.user.phone,'+998000000001');
 assert.equal(account.user.secret,undefined);
 const favorites=['Blur','GTA 6'];
 const c={...cart,model:'PS4',kit:9,extras:['Tekken 7'],request:'Test game'};
 await request('state',{uid,favorites,cart:c});
 assert.deepEqual((await request('me')).favorites,favorites);
 await request('logout',{});
 await request('state',{uid,favorites,cart:c},401);
 await request('login',{login:input.email,password:'incorrect'},401);
 const again=await request('login',{login:input.email.toUpperCase(),password:input.password});
 assert.deepEqual(again.cart,c);
 const order={uid,cart:c,total:1,requestId:'isolated-test-order-001',date:'2099-12-09',address:'Test street 8',note:'Test'};
 const bad=await request('order',{...order,cart:{...cart,model:'PS4',extras:['GTA 6']}},400);
 assert.equal(bad.error,mismatch);
 await request('order',{...order,date:'2099-02-30'},400);
 await request('order',{...order,address:''},400);
 const placed=await request('order',order);
 assert.equal(placed.cart,null);
 assert.equal(placed.orders[0].total,150000);
 assert.deepEqual(placed.orders[0].details,c);
 assert.equal((await request('order',order)).orders.length,1);
 await request('logout',{});
 const logged=await request('login',{login:'000000001',password:input.password});
 assert.equal(logged.orders.length,1);
 assert.deepEqual(logged.favorites,favorites);
 await other('register',input,409);
 const b=await other('register',{name:'Test B',phone:'000000002',password:input.password});
 assert.equal(b.user.email,null);
 assert.deepEqual(b.orders,[]);
 await other('order',order,401);
 const second=await other('order',{...order,uid:b.user.id,cart,date:'2099-12-12'});
 assert.equal(second.orders[0].total,300000);
 assert.equal((await request('me')).orders.length,1);
});
test('Static assets, SEO and private data boundary',async()=>{
 const html=await (await sendRequest(url)).text();
 assert.ok(html.includes(`rel="canonical" href="${url}/"`));
 const schema=JSON.parse(html.match(/application\/ld\+json">([^<]+)/)[1]);
 assert.equal(schema.telephone,'+998998907303');
 assert.deepEqual(schema.hasOfferCatalog.itemListElement.map(o=>o.price),[100000,150000,400000,150000,200000,300000]);
 assert.ok(html.includes('150 000 <'));
 assert.ok(html.includes('400 000 <'));
 assert.ok(html.includes('Shanba–yakshanba'));
 assert.equal(schema.name,'PlayStation Prokat');
 assert.ok((await (await sendRequest(url+'/sitemap.xml')).text()).includes(url+'/'));
 assert.ok((await (await sendRequest(url+'/robots.txt')).text()).includes(url+'/sitemap.xml'));
 for(const path of ['/assets/dualsense.glb','/assets/share.png','/credits.html','/js/vendor/LICENSE.txt','/js/scene.js','/js/app.js','/js/covers.js','/style.css']){
  const res=await sendRequest(url+path);
  assert.equal(res.status,200,path);assert.ok((await res.arrayBuffer()).byteLength>100);
 }
 for(const path of ['/data/prokat.sqlite','/server.js','/dev/preview.cjs','/orders.js'])assert.equal((await sendRequest(url+path)).status,404);
});

test('Vercel without a persistent database provides a phone-only checkout',async()=>{
 process.env.VERCEL='1';
 try{
   const request=client();
   assert.deepEqual(await request('me'),{user:null,phoneOnly:true});
   assert.match((await request('order',{cart},503)).error,/998 99 890 73 03/);
   assert.equal((await sendRequest(url)).status,200);
 }finally{delete process.env.VERCEL}
});

test('Extra titles are available by request outside the existing packs',()=>{
 for(const game of ['eFootball PES 2021','UFC 3','UFC 4','EA Sports FC 27','PES 27']){
  assert.ok(library.get(game).includes('PS4'));
  assert.ok(library.get(game).includes('PS5'));
  for(const model of ['PS4','PS5'])for(const [i,pack] of offers[model].kits.entries()){
   const included=pack.games.includes(game);
   if(['UFC 3','PES 27'].includes(game))assert.ok(onRequest(model,game));
   assert.equal(quote({...cart,model,kit:i+1,extras:included?[]:[game]},'2027-01-01'),model==='PS4'?150000:400000);
  }
 }
 assert.throws(()=>quote({...cart,model:'PS3',extras:['PES 27']}),{message:mismatch});
});
