import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {once} from 'node:events';
const mod='../src/lib/source.mjs';
test('fixture is local and represents published WordPress summaries',async()=>{
 assert.ok(existsSync('src/lib/source.mjs'),'missing CMS adapter');
 const {posts}=await import(mod);
 assert.deepEqual(await posts({}),[{id:7,title:'باغ ایرانی',text:'آب در باغ ایرانی جریان دارد.',slug:'باغ'}]);
});
test('reads summaries from explicit WordPress origin and refreshes on next read',async t=>{
 const {posts}=await import(mod);let title='A &amp; B';let calls=[];
 const api=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');calls.push([req.method,url.pathname,url.searchParams.get('status')]);
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify([{id:5,title:{rendered:title},slug:'news',excerpt:{rendered:'<p>سلام</p>'}}]));
 });api.listen(0,'127.0.0.1');await once(api,'listening');t.after(()=>api.close());
 const env={CMS_MODE:'wordpress',WP_ORIGIN:'http://127.0.0.1:'+api.address().port};
 assert.equal((await posts(env))[0].title,'A & B');title='خبر';assert.equal((await posts(env))[0].title,title);
 assert.deepEqual(calls,Array(2).fill(['GET','/wp-json/wp/v2/posts','publish']));
});
test('invalid or missing origin never falls back to example content',async()=>{
 const {posts}=await import(mod);
 for(const WP_ORIGIN of [undefined,'http://example.invalid','https://example.invalid?bad=1']) await assert.rejects(posts({CMS_MODE:'wordpress',WP_ORIGIN}));
 await assert.rejects(posts({CMS_MODE:'other'}));
});
