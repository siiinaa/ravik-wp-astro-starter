import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';

test('packaged preview refresh, isolation, outage and recovery without rebuild',async t=>{
 assert.ok(existsSync('scripts/bundle.py'),'missing archive creator');
 const dir=await mkdtemp('artifacts-test-');t.after(()=>rm(dir,{recursive:true,force:true}));
 const zip=dir+'/preview.zip';
 const {revision}=JSON.parse(execFileSync('python3',['scripts/bundle.py',zip],{encoding:'utf8'}));
 assert.match(revision,/^[0-9a-f]{16}$/);
 execFileSync('python3',['-m','zipfile','-e',zip,dir]);
 assert.equal(existsSync(dir+'/docs'),false);assert.equal(existsSync(dir+'/node_modules'),false);
 execFileSync('python3',['-c',`import sys,zipfile,os
z=zipfile.ZipFile(sys.argv[1])
assert all(os.getcwd().encode() not in z.read(n) for n in z.namelist()), 'local build path shipped'`,zip]);
 const {serve}=await import(pathToFileURL(resolve(dir,'app.js')));
 const pass=randomBytes(24).toString('hex');
 const headers={Authorization:'Basic '+Buffer.from('preview:'+pass).toString('base64')};
 const serveLocal=async secret=>{
  const s=await serve({PORT:'0',PREVIEW_PASSWORD:secret});t.after(()=>s.close());
  return (path,options={headers})=>fetch('http://127.0.0.1:'+s.address().port+path,options);
 };
 const locked=await serveLocal('');assert.equal((await locked('/')).status,503);
 let record=null;const api=createServer((req,res)=>{
  res.setHeader('Content-Type','application/json');
  if(!record)res.statusCode=503;
  res.end(JSON.stringify([{id:9,title:{rendered:record},slug:'test',excerpt:{rendered:'<p>متن</p>'}}]));
 });api.listen(0,'127.0.0.1');await once(api,'listening');t.after(()=>api.close());
 process.env.WP_ORIGIN='http://127.0.0.1:'+api.address().port;process.env.CMS_MODE='wordpress';
 const get=await serveLocal(pass);
 assert.equal((await get('/brand.svg',{})).status,401);
 assert.equal((await get('/brand.svg')).status,200);
 assert.equal((await get('/missing/')).status,404);
 assert.equal((await get('/news/')).status,503);
 const home=await get('/');assert.equal(home.headers.get('x-preview-revision'),revision);assert.match(await home.text(),/الگوی ترکیبی/);
 for(const value of ['اول','دوم']){record=value;const response=await get('/news/');assert.equal(response.status,200);assert.ok((await response.text()).includes(value));}
 record=null;assert.equal((await get('/news/')).status,503);
});
