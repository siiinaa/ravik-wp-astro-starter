import {pathToFileURL} from 'node:url';
import {parse} from 'parse5';
function check(ok,reason){if(!ok)throw new Error(reason)}
function elements(n){return [n,...(n.childNodes??[]).flatMap(elements)]}
function attr(n,key){return n.attrs?.find(x=>x.name===key)?.value}
export async function verify({origin,revision,password,canonical}){
 const target=new URL(origin);
 check(target.href===target.origin+'/'&&(target.protocol==='https:'||target.hostname==='127.0.0.1'&&target.protocol==='http:'),'Use a bare HTTPS origin or loopback');
 check(revision&&password&&canonical,'Missing preview configuration');
 const headers={Authorization:'Basic '+Buffer.from('preview:'+password).toString('base64')};
 async function probe(path,expected,privateRequest=true){
  const r=await fetch(new URL(path,target),{headers:privateRequest?headers:{},redirect:'manual',signal:AbortSignal.timeout(10000)});
  const html=await r.text();check(r.status===expected,`${path} returned ${r.status}`);
  check(r.headers.get('x-preview-revision')===revision,'revision mismatch');
  check(r.headers.get('x-robots-tag')?.includes('noindex')&&r.headers.get('cache-control')?.includes('no-store'),'private headers missing');
  return html;
 }
 for(const path of ['/','/news/']){
  const doc=elements(parse(await probe(path,200)));
  const links=doc.filter(n=>n.tagName==='link'&&attr(n,'rel')==='canonical');
  check(links.length===1&&attr(links[0],'href')===new URL(path,canonical).href,'canonical mismatch');
  check(doc.filter(n=>n.tagName==='h1').length===1&&doc.some(n=>n.tagName==='html'&&attr(n,'dir')==='rtl'),'page structure mismatch');
 }
 check((await probe('/brand.svg',200)).includes('<svg'),'asset missing');
 await probe('/missing/',404);
 for(const path of ['/','/news/','/brand.svg'])await probe(path,401,false);
 return {revision,origin:target.origin,verified:true};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const {PREVIEW_ORIGIN:origin,PREVIEW_PASSWORD:password,EXPECTED_REVISION:revision,CANONICAL_ORIGIN:canonical}=process.env;
 console.log(JSON.stringify(await verify({origin,password,revision,canonical})));
}
