import {rentalPrice,rentalToday,tariffNote,onRequest, models, offers, library, money, quote, mismatch, delivery} from './catalog.js';

import {covers, coverSrc, gameLabel} from './covers.js';
import {encodeCartParam, parseSiteParams} from './deeplink.js';
const botUser='playstationorder_bot', supportTg='https://t.me/+998998907303';
const $=q=>document.querySelector(q);
const icon=name=>`<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const btn=(act,title,cls='pill black',data='')=>`<button type="button" class="${cls}" data-act="${act}" ${data}>${title}</button>`;
const row=(a,b)=>`<div class="row"><span>${a}</span>${b}</div>`;
const priceNotice=model=>'<p class="warn">'+tariffNote(model)+'</p>';
for(const model of models){
 const card=$('.console[data-model="'+model+'"]');
 const price=rentalPrice(model),weekday=offers[model].kits[0].price;
 if(price!==weekday){
  card.querySelector('.price').firstChild.textContent=money(price).split(' so')[0]+' ';
  card.querySelector('.price span').textContent='so‘m · Sha–Yak';
  card.querySelector('[data-period]').textContent='Dushanba–juma';
  card.querySelector('[data-other-rate]').textContent=money(weekday);
 }
}
const moneyRow=(name,n)=>row(name,`<strong>${money(n)}</strong>`);
const panel=$('#panel'), inner=$('#inner'), toast=$('#toast');
const header=$('#header');
const featured=['GTA 6','EA Sports FC 26','Mortal Kombat 1','Forza Horizon 5','Red Dead Redemption 2','Spider-Man 2','It Takes Two','UFC 5'];
const names=[...featured,...[...library.keys()].filter(n=>!featured.includes(n))];
const kitOf=c=>offers[c.model].kits[c.kit-1];
const emptyCart=model=>({model,hours:20,kit:1,pads:4,extras:[],request:cart?.request||''});
const when=s=>s.split('-').reverse().join('.');
const guestKey='prokat.guest.v1';
let cart=null,user=null,orders=[],favorites=[],draft,view='',busy=false,afterLogin=false;
let query='',filter='',limit=8,timer,pending=Promise.resolve();

function tell(message) {
 clearTimeout(timer);
 (panel.open?panel:document.body).append(toast);
 toast.textContent=message;
 toast.classList.add('show');
 timer=setTimeout(()=>toast.classList.remove('show'),3800);
}
function show(page,title,html) {
 const keep=panel.open&&page===view;
 const top=keep?panel.scrollTop:0;
 const last=keep&&document.activeElement?.dataset;
 view=page;
 toast.classList.remove('show');
 inner.innerHTML=`<div class="panelhead"><h2 id="panelTitle">${title}</h2>${btn('close',icon('close'),'round','aria-label="Yopish"')}</div><div class="content">${html}</div>`;
 if(!panel.open)panel.showModal();
 if(last?.act){
   const active=[...inner.querySelectorAll('[data-act]')].find(n=>n.dataset.act===last.act&&n.dataset.id===last.id);
   active?.focus({preventScroll:true});
 }else inner.querySelector('button').focus({preventScroll:true});
 panel.scrollTop=top;
}
function close(){
 panel.close();
 view='';
}
panel.addEventListener('cancel',e=>{if(busy)e.preventDefault();else view=''});
panel.addEventListener('click',e=>{if(e.target===panel&&!busy)close()});
async function api(path,data){
 let res,body;
 try{
   res=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});
   body=await res.json();
 }catch{throw Error('Server bilan aloqa uzildi. Qayta urinib ko‘ring.')}
 if(!res.ok)throw Object.assign(Error(body.error||'So‘rov bajarilmadi.'),{status:res.status});
 return body;
}
function guest(){
 let previous;
 try{previous=JSON.parse(localStorage.getItem(guestKey))}catch{}
 favorites=Array.isArray(previous?.favorites)?previous.favorites.filter(g=>library.has(g)):[];
 try{quote(previous.cart);cart=previous.cart}catch{cart=null}
}
function accountState(s){
 user=s.user;cart=s.cart||null;orders=s.orders||[];favorites=s.favorites||[];
}
function save(){
 paint();
 if(!user){
  try{localStorage.setItem(guestKey,JSON.stringify({cart,favorites}))}catch{tell('Tanlov brauzerda saqlanmadi.')}
  return;
 }
 const state=structuredClone({uid:user.id,cart,favorites});
 pending=pending.then(()=>api('state',state)).catch(e=>{
  if(e.status===401&&state.uid===user?.id){accountState({user:null});guest();paint()}
  tell(e.message);
 });
}
guest();
const siteInit=parseSiteParams(location.search);
if(siteInit){
 cart=siteInit.cart;
 try{localStorage.setItem(guestKey,JSON.stringify({cart,favorites}))}catch{}
 if(history.replaceState)history.replaceState(null,'',location.pathname+location.hash);
}
let phoneOnly=false;
const start=api('me').then(s=>{
 phoneOnly=!!s.phoneOnly;
 if(s.user){
  accountState(s);
  if(siteInit){cart=siteInit.cart;save()}
 }
}).catch(()=>{phoneOnly=true}).finally(()=>{
 paint();
 if(siteInit){
  if(siteInit.open==='cart')cartWindow();
  else{draft=structuredClone(cart);configure()}
 }
});
function badge(id,n){$(id).textContent=n;$(id).hidden=!n}
function paint(){
 $('#username').textContent=user?user.name:phoneOnly?'Bog‘lanish':'Kirish';
 $('[data-act=account]').setAttribute('aria-label',user?'Profil':phoneOnly?'Bog‘lanish':'Kirish');
 if(phoneOnly)$('[data-act=account] svg').outerHTML=icon('phone');
 badge('#cartCount',cart?1:0);
 badge('#favCount',favorites.length);
 $('#selection').hidden=!cart;
 $('#selection').innerHTML=cart?`<span>${cart.model} · 20 soat${cart.model!=="PS3"?" · #"+cart.kit:""} · ${money(quote(cart))}</span><div>${btn('edit','O‘zgartirish','mini')}${btn('cart',icon('bag')+' Savat')}</div>`:'';
 renderGames();
}
function normalize(str){
 return str.toLowerCase().replace(/[^a-z0-9]/g,'').replace('grandtheftauto','gta').replace('needforspeed','nfs').replace('mortalkombat','mk').replace('reddeadredemption','rdr').replace('callofduty','cod').replace('vedmak','witcher').replace('orgimchakodam','spiderman').replace(/^easportsfc|^eafc|^fc/,'fifa').replace('forza5','forzahorizon5').replace(/^pes21$/, 'pes2021').replace(/^efootball(?:20)?27$/, 'pes27');
}
function gameButtons(g,id){
 const inKit=cart&&kitOf(cart).games.includes(g);
 const added=cart?.extras.includes(g);
 const label=inKit?'To‘plamda bor':added?'Savatdan olish':'O‘yinni so‘rash';
 const attrs=`data-id="${id}"`;
 return btn('like',icon('heart'),'round like',`${attrs} aria-pressed="${favorites.includes(g)}" aria-label="${esc(gameLabel(g))} sevimlilarda"`)+
 btn('add',icon(inKit||added?'check':'plus'),'round add'+(inKit?' included':added?' chosen':''),`${attrs} aria-label="${esc(gameLabel(g))}. ${label}" title="${label}" ${inKit?'disabled':''}`);
}
function renderGames(){
 $('#filters').innerHTML=['',...models].map(m=>btn('filter',m||'Barchasi','',`data-id="${m}" aria-pressed="${m===filter}"`)).join('');
 const result=names.filter(n=>(!filter||library.get(n).includes(filter))&&normalize(n).includes(normalize(query)));
 $('#catalogNote').hidden=filter!=='PS3';
 $('.more').hidden=result.length<=limit;
 $('#games').innerHTML=result.slice(0,limit).map(g=>{
  const i=names.indexOf(g);
  const platform=filter||cart?.model;
  const onlyRequest=platform?onRequest(platform,g):library.get(g).every(m=>onRequest(m,g));
  const status=cart&&kitOf(cart).games.includes(g)?'To‘plamda':cart?.extras.includes(g)?'Savatda':onlyRequest?'So‘rov asosida':'';
  return `<article class="game"><div class="game-art" style="--art:${['#076bb9','#973020','#23746e','#864abc','#ba5c0b'][i%5]}"><b>${esc(gameLabel(g))}</b><img loading="lazy" alt="" src="${coverSrc(g)}"></div>
  <div class="row"><div><h3>${esc(gameLabel(g))}</h3><p>${library.get(g).map(m=>m==='PS3'?'PS3*':m).join(' · ')} ${status?' <em>'+status+'</em>':''}</p></div>${gameButtons(g,i)}</div></article>`;
 }).join('')||'<p class="noresult">O‘yin topilmadi. Nomini yoki konsol filtrini o‘zgartiring.</p>';
}
$('#games').addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true},true);
$('#searchGames').oninput=e=>{query=e.target.value;limit=8;renderGames()};
function browse(){
 close();
 filter=cart?.model||'';query='';limit=8;$('#searchGames').value='';renderGames();
 $('#oyinlar').scrollIntoView();
}
function favoriteWindow(){
 show('favorites','Sevimlilar',(favorites.length?favorites.map(g=>`<div class="savedgame row"><img alt="" src="${coverSrc(g)}"><div>${esc(gameLabel(g))}<small>${library.get(g).map(m=>m==='PS3'?'PS3*':m).join(' · ')}</small></div>${gameButtons(g,names.indexOf(g))}</div>`).join(''):'<p>Yoqtirgan o‘yinlaringizni yurak tugmasi bilan saqlang.</p>')+
 `<div class="buttons">${btn('browse','O‘yinlarni ko‘rish')}${cart?btn('cart','Savat','pill red'):''}</div>`);
}
function addGame(g){
 if(!cart){
  show('choose','Konsolni tanlang',`<p>O‘yin qo‘shishdan oldin PS3, PS4 yoki PS5 tanlang.</p><div class="choose">${models.map(m=>btn('select-for',`<img src="assets/${m.toLowerCase()}.svg" alt="">${m}`,'mini',`data-model="${m}" data-id="${names.indexOf(g)}" ${library.get(g).includes(m)?'':'disabled'}`)).join('')}</div>`);
  return;
 }
 if(!library.get(g).includes(cart.model))return tell(mismatch);
 if(kitOf(cart).games.includes(g))return tell('Bu o‘yin to‘plamda bor.');
 const added=cart.extras.includes(g);
 cart.extras=added?cart.extras.filter(n=>n!==g):[...cart.extras,g];
 save();
 if(view==='cart')cartWindow();
 else if(view==='favorites')favoriteWindow();
 tell(gameLabel(g)+(added?' savatdan olindi.':' savatga qo‘shildi.'));
}
function segments(act,values,value,label=String){
 return `<div class="seg ${act}">${values.map(n=>btn(act,label(n),'',`data-id="${n}" aria-pressed="${value===n}"`)).join('')}</div>`;
}
function gameList(kit){
 if(!kit.games.length)return '<p class="sub">PS3 uchun asosiy mashhur o‘yinlar bor. Kerakli o‘yin nomini savatda yozib, mavjudligini aniqlashtiring.</p>';
 const note=kit.games.includes('GTA 6')?'Har bir PS5 da GTA 6 bor. Qolgan o‘yinlar ro‘yxatini buyurtma vaqtida aniqlashtiring.':'Ro‘yxat taxminiy. Kerakli o‘yin borligini buyurtma vaqtida aniqlashtiring.';
 return `<div class="chips">${kit.games.map(g=>`<span>${esc(gameLabel(g))}</span>`).join('')}</div><p class="sub">${note}</p>`;
}
let requestedGame;
function configure(){
 const {model,kit}=draft;
 const o=offers[model],chosen=kitOf(draft);
 const requests=new Set(cart?.extras);
 if(requestedGame)requests.add(requestedGame);
 draft.extras=[...requests].filter(g=>library.get(g).includes(model)&&!chosen.games.includes(g));
 const dropped=(cart?.extras||[]).filter(g=>!library.get(g).includes(model));
 show('config','Konsol tanlash',`
 ${segments('model',models,model)}
 <div class="packline"><img src="assets/${model.toLowerCase()}.svg" alt=""><div><b>PlayStation ${model[2]}</b><small>20 soat · 4 ta ${model==='PS4'?'original ':''}geympad</small></div></div>
 ${o.kits.length>1?`<h3>To‘plamni tanlang</h3>
 ${segments('kit',o.kits.map((k,i)=>i+1),kit,n=>'#'+n+(model==='PS4'?'<small>'+money(rentalPrice(model))+'</small>':''))}
 <h3>To‘plamdagi o‘yinlardan</h3>`:'<h3>Asosiy o‘yinlar</h3>'}
 ${gameList(chosen)}
 ${requestedGame?`<p class="sub">${esc(gameLabel(requestedGame))} — ${chosen.games.includes(requestedGame)?'to‘plamda bor':'so‘rov asosida. Mavjudligini telefon orqali tasdiqlaymiz.'}</p>`:''}
 ${priceNotice(model)}
 <p class="delivery">${icon('check')} Yetkazish · ${delivery(model)}</p>
 <p class="sub">Garovga pasport yoki haydovchilik guvohnomasining asli olinadi.</p>
 ${dropped.length?`<p class="warn">Bu modelga mos kelmagani uchun savatdan olinadi — ${esc(dropped.join(', '))}.</p>`:''}
 <div class="total"><div aria-live="polite">${moneyRow('20 soatga ijara',quote(draft))}</div>
 <div class="buttons">${btn('save-browse','O‘yin qo‘shish','pill outline')}${btn('save-cart','Savatga '+icon('arrow'),'pill red')}</div></div>`);
}
function cartSummary(c,editable=false){
 const {model,kit,extras}=c,chosen=kitOf(c);
 return `<div class="summary row"><img alt="" src="assets/${model.toLowerCase()}.svg"><div><strong>PlayStation ${model[2]}</strong><small>20 soat · 4 ta geympad${model!=='PS3'?' · #'+kit:''}</small></div>${editable?btn('edit','Tahrirlash','text'):''}</div>
 ${model!=='PS3'?`<details><summary>To‘plamdagi o‘yinlardan</summary>${gameList(chosen)}</details>`:''}
 ${extras.length?`<h3>So‘ralgan o‘yinlar</h3>${extras.map(g=>row(esc(gameLabel(g)),editable?btn('add',icon('close'),'remove',`data-id="${names.indexOf(g)}" aria-label="${esc(gameLabel(g))}ni olib tashlash"`):'')).join('')}`:''}
 ${editable?btn('browse',icon('plus')+' Katalogdan qo‘shish','text addmore')+`<label class="request">Yana qanday o‘yin kerak?<textarea id="gameRequest" rows="2" maxlength="250" placeholder="O‘yin nomini yozing (ixtiyoriy)">${esc(c.request)}</textarea></label>`:c.request?`<p class="requested">${esc(c.request)}</p>`:''}
 <div class="bill">${priceNotice(model)}${row('Yetkazish','<b>'+delivery(model)+'</b>')}
 <p class="sub">Garovga pasport yoki haydovchilik guvohnomasining asli olinadi. Qo‘shimcha o‘yinlarni yozish shartlarini telefon orqali kelishamiz.</p></div>`;
}
let inputSave;
panel.addEventListener('input',e=>{
 if(e.target.id!=='gameRequest'||!cart)return;
 cart.request=e.target.value;
 clearTimeout(inputSave);
 inputSave=setTimeout(save,350);
});
panel.addEventListener('change',e=>{
 if(e.target.id==='gameRequest'&&cart){clearTimeout(inputSave);save()}
});
function callButton(){
 return '<a class="pill hotline" href="tel:+998998907303">'+icon('phone')+' +998 99 890 73 03</a>';
}
async function openTelegramOrder(targetCart=cart){
 let param=targetCart?encodeCartParam(targetCart):'';
 if(targetCart&&!phoneOnly){
  try{
   const res=await api('tg-draft',{cart:targetCart});
   if(res?.param)param=res.param;
  }catch{}
 }
 const tgUrl=`https://t.me/${botUser}`+(param?'?start='+encodeURIComponent(param):'');
 window.open(tgUrl,'_blank','noopener');
 const summary=targetCart?cartSummary(targetCart)+moneyRow('Ijara narxi',quote(targetCart)):'<p class="sub">Telegram botda konsol va to‘plamni tanlab, buyurtma raqamini olishingiz mumkin.</p>';
 show('telegram','Telegram botda buyurtma',`${summary}
 <div class="tg-box">
  <a class="pill red" href="${tgUrl}" target="_blank" rel="noopener">${icon('send')} @${botUser} ga o‘tish</a>
  <a class="pill outline" href="${supportTg}" target="_blank" rel="noopener">${icon('phone')} Qo‘llab-quvvatlash (Telegram lichka)</a>
 </div>
 <p class="sub">Botga o‘tganingizda ma’lumotingiz va tanlangan to‘plamingiz chiqadi, telefon raqam va lokatsiyani bitta bosishda yuborib buyurtma raqami olasiz.</p>
 ${btn('cart','Savatga qaytish','text switch')}`);
}
function cartWindow(){
 show('cart','Savat',cart?`${cartSummary(cart,true)}<div class="total">${moneyRow('Ijara narxi',quote(cart))}<div class="buttons">${btn('clear','Olib tashlash','text')}${btn('tg-order',icon('send')+' Telegramda','pill black')}${btn('checkout',phoneOnly?'Buyurtma berish':'Davom etish '+icon('arrow'),'pill red')}</div>${phoneOnly?'':callButton()}</div>`:
 '<p>Savat hozircha bo‘sh. Avval konsolni tanlang.</p><div class="buttons">'+btn('consoles','Konsol tanlash '+icon('arrow'))+btn('tg-order',icon('send')+' Telegram bot','pill black')+'</div>');
}
function phoneOrder(){
 const summary=cart?cartSummary(cart)+moneyRow('Ijara narxi',quote(cart)):'';
 show('phone','Buyurtma va aloqa',summary+'<p class="sub">Telegram bot orqali to‘plamni tasdiqlab buyurtma raqamini oling yoki qo‘ng‘iroq qiling.</p><div class="tg-box">'+btn('tg-order',icon('send')+' Telegram botda buyurtma','pill red')+'<a class="pill outline" href="'+supportTg+'" target="_blank" rel="noopener">💬 Telegram qo‘llab-quvvatlash</a></div>'+callButton()+(cart?btn('copy','Buyurtma matnini nusxalash','text switch'):''));
}
async function copyOrder(){
 const text=['PlayStation Prokat',cart.model+(cart.model==='PS3'?'':' · #'+cart.kit)+' · 20 soat · 4 ta geympad',money(quote(cart)),tariffNote(cart.model),'Yetkazish — '+delivery(cart.model),cart.extras.map(gameLabel).join(', '),cart.request].filter(Boolean).join('\n');
 try{await navigator.clipboard.writeText(text);tell('Buyurtma nusxalandi.')}
 catch{show('copy','Buyurtma matni','<textarea rows="6" readonly>'+esc(text)+'</textarea>'+callButton());inner.querySelector('textarea').select()}
}


