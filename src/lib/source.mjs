import {parseFragment} from 'parse5';
const sample=[{id:7,slug:'%d8%a8%d8%a7%d8%ba',title:{rendered:'باغ ایرانی'},excerpt:{rendered:'<p>آب در باغ ایرانی جریان دارد.</p>'}}];
function plain(s){
 if(typeof s!=='string') throw new Error('Invalid summary');
 function walk(n){return ['style','script','template'].includes(n.tagName)?'':n.value??(n.childNodes??[]).map(walk).join('')}
 return walk(parseFragment(s)).replace(/\s+/g,' ').trim();
}
export async function posts(env=process.env){
 let data;
 const mode=env.CMS_MODE??'fixture';
 if(mode==='fixture') data=sample;
 else if(mode==='wordpress') {
  const origin=new URL(env.WP_ORIGIN);
  if(origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||
   !(origin.protocol==='https:'||(origin.protocol==='http:'&&origin.hostname==='127.0.0.1'))) throw new Error('Invalid origin');
  const url=new URL('/wp-json/wp/v2/posts?status=publish&per_page=6&orderby=date&order=desc&_fields=id,slug,title,excerpt',origin);
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(4000),headers:{Accept:'application/json'}});
  if(!res.ok||!res.headers.get('content-type')?.startsWith('application/json')) throw new Error('Unavailable');
  data=await res.json();
 } else throw new Error('Unknown mode');
 if(!Array.isArray(data)||data.length>6||data.some(p=>!Number.isSafeInteger(p.id)||p.id<1||typeof p.slug!=='string'||!p.slug)||new Set(data.map(p=>p.id)).size!==data.length) throw new Error('Unexpected data');
 return data.map(p=>({id:p.id,title:plain(p.title.rendered),text:plain(p.excerpt.rendered),slug:decodeURIComponent(p.slug)}));
}
