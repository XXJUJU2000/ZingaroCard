import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
mkdirSync('dist/server',{recursive:true});
const files={html:'ui/index.html',css:'ui/style.css',client:'ui/app.js',setupSQL:'supabase/setup.sql'};
const assets=Object.entries(files).map(([k,p])=>'const '+k+'='+JSON.stringify(read(p))+';').join('\n');
writeFileSync('dist/server/index.js',[assets,read('worker/supabase.js'),read('worker/index.js')].join('\n'));
