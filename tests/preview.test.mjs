import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {once} from 'node:events';
const key=randomBytes(24).toString('hex');
const auth={Authorization:'Basic '+Buffer.from('preview:'+key).toString('base64')};
async function preview(t,options={}) {
 assert.ok(existsSync('app.js'),'missing preview launcher');
 const {serve}=await import('../app.js');
 const server=await serve({PORT:'0',PREVIEW_PASSWORD:key,...options});
 t.after(()=>server.close());return (path,init={})=>fetch(`http://127.0.0.1:${server.address().port}${path}`,{headers:auth,redirect:'manual',...init});
}
test('locked when unconfigured',async t=>{
 const get=await preview(t,{PREVIEW_PASSWORD:''});assert.equal((await get('/')).status,503);
});
test('private static page, asset, errors and on-demand summaries',async t=>{
 const get=await preview(t);
 for (const path of ['/','/news/','/brand.svg','/404/','/robots.txt']){
  assert.equal((await get(path,{headers:{}})).status,401);
  const r=await get(path);assert.match(r.headers.get('x-robots-tag'),/noindex/);assert.match(r.headers.get('cache-control'),/no-store/);
  assert.equal(r.status,path==='/404/'?404:200,path);
  const html=await r.text();
  if(path==='/')assert.match(html,/الگوی ترکیبی/);
  if(path==='/news/')assert.match(html,/باغ ایرانی/);
  if(path==='/brand.svg')assert.match(html,/<svg/);
 }
 assert.equal((await get('/',{method:'POST'})).status,405);
 assert.equal((await get('/news/',{method:'HEAD'})).status,200);
});
