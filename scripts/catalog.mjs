import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
function index(rows){
 if(!Array.isArray(rows)||!rows.length) throw new Error('empty snapshot');
 const items=new Map();
 for(const row of rows){
  if(typeof row?.slug!=='string'||!row.slug.trim()||typeof row.currency!=='string'||!/^[A-Z]{3}$/.test(row.currency)||!Number.isInteger(row.minor)||row.minor<0||typeof row.price!=='string'||!/^\d+$/.test(row.price)||typeof row.stock!=='boolean') throw new Error('invalid product');
  const slug=decodeURIComponent(row.slug).normalize('NFC');
  if(items.has(slug)) throw new Error('duplicate slug');
  items.set(slug,row);
 }
 return items;
}
export function compare(source,candidate){
 const a=index(source),b=index(candidate),diff=[];
 for(const [slug,row] of a){
  if(!b.has(slug)){diff.push({slug,issue:'missing'});continue;}
  const fields=['currency','minor','price','stock'].filter(k=>row[k]!==b.get(slug)[k]);
  if(fields.length)diff.push({slug,issue:'changed',fields});
 }
 for(const slug of b.keys())if(!a.has(slug))diff.push({slug,issue:'extra'});
 return diff;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const args=process.argv.slice(2);
 if(args.length!==2)throw new Error('Expected source and candidate JSON paths');
 const [source,candidate]=args.map(p=>JSON.parse(readFileSync(p,'utf8')));
 const diff=compare(source,candidate);
 console.log(JSON.stringify({source:source.length,candidate:candidate.length,diff},null,2));
 if(diff.length)process.exitCode=1;
}
