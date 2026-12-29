import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('./',import.meta.url));
let loaded=false;

export function loadEnv(){
 if(loaded)return;
 loaded=true;
 const file=join(root,'.env');
 if(!existsSync(file))return;
 for(const raw of readFileSync(file,'utf8').split(/\r?\n/)){
  const line=raw.trim();
  if(!line||line.startsWith('#'))continue;
  const idx=line.indexOf('=');
  if(idx<1)continue;
  const key=line.slice(0,idx).trim();
  let val=line.slice(idx+1).trim();
  if((val.startsWith('"')&&val.endsWith('"'))||(val.startsWith("'")&&val.endsWith("'")))val=val.slice(1,-1);
  if(process.env[key]===undefined)process.env[key]=val;
 }
}
