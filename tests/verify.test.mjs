import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {serve} from '../app.js';
test('accept only the expected revision, canonical and protected fixture responses',async t=>{
 assert.ok(existsSync('scripts/verify.mjs'),'missing preview acceptance check');
 const {verify}=await import('../scripts/verify.mjs');
 const key=randomBytes(24).toString('hex');
 const server=await serve({PORT:'0',PREVIEW_PASSWORD:key});t.after(()=>server.close());
 const origin=`http://127.0.0.1:${server.address().port}`;
 const args={origin,revision:'development',password:key,canonical:process.env.CANONICAL_ORIGIN||'https://ravik.ir'};
 await verify(args);
 await assert.rejects(verify({...args,revision:'incorrect'}),/revision/);
 await assert.rejects(verify({...args,canonical:'https://wrong.invalid'}),/canonical/);
 await assert.rejects(verify({...args,origin:'http://example.invalid'}),/HTTPS/);
});
