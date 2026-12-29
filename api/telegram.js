import {handleRequest} from '../server.js';
export default function handler(req,res){
 req.url='/api/telegram';
 return handleRequest(req,res);
}
