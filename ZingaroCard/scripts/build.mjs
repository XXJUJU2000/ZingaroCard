import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
mkdirSync('dist/server',{recursive:true});
const files={html:'ui/index.html',css:'ui/style.css',client:'ui/app.js',setupSQL:'supabase/setup.sql'};
const logoBase64=readFileSync('ui/assets/zingaro-logo.png').toString('base64');
const assets=Object.entries(files).map(([k,p])=>'const '+k+'='+JSON.stringify((k==='client'?read('shared/bulk.js').replaceAll('export function','function')+'\n'+read('ui/bulk-entry.js')+'\n'+read('ui/bulk.js')+'\n'+read('shared/media.js').replaceAll('export function','function')+'\n'+read('ui/auth.js')+'\n'+read('ui/media.js')+'\n'+read('ui/jobsheet.js')+'\n':'')+read(p))+';').join('\n');
writeFileSync('dist/server/index.js',['const logoBase64='+JSON.stringify(logoBase64)+';',assets,read('shared/media.js'),read('worker/bulk.js'),read('worker/supabase.js'),read('worker/index.js')].join('\n'));
