import {defineConfig} from 'astro/config';
import node from '@astrojs/node';
const base = new URL(process.env.CANONICAL_ORIGIN || 'https://ravik.ir');
if(base.protocol!=='https:' || base.origin+'/'!==base.href) throw new Error('Set a bare HTTPS canonical origin');
export default defineConfig({site:base.origin,output:'server',adapter:node({mode:'standalone'}),trailingSlash:'always'});
