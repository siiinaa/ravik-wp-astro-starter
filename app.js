import {createServer} from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
const digest=s=>createHash('sha256').update(s).digest();
export async function serve(env=process.env){
 const pass=env.PREVIEW_PASSWORD;
 const configured=typeof pass==='string' && pass.trim().length>=16;
 const expected=configured?digest('Basic '+Buffer.from('preview:'+pass).toString('base64')):null;
 process.env.ASTRO_NODE_AUTOSTART='disabled';
 const {handler}=configured?await import('./dist/server/entry.mjs'):{};
 const server=createServer(async (req,res)=>{
  const finish=(status,msg)=>{res.statusCode=status;res.end(msg)};
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Preview-Revision','development');
  if(!configured)return finish(503,'Preview locked');
  if(!timingSafeEqual(expected,digest(req.headers.authorization??''))){
   res.setHeader('WWW-Authenticate','Basic realm="preview", charset="UTF-8"');return finish(401,'Private');
  }
  if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return finish(405,'Read only')}
  delete req.headers.authorization;
  try{await handler(req,res)}catch{if(!res.headersSent)finish(500,'Unavailable');else res.destroy()}
 });
 server.listen(Number(env.PORT??3000),env.HOST||'127.0.0.1');await once(server,'listening');return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const server=await serve(); console.log('preview listening',server.address().port);
}