function profile(){
 if(!user)return auth(false);
 show('profile','Profil',`<div class="identity"><strong>${esc(user.name)}</strong><p>${esc(user.phone)}</p>${esc(user.email)}</div>
 <div class="buttons">${btn('favorites',icon('heart')+' Sevimlilar ('+favorites.length+')','pill outline')}${btn('cart','Savat '+icon('bag'))}</div>
 <h3>Buyurtmalar tarixi</h3>${orders.map(o=>`<details class="history"><summary>#${o.id} · ${o.details.model} · ${when(o.requested)}<small>${money(o.total)}</small></summary>${cartSummary(o.details)}<p>${esc(o.address)}</p><p>${esc(o.note)}</p></details>`).join('')||'<p>Hali buyurtma bermagansiz.</p>'}
 ${btn('logout','Profildan chiqish','text logout')}`);
}
function auth(register){
 if(phoneOnly)return phoneOrder();
 show('auth',register?'Ro‘yxatdan o‘tish':'Kirish',`
 ${afterLogin?'<p class="sub">Buyurtmani yakunlash uchun profilingizga kiring yoki ro‘yxatdan o‘ting.</p>':''}
 <form id="${register?'register':'login'}">
 ${register?`<label>Ism<input required name="name" autocomplete="name" maxlength="60"></label>
 <label>Telefon raqami<input type="tel" required name="phone" autocomplete="tel" placeholder="+998 90 123 45 67" maxlength="24"></label>
 <label>Email (ixtiyoriy)<input type="email" name="email" autocomplete="email" maxlength="160"></label>`:
 '<label>Telefon yoki email<input required name="login" autocomplete="username" maxlength="160"></label>'}
 <label>Parol<input type="password" required name="password" autocomplete="${register?'new':'current'}-password" minlength="8" maxlength="128" placeholder="Kamida 8 ta belgi"></label>
 <button class="pill red">${register?'Ro‘yxatdan o‘tish':'Kirish'} ${icon('arrow')}</button>
 </form>${btn(register?'login':'register',register?'Profilingiz bormi? Kirish':'Ro‘yxatdan o‘tish','text switch')}`);
}
function checkout(){
 if(!cart)return cartWindow();
 if(!user){afterLogin=true;auth(false);return}
 const today=rentalToday();
 show('checkout','Buyurtma',`${cartSummary(cart)}<div id="datedPrice" aria-live="polite">${moneyRow('Ijara narxi',quote(cart,today))}</div>
 <form id="order" data-request="${crypto.randomUUID?.()||crypto.getRandomValues(new Uint32Array(4)).join('-')}">
 <label>Ijara boshlanadigan sana<input name="date" type="date" min="${today}" value="${today}" required></label>
 <label><span class="addr-head">Yetkazish manzili <button type="button" class="loc-btn" data-act="locate">${icon('pin')} Joylashuvni aniqlash</button></span><input required name="address" minlength="4" maxlength="250" autocomplete="street-address" placeholder="Tuman, ko‘cha, uy"></label>
 <label>Izoh (ixtiyoriy)<textarea rows="2" maxlength="500" name="note" placeholder="Masalan, qulay vaqt"></textarea></label>
 <p class="sub">Bog‘lanish uchun raqam — ${esc(user.phone)}</p>
 <button class="pill red">Buyurtma berish ${icon('arrow')}</button></form>${btn('tg-order',icon('send')+' Telegram bot orqali buyurtma','text switch')}${btn('cart','Savatga qaytish','text switch')}`);
 const dateInput=inner.querySelector('#order [name="date"]');
 dateInput.addEventListener('input',()=>{
  inner.querySelector('#datedPrice').innerHTML=dateInput.validity.valid?moneyRow('Ijara narxi',quote(cart,dateInput.value)):'';
 });
}
function detectLocation(button){
 if(!navigator.geolocation)return tell('Brauzeringiz joylashuvni aniqlashni qo‘llamaydi.');
 const input=inner.querySelector('[name="address"]');
 if(!input)return;
 button.disabled=true;
 tell('Joylashuv aniqlanmoqda...');
 navigator.geolocation.getCurrentPosition(async pos=>{
  const {latitude:lat,longitude:lon}=pos.coords;
  try{
   const data=await api(`geocode?lat=${lat}&lon=${lon}`);
   input.value=data.address||`${lat.toFixed(6)}, ${lon.toFixed(6)}`;
   tell('Joylashuv aniqlandi.');
  }catch{
   input.value=`${lat.toFixed(6)}, ${lon.toFixed(6)}`;
   tell('Koordinata kiritildi.');
  }finally{button.disabled=false}
 },()=>{
  button.disabled=false;
  tell('Joylashuvga ruxsat berilmadi. Manzilni qo‘lda yozing.');
 },{enableHighAccuracy:true,timeout:10000});
}
document.addEventListener('submit',async e=>{
 e.preventDefault();
 if(busy)return;
 const form=e.target,submit=form.querySelector('button'),values=Object.fromEntries(new FormData(form));
 busy=submit.disabled=true;
 try{
  await pending;
  if(form.id==='order'){
   const s=await api('order',{...values,uid:user.id,cart,requestId:form.dataset.request});
   accountState(s);paint();
   show('success','Buyurtma olindi',`<p>${esc(user.name)}, #${orders[0].id} buyurtmangiz saqlandi. Sana va vaqtni telefon orqali tasdiqlaymiz.</p><a class="service" href="tel:+998998907303">${icon('phone')} +998 99 890 73 03</a><div class="buttons">${btn('account','Buyurtmalar tarixi')}${btn('close','Yopish','pill outline')}</div>`);
  }else{
   const s=await api(form.id,values);
   const localCart=cart,liked=favorites;
   accountState(s);
   cart=localCart||cart;
   favorites=[...new Set([...favorites,...liked])];
   try{localStorage.removeItem(guestKey)}catch{}
   save();
   if(afterLogin)checkout();else profile();
   afterLogin=false;
  }
 }catch(err){
  if(err.status===401&&form.id==='order'){accountState({user:null});guest();paint();auth(false)}
  tell(err.message);
 }finally{busy=submit.disabled=false}
});
function menu(open){
 header.classList.toggle('open',open);
 $('.toggle').setAttribute('aria-expanded',open);
 $('.toggle').innerHTML=icon(open?'close':'menu');
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
document.addEventListener('click',async e=>{
 const button=e.target.closest('button[data-act]');
 if(!button){if(header.classList.contains('open'))menu(false);return}
 if(busy)return;
 const {act,id,model}=button.dataset;
 if(act==='menu')return menu(!header.classList.contains('open'));
 if(header.classList.contains('open'))menu(false);
 await start;
 const g=names[Number(id)];
 switch(act){
  case 'close':return close();
  case 'favorites':return favoriteWindow();
  case 'cart':return cartWindow();
  case 'account':afterLogin=false;return profile();
  case 'login':case 'register':return auth(act==='register');
  case 'logout':
    busy=true;
    try{await pending;await api('logout',{});accountState({user:null});guest();paint();close();tell('Profildan chiqdingiz.')}
    catch(err){tell(err.message)}finally{busy=false}
    return;
  case 'select-for':
    requestedGame=names[Number(id)];
    if(!library.get(requestedGame)?.includes(model))return tell(mismatch);
    draft=emptyCart(model);return configure();
  case 'select':case 'edit':
    requestedGame=null;
    draft=act==='edit'||model===cart?.model?structuredClone(cart):emptyCart(model);return configure();
  case 'model':
    if(requestedGame&&!library.get(requestedGame).includes(id))return tell(mismatch);
    if(id!==draft.model)draft=emptyCart(id);return configure();
  case 'kit':draft.kit=Number(id);return configure();
  case 'copy':return copyOrder();
  case 'save-browse':case 'save-cart':
   cart=structuredClone(draft);save();return act==='save-browse'?browse():cartWindow();
  case 'tg-order':return openTelegramOrder();
  case 'locate':return detectLocation(button);
  case 'checkout':return checkout();
  case 'clear':cart=null;save();return cartWindow();
  case 'consoles':close();return $('#konsollar').scrollIntoView();
  case 'browse':return browse();
  case 'more':limit+=12;return renderGames();
  case 'filter':filter=id;limit=8;return renderGames();
  case 'add':return addGame(g);
  case 'like':
    favorites=favorites.includes(g)?favorites.filter(n=>n!==g):[...favorites,g];
    save();if(view==='favorites')favoriteWindow();return;
 }
});
const links=[...document.querySelectorAll('#links a')];
function followScroll(){
 header.classList.toggle('scrolled',scrollY>15);
 const current=scrollY+innerHeight>=document.documentElement.scrollHeight-6?links.at(-1):links.findLast(a=>$(a.hash).getBoundingClientRect().top<innerHeight*.38);
 links.forEach(a=>a.classList.toggle('active',a===current));
}
addEventListener('scroll',followScroll,{passive:true});followScroll();
$('.ribbon>div').innerHTML=['20 soat','PlayStation Prokat','4 ta geympad','Har bir PS5 da GTA 6'].map((t,i)=>`<span><img alt="" src="assets/${['triangle','cross','circle','square'][i]}.webp">${t}</span>`).join('').repeat(4);
const reveal=new IntersectionObserver(entries=>{
 for(const e of entries)if(e.isIntersecting){e.target.classList.add('in');reveal.unobserve(e.target)}
},{threshold:.04});
document.querySelectorAll('.section-head,.console,.stepgrid article,.steps h2').forEach(el=>{
 el.classList.add('reveal');
 if(el.tagName==='ARTICLE')el.style.setProperty('--delay',Array.from(el.parentNode.children).indexOf(el)*.08+'s');
 reveal.observe(el);
});
