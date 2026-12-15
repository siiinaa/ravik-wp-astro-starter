import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
test('compares currency, minor units, stock, price, missing and extra identities',async()=>{
 assert.ok(existsSync('scripts/catalog.mjs'),'missing comparison');
 const {compare}=await import('../scripts/catalog.mjs');
 const one={slug:'باغ',currency:'IRT',minor:0,price:'19000',stock:true};
 const other={...one,slug:encodeURIComponent(one.slug)};
 assert.deepEqual(compare([one],[other]),[]);
 assert.deepEqual(compare([one],[{...other,currency:'IRR',minor:2,price:'19500',stock:false}])[0].fields,['currency','minor','price','stock']);
 assert.deepEqual(compare([one],[{...one,slug:'new'}]).map(x=>x.issue),['missing','extra']);
 assert.throws(()=>compare([one,other],[one]),/duplicate/);
 assert.throws(()=>compare([],[one]),/empty/);
 assert.throws(()=>compare([one],[{...one,price:1.25}]),/invalid/);
});
