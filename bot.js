import {fileURLToPath} from 'node:url';
import {loadEnv} from './env.js';
import {createBot} from './bot-core.js';

export function startBotPolling(opts={}){
 loadEnv();
 const token=opts.token||process.env.TELEGRAM_BOT_TOKEN;
 if(!token)throw new Error('TELEGRAM_BOT_TOKEN topilmadi (.env faylni tekshiring).');
 const bot=createBot({token});
 let running=true,offset=0,conflictWarned=false;

 async function loop(){
  try{
   await bot.callApi('deleteWebhook',{drop_pending_updates:false}).catch(()=>{});
   await bot.setupCommands();
   console.log(`Telegram bot ishga tushdi: @${bot.botUsername}`);
  }catch(e){
   console.error('Telegram bot ulanish xatosi:',e.message);
  }
  while(running){
   try{
    const updates=await bot.callApi('getUpdates',{
     offset,
     timeout:25,
     allowed_updates:['message','callback_query']
    });
    conflictWarned=false;
    for(const u of updates){
     offset=Math.max(offset,u.update_id+1);
     await bot.handleUpdate(u).catch(err=>console.error('Bot update xatosi:',err.message));
    }
   }catch(err){
    if(!running)break;
    if(err.code===409){
     if(!conflictWarned){
      console.warn('Telegram bot polling 409 Conflict (boshqa nusxa ishlayotgan bo‘lishi mumkin). 5s dan keyin qayta uriniladi.');
      conflictWarned=true;
     }
     await new Promise(r=>setTimeout(r,5000));
    }else{
     console.error('Telegram polling xatosi:',err.message);
     await new Promise(r=>setTimeout(r,3000));
    }
   }
  }
 }

 const promise=loop();
 return {
  bot,
  promise,
  stop(){running=false}
 };
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const runner=startBotPolling();
 for(const sig of ['SIGINT','SIGTERM']){
  process.on(sig,()=>{runner.stop();process.exit(0)});
 }
}
