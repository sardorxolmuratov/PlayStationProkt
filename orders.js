import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(process.env.PROKAT_DB||'data/prokat.sqlite',{readOnly:true});
const rows=db.prepare('SELECT orders.id,created,name,phone,requested,address,details,total,note FROM orders JOIN users ON uid=users.id ORDER BY orders.id DESC').all();
for(const o of rows) {
 const {model,kit,pads,hours,extras,request}=JSON.parse(o.details);
 console.log('[SAYT] #'+o.id, new Date(o.created).toLocaleString('uz-UZ',{timeZone:'Asia/Tashkent'}),o.name,o.phone,'\n',o.requested,o.address,'\n',model,'#'+kit,hours+' soat',pads+' geympad',o.total+' so‘m','\n',extras.join(', '),request,o.note,'\n');
}
let tgRows=[];
try{
 tgRows=db.prepare('SELECT id,created,customer_name,username,phone,contact_phone,requested,address,lat,lon,details,total,note,status FROM tg_orders ORDER BY id DESC').all();
 for(const o of tgRows){
  const {model,kit,pads,hours,extras,request}=JSON.parse(o.details);
  console.log('[TELEGRAM] #'+o.id, o.status, new Date(o.created).toLocaleString('uz-UZ',{timeZone:'Asia/Tashkent'}),o.customer_name,o.username?'@'+o.username:'',o.contact_phone||o.phone,'\n',o.requested,o.address,o.lat&&o.lon?`(${o.lat},${o.lon})`:'','\n',model,'#'+kit,hours+' soat',pads+' geympad',o.total+' so‘m','\n',(extras||[]).join(', '),request,o.note,'\n');
 }
}catch{}
if(!rows.length&&!tgRows.length)console.log('Hali buyurtma yo‘q.');
db.close();
