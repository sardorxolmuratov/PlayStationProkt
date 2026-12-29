import {covers} from './covers.js';

const title=new Map([...covers].map(([name,id])=>[id,name]));
const kit=(price,...ids)=>({price,games:ids.map(id=>title.get(id))});
const ps4=(...ids)=>kit(150000,...ids);
const ps5=(...ids)=>kit(400000,0,...ids);
export const offers={
  PS3:{kits:[kit(100000)]},
  PS4:{kits:[
    ps4(27,1,115,111,44,17,29,4,30,105),
    ps4(27,1,37,29,17,4,30,105,77),
    ps4(1,104,27,30,35,17,29,44,114),
    ps4(113,1,27,29,104,17,111,4,30,77),
    ps4(116,115,112,111,37,44,34,29,17,4,30,67),
    ps4(1,30,35,17,29,111,44),
    ps4(27,115,1,37,29,30,17,4),
    ps4(113,27,112,1,30,37,44,41,29,17,4,77),
    ps4(27,1,115,35,29,17,4)
  ]},
  PS5:{kits:[
    ps5(63,37,1,100,35,30,17,6,15,2),
    ps5(109,1,67,58,30,103,102,17),
    ps5(67,17,5,2,4,105),
    ps5(67,63,58,106,107,34,5,17,2,30),
    ps5(63,109,102,67,58,30,108,17,6,2)
  ]}
};
export const models=Object.keys(offers);
export const library=new Map();
function add(id,model){
 const name=title.get(id);
 if(!name)throw Error('Missing game '+id);
 if(!library.has(name))library.set(name,[]);
 if(!library.get(name).includes(model))library.get(name).push(model);
}
// PS3 is a list of requests only. No individual titles are guaranteed.
for(const id of [8,10,12,14,15,17,18])add(id,'PS3');
for(const m of models)for(const pack of offers[m].kits)for(const g of pack.games)add(covers.get(g),m);
// Requests without a guaranteed pack are confirmed by phone.
const requestIds=[30,117,35,100,118];
for(const id of requestIds)for(const model of ['PS4','PS5'])add(id,model);
export const onRequest=(model,name)=>library.get(name)?.includes(model)&&!offers[model].kits.some(k=>k.games.includes(name));
export const mismatch='Afsuski, sizning PlayStation modelingiz ushbu o‘yin uchun moslashtirilmagan.';
export const money=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' so‘m';
export const delivery=m=>m==='PS5'?'Shahar ichida bepul':'Manzilga qarab';
export const weekendRates={PS3:150000,PS4:200000,PS5:300000};
export const rentalToday=()=>new Date(Date.now()+5*3600000).toISOString().slice(0,10);
export function rentalPrice(model,date=rentalToday()){
 const day=new Date(date+'T00:00:00Z').getUTCDay();
 return day===6||day===0?weekendRates[model]:offers[model].kits[0].price;
}
export const tariffNote=model=>'Dushanba–juma: '+money(offers[model].kits[0].price)+'. Shanba–yakshanba: '+money(weekendRates[model])+'.';
export function quote(c,date){
 if(!c||!models.includes(c.model))throw Error('Avval konsolni tanlang.');
 const pack=offers[c.model].kits[c.kit-1];
 if(!Number.isInteger(c.kit)||!pack||c.hours!==20||c.pads!==4||
    !Array.isArray(c.extras)||c.extras.length!==new Set(c.extras).size||
    typeof c.request!=='string'||c.request.length>250)throw Error('Ijara shartlarini tekshiring.');
 for(const game of c.extras){
   if(!library.get(game)?.includes(c.model))throw Error(mismatch);
   if(pack.games.includes(game))throw Error('O‘yin to‘plamda bor.');
 }
 return rentalPrice(c.model,date);
}
