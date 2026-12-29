import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';

process.env.SITE_URL='https://prokat.example.uz';
for(const key of ['VERCEL','TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','TELEGRAM_ADMIN_CHAT_ID','TELEGRAM_ADMIN_CODE'])delete process.env[key];
process.env.PROKAT_DB=':memory:';

const {encodeCartParam,decodeCartParam,buildSiteUrl,parseSiteParams}=await import('../js/deeplink.js');
const {createBot}=await import('../bot-core.js');
const {handleRequest}=await import('../server.js');
const {run,get}=await import('../db.js');

async function postJson(path,data,headers={}){
 const body=JSON.stringify(data);
 const req=Readable.from([Buffer.from(body)]);
 req.url=path;
 req.method='POST';
 req.socket={remoteAddress:'127.0.0.1'};
 req.headers=Object.fromEntries(new Headers({'Content-Type':'application/json',origin:'https://prokat.example.uz',...headers}));
 const resHeaders=new Headers();
 const res={statusCode:200,setHeader:(k,v)=>resHeaders.set(k,v),end(d){this.body=d}};
 await handleRequest(req,res);
 return {status:res.statusCode,json:JSON.parse(res.body||'{}')};
}

function makeHarness(){
 const sent=[];
 const locations=[];
 const bot=createBot({
  getPublicUrl:()=>'https://prokat.example.uz',
  adminChatIds:'999000',
  reverseGeocode:async (lat,lon)=>`Chilonzor tumani, Toshkent (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
  callApi:async (method,params)=>{
   if(method==='sendMessage')sent.push(params);
   if(method==='editMessageText')sent.push({...params,edited:true});
   if(method==='sendLocation')locations.push(params);
   return {message_id:sent.length};
  }
 });
 let uid=100;
 const sendText=(text,fromId=555001,extra={})=>bot.handleUpdate({
  update_id:++uid,
  message:{
   message_id:uid,
   chat:{id:fromId,type:'private'},
   from:{id:fromId,first_name:'Sardor',last_name:'Bek',username:'sardor_dev'},
   text,
   ...extra
  }
 });
 const sendContact=(phone_number,fromId=555001)=>bot.handleUpdate({
  update_id:++uid,
  message:{
   message_id:uid,
   chat:{id:fromId,type:'private'},
   from:{id:fromId,first_name:'Sardor',last_name:'Bek',username:'sardor_dev'},
   contact:{phone_number,first_name:'Sardor',user_id:fromId}
  }
 });
 const sendLocation=(latitude,longitude,fromId=555001)=>bot.handleUpdate({
  update_id:++uid,
  message:{
   message_id:uid,
   chat:{id:fromId,type:'private'},
   from:{id:fromId,first_name:'Sardor',last_name:'Bek',username:'sardor_dev'},
   location:{latitude,longitude}
  }
 });
 const press=(data,fromId=555001)=>bot.handleUpdate({
  update_id:++uid,
  callback_query:{
   id:'cq_'+uid,
   from:{id:fromId,first_name:'Sardor',last_name:'Bek',username:'sardor_dev'},
   message:{message_id:10,chat:{id:fromId,type:'private'}},
   data
  }
 });
 return {bot,sent,locations,sendText,sendContact,sendLocation,press};
}

test('Deep-link encodes/decodes PS5 kit and extras under 64 chars and parses site URL',()=>{
 const cart={model:'PS5',kit:2,hours:20,pads:4,extras:['UFC 4','PES 27'],request:'FIFA 27 kerak'};
 const param=encodeCartParam(cart);
 assert.ok(param.startsWith('p_PS5_2_'));
 assert.ok(param.length<=64);
 const decoded=decodeCartParam(param);
 assert.equal(decoded.model,'PS5');
 assert.equal(decoded.kit,2);
 assert.deepEqual(decoded.extras,['UFC 4','PES 27']);
 const url=buildSiteUrl('https://prokat.example.uz',cart,'cart');
 const parsed=parseSiteParams(new URL(url).search);
 assert.deepEqual(parsed.cart,cart);
 assert.equal(parsed.open,'cart');
});

test('Website /api/tg-draft saves full bundle and full Telegram order generates order number',async()=>{
 const draftRes=await postJson('/api/tg-draft',{
  cart:{model:'PS5',kit:2,hours:20,pads:4,extras:['UFC 4'],request:'Mortal Kombat ham bolsin'}
 });
 assert.equal(draftRes.status,200);
 assert.ok(draftRes.json.param.startsWith('d_'));

 const h=makeHarness();
 await h.sendText('/start '+draftRes.json.param);
 const m1=h.sent.at(-1);
 assert.match(m1.text,/Sardor Bek/);
 assert.match(m1.text,/@sardor_dev/);
 assert.match(m1.text,/555001/);
 assert.match(m1.text,/PS5 #2/);
 assert.equal(m1.reply_markup.keyboard[0][0].request_contact,true);

 // User shares phone number -> automatically displays the selected PS5 #2 bundle and asks confirmation
 await h.sendContact('998901112233');
 const m2=h.sent.at(-1);
 assert.match(m2.text,/PlayStation 5/);
 assert.match(m2.text,/To‘plam #2/);
 assert.match(m2.text,/(400|300) 000 so‘m/);
 assert.match(m2.text,/Mana shu sizning to‘plamingizmi/);

 // User presses "Yo'q" / "Boshqasini tanlash" -> chooses PS4 #4
 await h.press('bundle:other');
 assert.match(h.sent.at(-1).text,/Konsolni tanlang/);
 await h.press('m:PS4');
 await h.press('k:PS4:4');
 await h.press('pick:PS4:4');
 assert.match(h.sent.at(-1).text,/PlayStation 4/);
 assert.match(h.sent.at(-1).text,/(150|200) 000 so‘m/);
 assert.match(h.sent.at(-1).text,/Mana shu sizning to‘plamingizmi/);

 // Confirm bundle -> requests one-tap location
 await h.press('bundle:yes');
 const locPrompt=h.sent.at(-1);
 assert.match(locPrompt.text,/lokatsiyangizni yubora olasizmi/i);
 assert.equal(locPrompt.reply_markup.keyboard[0][0].request_location,true);

 // User taps location -> reverse-geocodes and asks for working phone
 await h.sendLocation(41.2995,69.2401);
 const phonePrompt=h.sent.at(-1);
 assert.match(phonePrompt.text,/Chilonzor tumani/);
 assert.match(phonePrompt.text,/ishlaydigan telefon raqamingizni/i);

 // User enters working phone -> shows confirmation -> submits order -> gets order number #1
 await h.sendText('99 777 88 99');
 assert.match(h.sent.at(-1).text,/997778899/);
 await h.press('order:date:2099-12-12');
 assert.match(h.sent.at(-1).text,/200 000/);
 await h.press('order:submit');

 const customerMsgs=h.sent.filter(m=>m.chat_id===555001);
 const receipt=customerMsgs.find(m=>m.text.includes('Buyurtma raqami: #1'));
 assert.ok(receipt,'Customer receipt should contain Order Number #1');
 assert.match(receipt.text,/\+998997778899/);
 assert.ok(receipt.reply_markup.inline_keyboard.flat().some(b=>b.url==='https://t.me/+998998907303'));

 const adminMsg=h.sent.find(m=>m.chat_id===999000);
 assert.ok(adminMsg,'Admin should receive notification');
 assert.match(adminMsg.text,/YANGI BUYURTMA #1/);
 assert.match(adminMsg.text,/\+998997778899/);
 assert.equal(h.locations.length,1);
 assert.equal(h.locations[0].chat_id,999000);

 const dbOrder=await get('SELECT * FROM tg_orders WHERE id=1');
 assert.equal(dbOrder.total,200000);
 assert.equal(dbOrder.contact_phone,'+998997778899');
});

test('Bot website-like sections, catalog search, support and webhook endpoint work',async()=>{
 const h=makeHarness();
 await h.sendText('/start p_PS5_1',777001);
 await h.sendText('+998 90 555 44 33',777001);
 assert.match(h.sent.at(-1).text,/PlayStation 5/);
 await h.sendText('🕹 O‘yinlar katalogi',777001);
 assert.match(h.sent.at(-1).text,/O‘yinlar katalogi/);
 await h.sendText('gta 6',777001);
 assert.match(h.sent.at(-1).text,/topilgan o‘yinlar/i);
 await h.sendText('💬 Qo‘llab-quvvatlash',777001);
 assert.match(h.sent.at(-1).text,/https:\/\/t\.me\/\+998998907303/);
 await h.sendText('ℹ️ Shartlar va Tartib',777001);
 assert.match(h.sent.at(-1).text,/Garov sharti/);

 // Auto-admin registration when operator phone +998998907303 shares contact
 await h.sendContact('+998998907303',888001);
 const adminRow=await get('SELECT is_admin FROM tg_users WHERE tg_id=888001');
 assert.equal(adminRow.is_admin,1);

 // Webhook endpoint check
 process.env.TELEGRAM_BOT_TOKEN='test-token';
 process.env.TELEGRAM_WEBHOOK_SECRET='secret123';
 const forbidden=await postJson('/api/telegram',{update_id:1},{origin:''});
 assert.equal(forbidden.status,403);
 const okHook=await postJson('/api/telegram',{update_id:2},{'x-telegram-bot-api-secret-token':'secret123',origin:''});
 assert.equal(okHook.status,200);
 delete process.env.TELEGRAM_WEBHOOK_SECRET;
 delete process.env.TELEGRAM_BOT_TOKEN;
});
