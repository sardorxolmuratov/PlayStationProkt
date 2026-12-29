import {rentalPrice,tariffNote,library,models,offers,onRequest,quote,money,delivery} from './js/catalog.js';
import {covers,gameLabel} from './js/covers.js';
import {decodeCartParam,buildSiteUrl} from './js/deeplink.js';
import {get,run} from './db.js';

const FEATURED=['GTA 6','EA Sports FC 26','Mortal Kombat 1','Forza Horizon 5','Red Dead Redemption 2','Spider-Man 2','It Takes Two','UFC 5'];
export const GAME_NAMES=[...FEATURED,...[...library.keys()].filter(n=>!FEATURED.includes(n))];
const STATUS_LABELS={new:'🆕 Yangi',confirmed:'✅ Tasdiqlandi',delivering:'🚗 Yo‘lda',done:'🏁 Yakunlandi',cancelled:'❌ Bekor qilindi'};
const WEEKEND_NOTE='Shanba–yakshanba: PS3 — 150 000, PS4 — 200 000, PS5 — 300 000 so‘m.';

export const clean=(str,max=160)=>typeof str==='string'?str.trim().slice(0,max):'';
export const tzDate=()=>new Date(Date.now()+5*3600000).toISOString().slice(0,10);
export const tomorrowDate=()=>new Date(Date.now()+29*3600000).toISOString().slice(0,10);

export function phoneNumber(v){
 let digits=clean(v,40).replace(/[\s()+-]/g,'');
 if(/^\d{9}$/.test(digits))digits='998'+digits;
 return /^998\d{9}$/.test(digits)?'+'+digits:'';
}

