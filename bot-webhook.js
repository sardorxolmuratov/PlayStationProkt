import {loadEnv} from './env.js';
import {createTelegramApi,createBot} from './bot-core.js';

loadEnv();
const token=process.env.TELEGRAM_BOT_TOKEN;
const site=process.argv[2]||process.env.SITE_URL;
if(!token){console.error('TELEGRAM_BOT_TOKEN kerak.');process.exit(1)}
if(!site||!/^https:\/\//i.test(site)){console.error('HTTPS domen bering: node bot-webhook.js https://your-domain.com');process.exit(1)}

const api=createTelegramApi(token);
const webhookUrl=site.replace(/\/+$/,'')+'/api/telegram';
const params={url:webhookUrl,allowed_updates:['message','callback_query']};
if(process.env.TELEGRAM_WEBHOOK_SECRET)params.secret_token=process.env.TELEGRAM_WEBHOOK_SECRET;

await api('setWebhook',params);
await createBot({token}).setupCommands();
console.log('Webhook o‘rnatildi:',webhookUrl);
