import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parse } from 'parse5';
function all(node) {return [node,...(node.childNodes||[]).flatMap(all)]}
function attr(n,k){return n.attrs?.find(a=>a.name===k)?.value}
test('standalone demo is rendered from the built home with embedded fonts and no server dependency',()=>{
 assert.ok(existsSync('scripts/showcase.py'),'missing demo exporter');
 execFileSync('python3',['scripts/showcase.py']);
 const html=readFileSync('artifacts/showcase/index.html','utf8');
 const nodes=all(parse(html));
 assert.equal(nodes.filter(n=>n.tagName==='h1').length,1);
 assert.match(html,/data:font\/woff2;base64,/);
 assert.match(html,/https:\/\/ravik\.ir\//);
 assert.ok(nodes.some(n=>attr(n,'id')==='lab'));
 assert.equal(nodes.filter(n=>['link','img','script'].includes(n.tagName)&&/^\/_astro\//.test(attr(n,'src')||attr(n,'href')||'')).length,0);
 assert.ok(!html.includes('PREVIEW_PASSWORD'));
});