export function escHtml(v){
 return String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

function normalizeSearch(str){
 return String(str||'').toLowerCase().replace(/[^a-z0-9]/g,'')
  .replace('grandtheftauto','gta').replace('needforspeed','nfs')
  .replace('mortalkombat','mk').replace('reddeadredemption','rdr')
  .replace('callofduty','cod').replace('vedmak','witcher')
  .replace('orgimchakodam','spiderman').replace(/^easportsfc|^eafc|^fc/,'fifa')
  .replace('forza5','forzahorizon5').replace(/^pes21$/,'pes2021')
  .replace(/^efootball(?:20)?27$/,'pes27');
}

function isPublicSiteUrl(url){
 try{
  const u=new URL(url);
  return ['http:','https:'].includes(u.protocol)&&!/^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(u.hostname)&&!u.hostname.endsWith('.invalid');
 }catch{return false}
}

export function safeParse(raw,fallback=null){
 if(!raw)return fallback;
 try{return JSON.parse(raw)}catch{return fallback}
}

export function validateCart(raw){
 if(!raw||typeof raw!=='object')return null;
 const candidate={
  model:raw.model,
  hours:20,
  kit:Number(raw.kit||1),
  pads:4,
  extras:Array.isArray(raw.extras)?[...new Set(raw.extras)]:[],
  request:typeof raw.request==='string'?raw.request.slice(0,250):''
 };
 try{quote(candidate);return candidate}catch{return null}
}

async function defaultReverseGeocode(lat,lon){
 try{
  const res=await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=uz`,{
   headers:{'User-Agent':'PlayStationProkatBot/1.0 (+https://t.me/playstationorder_bot)'},
   signal:AbortSignal.timeout(3500)
  });
  if(!res.ok)return '';
  const data=await res.json();
  return clean(data.display_name||'',220);
 }catch{return ''}
}

export function createTelegramApi(token){
 const base=`https://api.telegram.org/bot${token}/`;
 return async function callApi(method,params={}){
  const res=await fetch(base+method,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify(params),
   signal:AbortSignal.timeout(35000)
  });
  const data=await res.json().catch(()=>({ok:false,description:`HTTP ${res.status}`}));
  if(!data.ok){
   const err=new Error(data.description||`Telegram API xatosi (${method})`);
   err.code=data.error_code;
   err.method=method;
   throw err;
  }
  return data.result;
 };
}

export function createBot(options={}){
 const supportUrl=options.supportUrl||process.env.SUPPORT_TG_URL||'https://t.me/+998998907303';
 const supportPhone=options.supportPhone||process.env.SUPPORT_PHONE||'+998998907303';
 const botUsername=options.botUsername||process.env.TELEGRAM_BOT_USERNAME||'playstationorder_bot';
 const adminCode=options.adminCode||process.env.TELEGRAM_ADMIN_CODE||'';
 const getPublicUrl=options.getPublicUrl||(()=>process.env.SITE_URL||'http://localhost:3588');
 const reverseGeocode=options.reverseGeocode||defaultReverseGeocode;
 const callApi=options.callApi||(options.token?createTelegramApi(options.token):null);

 const staticAdmins=()=>new Set(
  String(options.adminChatIds??process.env.TELEGRAM_ADMIN_CHAT_ID??'')
   .split(',').map(s=>Number(s.trim())).filter(n=>Number.isInteger(n)&&n!==0)
 );

 const mainMenuKeyboard=(user)=>({
  keyboard:[
   [{text:'🎮 Konsollar va To‘plamlar'},{text:'🕹 O‘yinlar katalogi'}],
   [{text:user?.cart?'🛒 Savatim (1)':'🛒 Savatim'},{text:'📦 Buyurtmalarim'}],
   [{text:'ℹ️ Shartlar va Tartib'},{text:'💬 Qo‘llab-quvvatlash'}],
   [{text:'👤 Profilim'},{text:'🌐 Saytni ochish'}]
  ],
  resize_keyboard:true
 });

 const phoneKeyboard=(allowMenu=true)=>({
  keyboard:[
   [{text:'📱 Telefon raqamini ulashish',request_contact:true}],
   ...(allowMenu?[[{text:'📋 Asosiy menyu'},{text:'💬 Qo‘llab-quvvatlash'}]]:[[{text:'💬 Qo‘llab-quvvatlash'}]])
  ],
  resize_keyboard:true,
  one_time_keyboard:true
 });

 const locationKeyboard=()=>({
  keyboard:[
   [{text:'📍 Joylashuvni avtomatik aniqlash',request_location:true}],
   [{text:'🔄 To‘plamni o‘zgartirish'},{text:'💬 Qo‘llab-quvvatlash'}],
   [{text:'🏠 Asosiy menyu'}]
  ],
  resize_keyboard:true,
  one_time_keyboard:true
 });

 const workingPhoneKeyboard=(savedPhone)=>({
  keyboard:[
   ...(savedPhone?[[{text:`📞 Shu raqam ishlaydi: ${savedPhone}`}]]:[]),
   [{text:'📱 Boshqa raqamni ulashish',request_contact:true}],
   [{text:'📍 Lokatsiyani qayta yuborish'},{text:'🏠 Asosiy menyu'}]
  ],
  resize_keyboard:true,
  one_time_keyboard:true
 });

 const supportButtons=(siteCart=null)=>{
  const rows=[];
  const siteUrl=buildSiteUrl(getPublicUrl(),siteCart,siteCart?'cart':'');
  if(isPublicSiteUrl(siteUrl))rows.push([{text:siteCart?'🌐 Tanlangan to‘plamni saytda ochish':'🌐 Saytni ochish',url:siteUrl}]);
  rows.push([{text:'💬 Qo‘llab-quvvatlashga yozish',url:supportUrl}]);
  return rows;
 };

 async function safeSend(chatId,text,extra={}){
  if(!callApi)return null;
  try{
   return await callApi('sendMessage',{chat_id:chatId,text,parse_mode:'HTML',disable_web_page_preview:true,...extra});
  }catch(err){
   if(String(err.message).includes('BUTTON_URL_INVALID')&&extra.reply_markup?.inline_keyboard){
    const cleaned=extra.reply_markup.inline_keyboard.map(row=>row.filter(btn=>!btn.url)).filter(r=>r.length);
    return await callApi('sendMessage',{chat_id:chatId,text,parse_mode:'HTML',disable_web_page_preview:true,reply_markup:cleaned.length?{inline_keyboard:cleaned}:undefined});
   }
   throw err;
  }
 }

 async function safeEdit(chatId,messageId,text,extra={}){
  if(!callApi)return null;
  try{
   return await callApi('editMessageText',{chat_id:chatId,message_id:messageId,text,parse_mode:'HTML',disable_web_page_preview:true,...extra});
  }catch(err){
   if(String(err.message).includes('message is not modified'))return null;
   return await safeSend(chatId,text,extra);
  }
 }

 async function upsertUser(from){
  const now=Date.now();
  const existing=await get('SELECT * FROM tg_users WHERE tg_id=?',from.id);
  const first=clean(from.first_name||'',80);
  const last=clean(from.last_name||'',80);
  const uname=clean(from.username||'',80);
  if(!existing){
   await run('INSERT INTO tg_users(tg_id,first_name,last_name,username,updated) VALUES(?,?,?,?,?)',from.id,first,last,uname,now);
   return hydrateUser(await get('SELECT * FROM tg_users WHERE tg_id=?',from.id));
  }
  await run('UPDATE tg_users SET first_name=?,last_name=?,username=?,updated=? WHERE tg_id=?',first,last,uname,now,from.id);
  return hydrateUser({...existing,first_name:first,last_name:last,username:uname,updated:now});
 }

 function hydrateUser(row){
  if(!row)return null;
  return {
   ...row,
   cart:validateCart(safeParse(row.cart)),
   draft:safeParse(row.draft_order,{})||{},
   favorites:safeParse(row.favorites,[]).filter(g=>library.has(g))
  };
 }

 async function saveUserState(user,patch={}){
  const next={...user,...patch};
  const cartJson=next.cart?JSON.stringify(next.cart):null;
  const draftJson=JSON.stringify(next.draft||{});
  const favJson=JSON.stringify(next.favorites||[]);
  await run(
   'UPDATE tg_users SET phone=?,contact_phone=?,step=?,cart=?,draft_order=?,favorites=?,is_admin=?,updated=? WHERE tg_id=?',
   next.phone||'',next.contact_phone||'',next.step||'idle',cartJson,draftJson,favJson,next.is_admin?1:0,Date.now(),user.tg_id
  );
  return next;
 }

 function formatUserCard(user){
  const fullName=[user.first_name,user.last_name].filter(Boolean).join(' ')||'Foydalanuvchi';
  const uname=user.username?`@${escHtml(user.username)}`:'Ko‘rsatilmagan';
  const phone=user.phone?escHtml(user.phone):'Hali kiritilmagan';
  const work=user.contact_phone&&user.contact_phone!==user.phone?`\n• Ishlaydigan raqam: <b>${escHtml(user.contact_phone)}</b>`:'';
  return [
   '👤 <b>Sizning ma’lumotlaringiz:</b>',
   `• Ism: <b>${escHtml(fullName)}</b>`,
   `• Username: ${uname}`,
   `• Telegram ID: <code>${user.tg_id}</code>`,
   `• Telefon: <b>${phone}</b>${work}`
  ].join('\n');
 }

 function formatBundleCard(cart,date){
  const pack=offers[cart.model].kits[cart.kit-1];
  const lines=[
   `🎮 <b>PlayStation ${cart.model[2]}</b>${cart.model!=='PS3'?` · <b>To‘plam #${cart.kit}</b>`:''}`,
   `⏱ Muddat: <b>20 soat</b> · 🎮 <b>4 ta ${cart.model==='PS4'?'original ':''}geympad</b>`,
   `💰 Ijara narxi: <b>${money(quote(cart,date))}</b>`,
   `🚚 Yetkazish: <b>${delivery(cart.model)}</b>`,
   `🪪 Garov: pasport yoki haydovchilik guvohnomasining asli`
  ];
  if(cart.model==='PS3'){
   lines.push('🕹 <i>Asosiy mashhur o‘yinlar jamlangan. Kerakli o‘yinni so‘rov sifatida yozishingiz mumkin.</i>');
  }else{
   lines.push(`\n🕹 <b>To‘plamdagi o‘yinlar (${pack.games.length} ta):</b>\n${pack.games.map(g=>'• '+escHtml(gameLabel(g))).join('\n')}`);
  }
  if(cart.extras?.length){
   lines.push(`\n➕ <b>Qo‘shimcha so‘ralgan o‘yinlar:</b>\n${cart.extras.map(g=>'• '+escHtml(gameLabel(g))).join('\n')}`);
  }
  if(cart.request){
   lines.push(`\n📝 <b>Qo‘shimcha o‘yin so‘rovi:</b> ${escHtml(cart.request)}`);
  }
  lines.push(tariffNote(cart.model));
  return lines.join('\n');
 }

 function bundleConfirmMarkup(cart){
  const rows=[
   [{text:'✅ Ha, shu to‘plam',callback_data:'bundle:yes'},{text:'❌ Yo‘q',callback_data:'bundle:no'}],
   [{text:'🔄 Boshqasini tanlash',callback_data:'bundle:other'}],
   [{text:'➕ O‘yin qo‘shish',callback_data:'cat:all:0'},{text:'📝 O‘yin nomini yozish',callback_data:'cart:req'}],
   ...supportButtons(cart)
  ];
  return {inline_keyboard:rows};
 }

 async function sendBundlePrompt(chatId,user,prefixText=''){
  const cart=user.cart;
  if(!cart)return sendConsolesMenu(chatId);
  user=await saveUserState(user,{step:'confirm_bundle'});
  const siteUrl=buildSiteUrl(getPublicUrl(),cart,'cart');
  const siteLine=!isPublicSiteUrl(siteUrl)?`\n🔗 Sayt havolasi: ${escHtml(siteUrl)}`:'';
  const text=[
   prefixText,
   '📦 <b>Tanlangan to‘plamingiz:</b>\n',
   formatBundleCard(cart),
   siteLine,
   '\n❓ <b>Mana shu sizning to‘plamingizmi?</b>'
  ].filter(Boolean).join('\n');
  await safeSend(chatId,text,{reply_markup:bundleConfirmMarkup(cart)});
  return user;
 }

 async function sendConsolesMenu(chatId,messageId=null){
  const text=[
   '🎮 <b>Konsolni tanlang</b>',
   'Har bir to‘plamga <b>20 soat</b> va <b>4 ta geympad</b> kiradi:\n',
   `🔵 <b>PlayStation 3</b> — <b>${money(rentalPrice("PS3"))}</b> (Klassik, yetkazish manzilga qarab)`,
   `🟡 <b>PlayStation 4</b> — <b>${money(rentalPrice("PS4"))}</b> (9 ta to‘plam, 4 ta original geympad)`,
   `🟢 <b>PlayStation 5</b> — <b>${money(rentalPrice("PS5"))}</b> (5 ta to‘plam, har birida GTA 6, shahar ichida bepul yetkazish)\n⚠️ <i>${WEEKEND_NOTE}</i>`
  ].join('\n');
  const reply_markup={
   inline_keyboard:[
    [{text:`🔵 PlayStation 3 — ${money(rentalPrice("PS3"))}`,callback_data:'m:PS3'}],
    [{text:`🟡 PlayStation 4 (9 ta to‘plam) — ${money(rentalPrice("PS4"))}`,callback_data:'m:PS4'}],
    [{text:`🟢 PlayStation 5 (5 ta to‘plam) — ${money(rentalPrice("PS5"))}`,callback_data:'m:PS5'}],
    [{text:'🕹 O‘yinlar katalogini ko‘rish',callback_data:'cat:all:0'}],
    ...supportButtons()
   ]
  };
  if(messageId)return safeEdit(chatId,messageId,text,{reply_markup});
  return safeSend(chatId,text,{reply_markup});
 }

 async function sendModelKits(chatId,model,selectedKit=1,messageId=null){
  const list=offers[model].kits;
  const kitIdx=Math.max(1,Math.min(list.length,Number(selectedKit)||1));
  const pack=list[kitIdx-1];
  const previewCart={model,hours:20,kit:kitIdx,pads:4,extras:[],request:''};
  const kitButtons=[];
  for(let i=0;i<list.length;i+=3){
   kitButtons.push(list.slice(i,i+3).map((_,off)=>{
    const n=i+off+1;
    return {text:(n===kitIdx?'✅ ':'')+`#${n}`,callback_data:`k:${model}:${n}`};
   }));
  }
  const text=[
   `🎮 <b>PlayStation ${model[2]}</b>${list.length>1?` · <b>To‘plam #${kitIdx}</b>`:''}`,
   `💰 Narxi: <b>${money(rentalPrice(model))}</b> · 20 soat · 4 ta ${model==='PS4'?'original ':''}geympad`,
   `🚚 Yetkazish: <b>${delivery(model)}</b>`,
   model==='PS3'?'\n🕹 PS3 uchun mashhur o‘yinlar mavjud. Kerakli o‘yin nomini buyurtmada yozing.':`\n🕹 <b>To‘plamdagi o‘yinlar:</b>\n${pack.games.map(g=>'• '+escHtml(gameLabel(g))).join('\n')}`,
   tariffNote(model)
  ].filter(Boolean).join('\n');
  const reply_markup={
   inline_keyboard:[
    ...(list.length>1?kitButtons:[]),
    [{text:'✅ Shu to‘plamni tanlash',callback_data:`pick:${model}:${kitIdx}`}],
    [{text:'🔙 Konsollar',callback_data:'menu:consoles'},{text:'💬 Qo‘llab-quvvatlash',url:supportUrl}]
   ]
  };
  if(messageId)return safeEdit(chatId,messageId,text,{reply_markup});
  return safeSend(chatId,text,{reply_markup});
 }

 async function sendCatalogPage(chatId,filter='all',page=0,user=null,messageId=null){
  const activeFilter=models.includes(filter)?filter:'all';
  const filtered=GAME_NAMES.filter(n=>activeFilter==='all'||library.get(n).includes(activeFilter));
  const pageSize=8;
  const maxPage=Math.max(0,Math.ceil(filtered.length/pageSize)-1);
  const p=Math.max(0,Math.min(maxPage,Number(page)||0));
  const slice=filtered.slice(p*pageSize,(p+1)*pageSize);
  const activeCart=user?.cart;
  const packGames=activeCart?offers[activeCart.model].kits[activeCart.kit-1].games:[];

  const gameRows=slice.map(g=>{
   const id=covers.get(g);
   const inKit=packGames.includes(g);
   const added=activeCart?.extras?.includes(g);
   const mark=inKit?'📦 ':added?'✅ ':'🕹 ';
   return [{text:mark+gameLabel(g),callback_data:`g:${id}:${activeFilter}:${p}`}];
  });
  const filterRow=['all',...models].map(f=>({
   text:(f===activeFilter?'• ':'')+(f==='all'?'Barchasi':f),
   callback_data:`cat:${f}:0`
  }));
  const navRow=[];
  if(p>0)navRow.push({text:'⬅️ Oldingi',callback_data:`cat:${activeFilter}:${p-1}`});
  navRow.push({text:`${p+1}/${maxPage+1}`,callback_data:'noop'});
  if(p<maxPage)navRow.push({text:'Keyingi ➡️',callback_data:`cat:${activeFilter}:${p+1}`});

  const text=[
   `🕹 <b>O‘yinlar katalogi</b> (${filtered.length} ta o‘yin)`,
   activeCart?`🛒 Savatdagi konsol: <b>${activeCart.model}</b>${activeCart.model!=='PS3'?' #'+activeCart.kit:''}`:'💡 O‘yinni bosib batafsil ko‘ring yoki savatga qo‘shing.',
   '🔎 Qidirish uchun o‘yin nomini yozishingiz mumkin (masalan: <code>GTA</code>, <code>FIFA</code>, <code>UFC</code>).'
  ].join('\n');
  const reply_markup={
   inline_keyboard:[
    filterRow,
    ...gameRows,
    navRow,
    [{text:'🔎 O‘yin qidirish',callback_data:'cat:search'},{text:'🛒 Savat',callback_data:'menu:cart'}]
   ]
  };
  if(messageId)return safeEdit(chatId,messageId,text,{reply_markup});
  return safeSend(chatId,text,{reply_markup});
 }

 async function sendGameDetail(chatId,gameId,backFilter='all',backPage=0,user=null,messageId=null){
  const name=GAME_NAMES.find(n=>covers.get(n)===Number(gameId));
  if(!name)return sendCatalogPage(chatId,backFilter,backPage,user,messageId);
  const consoles=library.get(name)||[];
  const activeCart=user?.cart;
  const packGames=activeCart?offers[activeCart.model].kits[activeCart.kit-1].games:[];
  const inKit=packGames.includes(name);
  const added=activeCart?.extras?.includes(name);
  const reqNote=consoles.some(m=>onRequest(m,name))?'\n📌 <i>Ba’zi modellarda so‘rov asosida qo‘shiladi.</i>':'';
  const rows=[];
  if(activeCart){
   if(inKit)rows.push([{text:'📦 To‘plamingizda bor',callback_data:'noop'}]);
   else if(consoles.includes(activeCart.model)){
    rows.push([{text:added?'➖ Savatdan olib tashlash':'➕ Savatga qo‘shish',callback_data:`tog:${gameId}:${backFilter}:${backPage}`}]);
   }else{
    rows.push([{text:`⚠️ ${activeCart.model} ga mos emas — boshqa konsol tanlash`,callback_data:'menu:consoles'}]);
   }
  }else{
   rows.push(consoles.map(m=>({text:`🎮 ${m} bilan tanlash`,callback_data:`pickg:${m}:${gameId}`})));
  }
  rows.push([{text:'⬅️ Katalogga qaytish',callback_data:`cat:${backFilter}:${backPage}`},{text:'🛒 Savat',callback_data:'menu:cart'}]);
  const text=[
   `🎮 <b>${escHtml(gameLabel(name))}</b>`,
   `🖥 Mos konsollar: <b>${consoles.map(m=>m==='PS3'?'PS3*':m).join(' · ')}</b>`,
   reqNote
  ].filter(Boolean).join('\n');
  if(messageId)return safeEdit(chatId,messageId,text,{reply_markup:{inline_keyboard:rows}});
  return safeSend(chatId,text,{reply_markup:{inline_keyboard:rows}});
 }

 async function sendCartView(chatId,user,messageId=null){
  if(!user.cart){
   const text='🛒 <b>Savatingiz hozircha bo‘sh.</b>\nAvval konsol va to‘plamni tanlang.';
   const reply_markup={inline_keyboard:[[{text:'🎮 Konsol tanlash',callback_data:'menu:consoles'}],[{text:'🕹 O‘yinlar katalogi',callback_data:'cat:all:0'}],...supportButtons()]};
   return messageId?safeEdit(chatId,messageId,text,{reply_markup}):safeSend(chatId,text,{reply_markup});
  }
  const text='🛒 <b>Sizning savatingiz</b>\n\n'+formatBundleCard(user.cart);
  const reply_markup={
   inline_keyboard:[
    [{text:'🚀 Buyurtma berish',callback_data:'bundle:yes'}],
    [{text:'🔄 To‘plamni o‘zgartirish',callback_data:'bundle:other'},{text:'➕ O‘yin qo‘shish',callback_data:'cat:all:0'}],
    [{text:'📝 O‘yin nomini yozish',callback_data:'cart:req'},{text:'🗑 Tozalash',callback_data:'cart:clear'}],
    ...supportButtons(user.cart)
   ]
  };
  return messageId?safeEdit(chatId,messageId,text,{reply_markup}):safeSend(chatId,text,{reply_markup});
 }

 async function sendOrdersList(chatId,user){
  const rows=(await run('SELECT id,total,requested,address,details,status,created FROM tg_orders WHERE tg_id=? ORDER BY id DESC LIMIT 10',user.tg_id)).rows;
  if(!rows.length){
   return safeSend(chatId,'📦 <b>Sizda hali buyurtmalar yo‘q.</b>\nBirinchi buyurtmangizni berish uchun konsol tanlang.',{
    reply_markup:{inline_keyboard:[[{text:'🎮 Konsol tanlash',callback_data:'menu:consoles'}],...supportButtons()]}
   });
  }
  const text='📦 <b>Buyurtmalaringiz tarixi:</b>\n\n'+rows.map(o=>{
   const d=safeParse(o.details,{});
   const st=STATUS_LABELS[o.status]||o.status;
   return `🆔 <b>Buyurtma #${o.id}</b> · ${st}\n• ${escHtml(d.model||'PS')}${d.model!=='PS3'?' #'+d.kit:''} · <b>${money(o.total)}</b>\n• Sana: ${escHtml(o.requested)} · Manzil: ${escHtml(o.address)}`;
  }).join('\n\n');
  return safeSend(chatId,text,{reply_markup:{inline_keyboard:supportButtons()}});
 }

 async function sendTermsInfo(chatId){
  const text=[
   'ℹ️ <b>PlayStation Prokat — Qanday ishlaydi?</b>\n',
   '<b>01. To‘plamni tanlang</b>\nPS3, PS4 yoki PS5 ni tanlang. Dushanba–juma kunlari barcha PS4 to‘plamlari bir xil narxda (150 000 so‘m). PS5 — 400 000 so‘m, barchasida GTA 6 bor.\n',
   '<b>02. O‘yinlarni belgilang</b>\nKatalogdan qo‘shimcha o‘yin qo‘shing yoki xohlagan o‘yiningiz nomini yozib qoldiring.\n',
   '<b>03. Lokatsiya va telefon</b>\nLokatsiyangizni bitta bosish bilan yuboring va ishlaydigan telefon raqamingizni qoldiring. PS5 uchun shahar ichida yetkazish bepul.\n',
   '🪪 <b>Garov sharti:</b> Ijara vaqtida pasport yoki haydovchilik guvohnomasining asli olib qolinadi.',
   `⚠️ <i>${WEEKEND_NOTE}</i>`,
   `\n📞 Aloqa: <b>${escHtml(supportPhone)}</b>`
  ].join('\n');
  return safeSend(chatId,text,{reply_markup:{inline_keyboard:[[{text:'🎮 Konsol tanlash',callback_data:'menu:consoles'}],...supportButtons()]}});
 }

 async function sendSupport(chatId){
  const text=[
   '💬 <b>Qo‘llab-quvvatlash (Support)</b>\n',
   'Savollar, qo‘shimcha o‘yinlar yoki tezkor buyurtma bo‘yicha operatorimizga yozing yoki qo‘ng‘iroq qiling:\n',
   `✈️ Telegram lichka: ${escHtml(supportUrl)}`,
   `📞 Telefon: <b>${escHtml(supportPhone)}</b>`
  ].join('\n');
  return safeSend(chatId,text,{reply_markup:{inline_keyboard:[[{text:'💬 Adminga yozish (Telegram)',url:supportUrl}]]}});
 }

 async function askPhone(chatId,user,hasPendingCart=false){
  user=await saveUserState(user,{step:'await_phone'});
  const intro=hasPendingCart
   ?`\n\n🎮 Saytdan tanlangan to‘plamingiz aniqlandi: <b>${user.cart.model}${user.cart.model!=='PS3'?' #'+user.cart.kit:''}</b> (${money(quote(user.cart))}).`
   :'';
  const text=[
   `👋 Assalomu alaykum! <b>PlayStation Prokat</b> botiga xush kelibsiz.\n`,
   formatUserCard(user)+intro,
   `\n📱 Davom etish uchun pastdagi <b>«📱 Telefon raqamini ulashish»</b> tugmasini bosing yoki telefon raqamingizni yozib yuboring (masalan: <code>+998 90 123 45 67</code>).`
  ].join('\n');
  await safeSend(chatId,text,{reply_markup:phoneKeyboard(!hasPendingCart)});
  return user;
 }

 async function askLocation(chatId,user){
  user=await saveUserState(user,{step:'await_location'});
  const text=[
   '✅ To‘plam tasdiqlandi!\n',
   '📍 <b>Lokatsiyangizni yubora olasizmi?</b>',
   'Pastdagi <b>«📍 Joylashuvni avtomatik aniqlash»</b> tugmasini bosing — ruxsat berishingiz («Razreshit») bilan joylashuvingiz avtomatik aniqlanadi.',
   '<i>(Agar xohlasangiz, manzilingizni matn ko‘rinishida yozib yuborishingiz ham mumkin.)</i>'
  ].join('\n');
  await safeSend(chatId,text,{reply_markup:locationKeyboard()});
  return user;
 }

 async function askWorkingPhone(chatId,user,detectedLabel){
  user=await saveUserState(user,{step:'await_working_phone'});
  const text=[
   `✅ Manzil saqlandi:\n📍 <b>${escHtml(detectedLabel)}</b>\n`,
   '📞 Kuryer yetib borganda va buyurtmani tasdiqlashda bog‘lanish uchun <b>ishlaydigan telefon raqamingizni</b> qoldirib keting (masalan: <code>+998 90 123 45 67</code>):'
  ].join('\n');
  await safeSend(chatId,text,{reply_markup:workingPhoneKeyboard(user.phone)});
  return user;
 }

 async function askFinalConfirm(chatId,user){
  user=await saveUserState(user,{step:'await_confirm'});
  const d=user.draft||{};
  const date=d.requestedDate||tzDate();
  const working=d.workingPhone||user.contact_phone||user.phone;
  const text=[
   '📋 <b>Buyurtma ma’lumotlarini tekshiring:</b>\n',
   formatUserCard(user),
   `📞 Bog‘lanish raqami: <b>${escHtml(working)}</b>`,
   `📅 Ijara sanasi: <b>${escHtml(date)}</b>`,
   `📍 Manzil: <b>${escHtml(d.address||'Kiritilmagan')}</b>`,
   d.note?`📝 Izoh: ${escHtml(d.note)}`:'',
   '\n'+formatBundleCard(user.cart,date)
  ].filter(Boolean).join('\n');
  await safeSend(chatId,text,{
   reply_markup:{
    inline_keyboard:[
     [{text:'✅ Buyurtmani tasdiqlash va raqam olish',callback_data:'order:submit'}],
     [{text:'📅 Bugun',callback_data:`order:date:${tzDate()}`},{text:'📅 Ertaga',callback_data:`order:date:${tomorrowDate()}`},{text:'📝 Izoh yozish',callback_data:'order:note'}],
     [{text:'🔄 To‘plamni o‘zgartirish',callback_data:'bundle:other'},{text:'❌ Bekor qilish',callback_data:'order:cancel'}]
    ]
   }
  });
  return user;
 }

 async function notifyAdmins(order){
  const dbAdmins=(await run('SELECT tg_id FROM tg_users WHERE is_admin=1')).rows.map(r=>r.tg_id);
  const targets=new Set([...staticAdmins(),...dbAdmins]);
  if(!targets.size||!callApi)return;
  const d=order.details;
  const mapLink=order.lat&&order.lon?`\n🗺 <a href="https://maps.google.com/?q=${order.lat},${order.lon}">Google Maps</a> · <a href="https://yandex.uz/maps/?pt=${order.lon},${order.lat}&z=16&l=map">Yandex Maps</a>`:'';
  const adminText=[
   `🔔 <b>YANGI BUYURTMA #${order.id}</b>\n`,
   `👤 Mijoz: <a href="tg://user?id=${order.tg_id}">${escHtml(order.customer_name)}</a>${order.username?' (@'+escHtml(order.username)+')':''}`,
   `🆔 TG ID: <code>${order.tg_id}</code>`,
   order.phone?`📱 Asosiy raqam: <b>${escHtml(order.phone)}</b>`:'',
   `📞 Ishlaydigan raqam: <b>${escHtml(order.contact_phone)}</b>`,
   `\n🎮 Konsol: <b>${escHtml(d.model)}</b>${d.model!=='PS3'?' #'+d.kit:''} · 20 soat · 4 geympad`,
   `💰 Narxi: <b>${money(order.total)}</b>`,
   d.extras?.length?`➕ Qo‘shimcha o‘yinlar: ${d.extras.map(g=>escHtml(gameLabel(g))).join(', ')}`:'',
   d.request?`📝 So‘rov: ${escHtml(d.request)}`:'',
   `📅 Sana: <b>${escHtml(order.requested)}</b>`,
   `📍 Manzil: <b>${escHtml(order.address)}</b>${mapLink}`,
   order.note?`💬 Izoh: ${escHtml(order.note)}`:''
  ].filter(Boolean).join('\n');
  const reply_markup={
   inline_keyboard:[
    [{text:'✅ Tasdiqlash',callback_data:`adm:${order.id}:confirmed`},{text:'🚗 Yo‘lda',callback_data:`adm:${order.id}:delivering`}],
    [{text:'🏁 Yakunlash',callback_data:`adm:${order.id}:done`},{text:'❌ Bekor qilish',callback_data:`adm:${order.id}:cancelled`}]
   ]
  };
  for(const adminId of targets){
   try{
    await safeSend(adminId,adminText,{reply_markup});
    if(Number.isFinite(order.lat)&&Number.isFinite(order.lon)){
     await callApi('sendLocation',{chat_id:adminId,latitude:order.lat,longitude:order.lon}).catch(()=>{});
    }
   }catch{}
  }
 }

 async function finalizeOrder(chatId,user){
  if(!user.cart)return sendConsolesMenu(chatId);
  const d=user.draft||{};
  const cart=user.cart;
  const requested=d.requestedDate||tzDate();
  const total=quote(cart,requested);
  const address=clean(d.address||'',250);
  const workingPhone=phoneNumber(d.workingPhone||user.contact_phone||user.phone);
  if(!address||!workingPhone)return askWorkingPhone(chatId,user,address||'Manzil');
  const customerName=[user.first_name,user.last_name].filter(Boolean).join(' ')||'Mijoz';
  const note=clean(d.note||'',500);
  const now=Date.now();
  const res=await run(
   'INSERT INTO tg_orders(tg_id,customer_name,username,phone,contact_phone,details,total,requested,address,lat,lon,note,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
   user.tg_id,customerName,user.username||'',user.phone||'',workingPhone,JSON.stringify(cart),total,requested,address,
   Number.isFinite(d.lat)?d.lat:null,Number.isFinite(d.lon)?d.lon:null,note,'new',now
  );
  const orderId=Number(res.lastInsertRowid);
  user=await saveUserState(user,{
   step:'idle',
   cart:null,
   draft:{},
   contact_phone:workingPhone
  });
  const receipt=[
   '🎉 <b>Buyurtmangiz qabul qilindi!</b>',
   `🆔 <b>Buyurtma raqami: #${orderId}</b>\n`,
   formatUserCard(user),
   `📞 Bog‘lanish raqami: <b>${escHtml(workingPhone)}</b>`,
   `📅 Sana: <b>${escHtml(requested)}</b>`,
   `📍 Manzil: <b>${escHtml(address)}</b>`,
   note?`📝 Izoh: ${escHtml(note)}`:'',
   '\n'+formatBundleCard(cart,requested),
   `\n📞 Tezkor bog‘lanish: <b>${escHtml(supportPhone)}</b>`,
   `💬 Yordam kerak bo‘lsa qo‘llab-quvvatlashga yozing.`
  ].filter(Boolean).join('\n');
  await safeSend(chatId,receipt,{
   reply_markup:{
    inline_keyboard:[
     [{text:'💬 Qo‘llab-quvvatlashga yozish',url:supportUrl}],
     [{text:'📦 Buyurtmalarim',callback_data:'menu:orders'},{text:'🎮 Yangi buyurtma',callback_data:'menu:consoles'}]
    ]
   }
  });
  await safeSend(chatId,'🏠 Asosiy menyudan foydalanishingiz mumkin:',{reply_markup:mainMenuKeyboard(user)});
  await notifyAdmins({
   id:orderId,tg_id:user.tg_id,customer_name:customerName,username:user.username||'',
   phone:user.phone||'',contact_phone:workingPhone,details:cart,total,requested,address,
   lat:Number.isFinite(d.lat)?d.lat:null,lon:Number.isFinite(d.lon)?d.lon:null,note
  });
  return {orderId,user};
 }

 async function resolveStartPayload(param){
  if(!param)return null;
  if(param.startsWith('d_')){
   const row=await get('SELECT payload FROM tg_drafts WHERE id=?',param.slice(2));
   if(row){
    const parsed=validateCart(safeParse(row.payload));
    if(parsed)return parsed;
   }
  }
  if(param.startsWith('p_'))return decodeCartParam(param);
  return null;
 }

 async function handleStart(chatId,user,param){
  const siteCart=await resolveStartPayload(param);
  if(siteCart){
   user=await saveUserState(user,{cart:siteCart,draft:{}});
   if(!user.phone)return askPhone(chatId,user,true);
   const greeting=`👋 Assalomu alaykum! <b>PlayStation Prokat</b> botiga xush kelibsiz.\n\n${formatUserCard(user)}\n\n🎮 Saytda tanlangan to‘plamingiz yuklandi.`;
   return sendBundlePrompt(chatId,user,greeting);
  }
  if(!user.phone)return askPhone(chatId,user,false);
  const text=`👋 Assalomu alaykum! <b>PlayStation Prokat</b> botiga xush kelibsiz.\n\n${formatUserCard(user)}\n\nKerakli bo‘limni tanlang:`;
  await safeSend(chatId,text,{reply_markup:mainMenuKeyboard(user)});
  return sendConsolesMenu(chatId);
 }

 async function handlePhoneInput(chatId,user,rawPhone){
  const normalized=phoneNumber(rawPhone);
  if(!normalized){
   await safeSend(chatId,'⚠️ Telefon raqam formati noto‘g‘ri. Masalan: <code>+998 90 123 45 67</code> ko‘rinishida yuboring.',{
    reply_markup:user.step==='await_working_phone'?workingPhoneKeyboard(user.phone):phoneKeyboard(!user.cart)
   });
   return user;
  }
  const wasAdmin=Boolean(user.is_admin);
  const autoAdmin=phoneNumber(supportPhone)===normalized?1:user.is_admin;
  if(user.step==='await_working_phone'){
   user=await saveUserState(user,{
    contact_phone:normalized,
    is_admin:autoAdmin,
    draft:{...user.draft,workingPhone:normalized}
   });
   return askFinalConfirm(chatId,user);
  }
  user=await saveUserState(user,{phone:normalized,contact_phone:user.contact_phone||normalized,is_admin:autoAdmin,step:'idle'});
  if(autoAdmin&&!wasAdmin){
   await safeSend(chatId,'🔑 Operator raqami tasdiqlandi! Yangi buyurtmalar shu chatga ham yuboriladi.');
  }
  if(user.cart){
   return sendBundlePrompt(chatId,user,`✅ Raqamingiz saqlandi: <b>${escHtml(normalized)}</b>\n\n${formatUserCard(user)}`);
  }
  await safeSend(chatId,`✅ Raqamingiz saqlandi: <b>${escHtml(normalized)}</b>\n\nKerakli bo‘limni tanlang:`,{reply_markup:mainMenuKeyboard(user)});
  return sendConsolesMenu(chatId);
 }

 async function handleMessage(msg){
  if(!msg||!msg.from||msg.chat?.type!=='private')return null;
  const chatId=msg.chat.id;
  let user=await upsertUser(msg.from);
  const text=clean(msg.text||'',500);

  if(text.startsWith('/start')){
   const param=text.slice(6).trim();
   return handleStart(chatId,user,param);
  }
  if(text==='/menu'){
   user=await saveUserState(user,{step:'idle'});
   return safeSend(chatId,'📋 Asosiy menyu:',{reply_markup:mainMenuKeyboard(user)});
  }
  if(text==='/support'){
   return sendSupport(chatId);
  }
  if(text==='/orders'){
   return sendOrdersList(chatId,user);
  }
  if(text.startsWith('/admin')){
   const code=text.slice(6).trim();
   const canClaim=(adminCode&&code===adminCode)||phoneNumber(user.phone)===phoneNumber(supportPhone)||staticAdmins().has(user.tg_id);
   if(!canClaim)return safeSend(chatId,'⛔ Admin ruxsati yo‘q. Operator raqamini (+998 99 890 73 03) ulashing yoki to‘g‘ri kod kiriting.');
   user=await saveUserState(user,{is_admin:1});
   return safeSend(chatId,'✅ Admin bildirishnomalari yoqildi! Barcha yangi buyurtmalar shu yerga keladi.');
  }

  if(msg.contact){
   return handlePhoneInput(chatId,user,msg.contact.phone_number);
  }

  if(msg.location){
   const {latitude:lat,longitude:lon}=msg.location;
   const detected=await reverseGeocode(lat,lon);
   const coords=`${lat.toFixed(6)}, ${lon.toFixed(6)}`;
   const address=detected||`GPS lokatsiya (${coords})`;
   user=await saveUserState(user,{draft:{...user.draft,lat,lon,address}});
   if(user.cart)return askWorkingPhone(chatId,user,address);
   await safeSend(chatId,`📍 Lokatsiya saqlandi: <b>${escHtml(address)}</b>\nEndi konsol va to‘plamni tanlang:`,{reply_markup:mainMenuKeyboard(user)});
   return sendConsolesMenu(chatId);
  }

  if(!text)return null;

  // Global bottom menu shortcuts
  if(text==='📋 Asosiy menyu'||text==='🏠 Asosiy menyu'){
   user=await saveUserState(user,{step:'idle'});
   return safeSend(chatId,'📋 Asosiy menyu:',{reply_markup:mainMenuKeyboard(user)});
  }
  if(text==='🎮 Konsollar va To‘plamlar'){
   user=await saveUserState(user,{step:'idle'});
   return sendConsolesMenu(chatId);
  }
  if(text==='🕹 O‘yinlar katalogi'){
   user=await saveUserState(user,{step:'idle'});
   return sendCatalogPage(chatId,'all',0,user);
  }
  if(text==='🛒 Savatim'||text==='🛒 Savatim (1)'){
   user=await saveUserState(user,{step:'idle'});
   return sendCartView(chatId,user);
  }
  if(text==='📦 Buyurtmalarim'){
   return sendOrdersList(chatId,user);
  }
  if(text==='ℹ️ Shartlar va Tartib'){
   return sendTermsInfo(chatId);
  }
  if(text==='💬 Qo‘llab-quvvatlash'){
   return sendSupport(chatId);
  }
  if(text==='👤 Profilim'){
   const cnt=(await get('SELECT COUNT(*) AS c FROM tg_orders WHERE tg_id=?',user.tg_id))?.c||0;
   const pText=`${formatUserCard(user)}\n• Sevimli o‘yinlar: <b>${user.favorites.length}</b>\n• Buyurtmalar soni: <b>${cnt}</b>`;
   return safeSend(chatId,pText,{reply_markup:{inline_keyboard:[[{text:'📱 Telefon raqamini yangilash',callback_data:'user:phone'}],...supportButtons(user.cart)]}});
  }
  if(text==='🌐 Saytni ochish'){
   const url=buildSiteUrl(getPublicUrl(),user.cart,user.cart?'cart':'');
   if(isPublicSiteUrl(url)){
    return safeSend(chatId,'🌐 PlayStation Prokat rasmiy saytini ochish:',{reply_markup:{inline_keyboard:[[{text:'🌐 Saytga o‘tish',url}]]}});
   }
   return safeSend(chatId,`🌐 Sayt manzili: ${escHtml(url)}`);
  }
  if(text==='🔄 To‘plamni o‘zgartirish'){
   user=await saveUserState(user,{step:'idle'});
   return sendConsolesMenu(chatId);
  }
  if(text==='📍 Lokatsiyani qayta yuborish'){
   return askLocation(chatId,user);
  }
  if(text.startsWith('📞 Shu raqam ishlaydi:')){
   const num=text.replace('📞 Shu raqam ishlaydi:','').trim();
   return handlePhoneInput(chatId,user,num||user.phone);
  }

  // Step-specific text handlers
  if(user.step==='await_phone'||user.step==='await_working_phone'){
   return handlePhoneInput(chatId,user,text);
  }
  if(user.step==='await_location'){
   if(text.length<4)return safeSend(chatId,'📍 Manzil juda qisqa. Iltimos «📍 Joylashuvni avtomatik aniqlash» tugmasini bosing yoki to‘liq manzil yozing.',{reply_markup:locationKeyboard()});
   user=await saveUserState(user,{draft:{...user.draft,lat:null,lon:null,address:clean(text,250)}});
   return askWorkingPhone(chatId,user,text);
  }
  if(user.step==='await_note'){
   user=await saveUserState(user,{draft:{...user.draft,note:clean(text,500)}});
   return askFinalConfirm(chatId,user);
  }
  if(user.step==='await_custom_game'){
   if(!user.cart)return sendConsolesMenu(chatId);
   const cart={...user.cart,request:clean(text,250)};
   user=await saveUserState(user,{cart,step:'idle'});
   return sendCartView(chatId,user);
  }
  if(models.includes(text.toUpperCase())&&user.step==='idle'){
   return sendModelKits(chatId,text.toUpperCase(),1);
  }
  if(user.step==='await_search'||text.length>=2){
   const norm=normalizeSearch(text);
   if(norm){
    const matches=GAME_NAMES.filter(n=>normalizeSearch(n).includes(norm));
    if(matches.length){
     user=await saveUserState(user,{step:'idle'});
     const rows=matches.slice(0,8).map(g=>[{text:'🕹 '+gameLabel(g),callback_data:`g:${covers.get(g)}:all:0`}]);
     rows.push([{text:'🕹 Barcha o‘yinlar',callback_data:'cat:all:0'}]);
     return safeSend(chatId,`🔎 <b>«${escHtml(text)}»</b> bo‘yicha topilgan o‘yinlar (${matches.length} ta):`,{reply_markup:{inline_keyboard:rows}});
    }
    if(user.step==='await_search'){
     user=await saveUserState(user,{step:'idle'});
     return safeSend(chatId,`😕 <b>«${escHtml(text)}»</b> katalogdan topilmadi. Agar xohlasangiz buyurtmada so‘rov sifatida yozib qoldirishingiz mumkin.`,{
      reply_markup:{inline_keyboard:[[{text:'📝 So‘rov sifatida saqlash',callback_data:'cart:req'}],[{text:'🕹 Katalogga qaytish',callback_data:'cat:all:0'}]]}
     });
    }
   }
  }

  return safeSend(chatId,'📋 Quyidagi tugmalardan foydalaning:',{reply_markup:mainMenuKeyboard(user)});
 }

 async function handleCallback(cq){
  if(!cq||!cq.from)return null;
  const chatId=cq.message?.chat?.id||cq.from.id;
  const messageId=cq.message?.message_id;
  const data=cq.data||'';
  if(callApi)await callApi('answerCallbackQuery',{callback_query_id:cq.id}).catch(()=>{});
  if(data==='noop')return null;

  let user=await upsertUser(cq.from);
  const parts=data.split(':');
  const head=parts[0];

  if(head==='menu'){
   if(parts[1]==='consoles')return sendConsolesMenu(chatId,messageId);
   if(parts[1]==='cart')return sendCartView(chatId,user,messageId);
   if(parts[1]==='orders')return sendOrdersList(chatId,user);
  }
  if(head==='user'&&parts[1]==='phone')return askPhone(chatId,user,false);
  if(head==='m')return sendModelKits(chatId,parts[1],1,messageId);
  if(head==='k')return sendModelKits(chatId,parts[1],Number(parts[2]),messageId);
  if(head==='pick'){
   const model=parts[1],kit=Number(parts[2]||1);
   const prevExtras=(user.cart?.extras||[]).filter(g=>library.get(g)?.includes(model)&&!offers[model].kits[kit-1].games.includes(g));
   const nextCart=validateCart({model,kit,extras:prevExtras,request:user.cart?.request||''});
   if(!nextCart)return sendConsolesMenu(chatId,messageId);
   user=await saveUserState(user,{cart:nextCart});
   return sendBundlePrompt(chatId,user,'✅ To‘plam tanlandi!');
  }
  if(head==='pickg'){
   const model=parts[1],gameId=Number(parts[2]);
   const name=GAME_NAMES.find(n=>covers.get(n)===gameId);
   const kit=1;
   const packGames=offers[model].kits[0].games;
   const extras=name&&library.get(name)?.includes(model)&&!packGames.includes(name)?[name]:[];
   user=await saveUserState(user,{cart:{model,hours:20,kit,pads:4,extras,request:''}});
   return sendBundlePrompt(chatId,user,`✅ <b>${escHtml(gameLabel(name))}</b> uchun <b>${model}</b> tanlandi!`);
  }
  if(head==='bundle'){
   if(parts[1]==='yes'){
    if(!user.cart)return sendConsolesMenu(chatId,messageId);
    if(!user.phone)return askPhone(chatId,user,true);
    return askLocation(chatId,user);
   }
   if(parts[1]==='no'||parts[1]==='other'){
    user=await saveUserState(user,{step:'idle'});
    return sendConsolesMenu(chatId,messageId);
   }
  }
  if(head==='cat'){
   if(parts[1]==='search'){
    user=await saveUserState(user,{step:'await_search'});
    return safeSend(chatId,'🔎 Qidirmoqchi bo‘lgan o‘yin nomini yozing (masalan: <code>FIFA 26</code> yoki <code>GTA</code>):');
   }
   return sendCatalogPage(chatId,parts[1],Number(parts[2]||0),user,messageId);
  }
  if(head==='g')return sendGameDetail(chatId,Number(parts[1]),parts[2],Number(parts[3]||0),user,messageId);
  if(head==='tog'){
   const gameId=Number(parts[1]);
   const name=GAME_NAMES.find(n=>covers.get(n)===gameId);
   if(name&&user.cart&&library.get(name)?.includes(user.cart.model)&&!offers[user.cart.model].kits[user.cart.kit-1].games.includes(name)){
    const has=user.cart.extras.includes(name);
    const extras=has?user.cart.extras.filter(g=>g!==name):[...user.cart.extras,name];
    user=await saveUserState(user,{cart:{...user.cart,extras}});
   }
   return sendGameDetail(chatId,gameId,parts[2],Number(parts[3]||0),user,messageId);
  }
  if(head==='cart'){
   if(parts[1]==='clear'){
    user=await saveUserState(user,{cart:null,draft:{},step:'idle'});
    return sendCartView(chatId,user,messageId);
   }
   if(parts[1]==='req'){
    if(!user.cart)return sendConsolesMenu(chatId,messageId);
    user=await saveUserState(user,{step:'await_custom_game'});
    return safeSend(chatId,'📝 Qaysi qo‘shimcha o‘yinlarni yozib berishimizni xohlaysiz? O‘yin nomini yozing (yoki bekor qilish uchun «🏠 Asosiy menyu» ni bosing):');
   }
  }
  if(head==='order'){
   if(parts[1]==='submit')return finalizeOrder(chatId,user);
   if(parts[1]==='cancel'){
    user=await saveUserState(user,{step:'idle',draft:{}});
    return safeSend(chatId,'❌ Buyurtma rasmiylashtirish bekor qilindi. Savatingiz saqlanib qoldi.',{reply_markup:mainMenuKeyboard(user)});
   }
   if(parts[1]==='date'){
    user=await saveUserState(user,{draft:{...user.draft,requestedDate:parts[2]}});
    return askFinalConfirm(chatId,user);
   }
   if(parts[1]==='note'){
    user=await saveUserState(user,{step:'await_note'});
    return safeSend(chatId,'📝 Kuryer yoki operator uchun izoh yozing (masalan: «Soat 19:00 da yetkazing»):');
   }
  }
  if(head==='adm'){
   const isAdm=staticAdmins().has(user.tg_id)||user.is_admin;
   if(!isAdm)return safeSend(chatId,'⛔ Faqat admin uchun.');
   const orderId=Number(parts[1]),nextStatus=parts[2];
   const ord=await get('SELECT id,tg_id,status FROM tg_orders WHERE id=?',orderId);
   if(ord&&STATUS_LABELS[nextStatus]){
    await run('UPDATE tg_orders SET status=? WHERE id=?',nextStatus,orderId);
    await safeSend(chatId,`Buyurtma #${orderId} holati: <b>${STATUS_LABELS[nextStatus]}</b>`);
    await safeSend(ord.tg_id,`📢 <b>Buyurtma #${orderId}</b> holati yangilandi:\n<b>${STATUS_LABELS[nextStatus]}</b>`).catch(()=>{});
   }
  }
  return null;
 }

 async function handleUpdate(update){
  if(!update)return null;
  if(update.message)return handleMessage(update.message);
  if(update.callback_query)return handleCallback(update.callback_query);
  return null;
 }

 async function setupCommands(){
  if(!callApi)return;
  await callApi('setMyCommands',{
   commands:[
    {command:'start',description:'Botni ishga tushirish / Buyurtma'},
    {command:'menu',description:'Asosiy menyu'},
    {command:'orders',description:'Buyurtmalarim va raqamlari'},
    {command:'support',description:'Qo‘llab-quvvatlash (+998998907303)'}
   ]
  }).catch(()=>{});
 }

 return {
  botUsername,
  supportUrl,
  supportPhone,
  handleUpdate,
  setupCommands,
  callApi
 };
}
