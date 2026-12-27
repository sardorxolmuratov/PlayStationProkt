import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(process.env.PROKAT_DB||'data/prokat.sqlite',{readOnly:true});
const rows=db.prepare('SELECT orders.id,created,name,phone,requested,address,details,total,note FROM orders JOIN users ON uid=users.id ORDER BY orders.id DESC').all();
for(const o of rows) {
 const {model,kit,pads,hours,extras,request}=JSON.parse(o.details);
 console.log('#'+o.id, new Date(o.created).toLocaleString('uz-UZ',{timeZone:'Asia/Tashkent'}),o.name,o.phone,'\n',o.requested,o.address,'\n',model,'#'+kit,hours+' soat',pads+' geympad',o.total+' so‘m','\n',extras.join(', '),request,o.note,'\n');
}
if(!rows.length)console.log('Hali buyurtma yo‘q.');
db.close();
