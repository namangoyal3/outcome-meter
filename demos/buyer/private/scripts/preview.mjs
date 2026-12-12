import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import worker from '../worker/index.js';
const getArg=n=>{const i=process.argv.indexOf(n);return i<0?undefined:process.argv[i+1];};
const port=Number(getArg('--port')||process.env.PORT||3000);
createServer(async(req,res)=>{
  try{
    const init={method:req.method,headers:req.headers};
    if(!['GET','HEAD'].includes(req.method)){init.body=Readable.toWeb(req);init.duplex='half';}
    const out=await worker.fetch(new Request('http://localhost:'+port+req.url,init),{});
    res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));
  }catch{res.writeHead(500);res.end('Preview unavailable.');}
}).listen(port,'0.0.0.0',()=>console.log('Preview listening on '+port));
