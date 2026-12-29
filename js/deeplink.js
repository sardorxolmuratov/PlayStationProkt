import {models,offers,library,quote} from './catalog.js';
import {covers} from './covers.js';

const idToName=new Map([...covers].map(([name,id])=>[id,name]));

export function encodeCartParam(cart){
 if(!cart||!models.includes(cart.model))return '';
 const kit=Number.isInteger(cart.kit)&&offers[cart.model].kits[cart.kit-1]?cart.kit:1;
 const prefix=`p_${cart.model}_${kit}`;
 const ids=(Array.isArray(cart.extras)?cart.extras:[]).map(g=>covers.get(g)).filter(id=>Number.isInteger(id));
 if(!ids.length)return prefix;
 let out=prefix+'_';
 for(const id of ids){
  const part=(out.endsWith('_')?'':'-')+id;
  if(out.length+part.length>64)break;
  out+=part;
 }
 return out==='p_'+cart.model+'_'+kit+'_'?prefix:out;
}

export function decodeCartParam(param){
 if(typeof param!=='string'||!param.startsWith('p_'))return null;
 const parts=param.split('_');
 if(parts.length<3||parts.length>4)return null;
 const model=parts[1]?.toUpperCase();
 const kit=Number(parts[2]);
 if(!models.includes(model)||!Number.isInteger(kit)||!offers[model].kits[kit-1])return null;
 const packGames=offers[model].kits[kit-1].games;
 const extras=[];
 if(parts[3]){
  for(const raw of parts[3].split('-')){
   const id=Number(raw);
   const name=idToName.get(id);
   if(name&&library.get(name)?.includes(model)&&!packGames.includes(name)&&!extras.includes(name))extras.push(name);
  }
 }
 const cart={model,hours:20,kit,pads:4,extras,request:''};
 try{quote(cart);return cart}catch{return null}
}

export function buildSiteUrl(baseUrl,cart,open='cart'){
 const origin=String(baseUrl||'http://localhost:3588').replace(/\/+$/,'');
 if(!cart||!models.includes(cart.model))return origin+'/';
 const params=new URLSearchParams({model:cart.model,kit:String(cart.kit||1)});
 const extraIds=(cart.extras||[]).map(g=>covers.get(g)).filter(id=>Number.isInteger(id));
 if(extraIds.length)params.set('extras',extraIds.join(','));
 if(cart.request)params.set('request',cart.request.slice(0,250));
 if(open)params.set('open',open);
 return `${origin}/?${params.toString()}`;
}

export function parseSiteParams(search){
 const params=new URLSearchParams(search||'');
 const rawModel=params.get('model')?.toUpperCase();
 if(!rawModel||!models.includes(rawModel))return null;
 const rawKit=Number(params.get('kit')||1);
 const kit=Number.isInteger(rawKit)&&offers[rawModel].kits[rawKit-1]?rawKit:1;
 const packGames=offers[rawModel].kits[kit-1].games;
 const extras=[];
 const rawExtras=params.get('extras');
 if(rawExtras){
  for(const item of rawExtras.split(',')){
   const trimmed=item.trim();
   const byId=Number.isInteger(Number(trimmed))?idToName.get(Number(trimmed)):null;
   const name=byId||(library.has(trimmed)?trimmed:null);
   if(name&&library.get(name)?.includes(rawModel)&&!packGames.includes(name)&&!extras.includes(name))extras.push(name);
  }
 }
 const request=(params.get('request')||'').slice(0,250);
 const cart={model:rawModel,hours:20,kit,pads:4,extras,request};
 try{quote(cart);return {cart,open:params.get('open')||'config'}}catch{return null}
}
