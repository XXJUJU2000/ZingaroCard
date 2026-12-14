import http from 'node:http';
import app,{supabaseConfig} from '../dist/server/index.js';
const demo=process.argv.includes('--demo');
const port=Number(process.env.PORT||3000);
const local='http://127.0.0.1:'+port;
const origin=demo?local:new URL(process.env.APP_ORIGIN||local).origin;
const hosted=origin.startsWith('https://');
if(!hosted && origin!==local) throw Error('Use HTTPS or '+local);
if(!demo && (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(supabaseConfig.url)||!supabaseConfig.key.startsWith('sb_publishable_')))throw Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. See README.md.');
if(demo){supabaseConfig.url="";supabaseConfig.key="";}
const env=demo?(await import('../tests/helpers.mjs')).makeEnv():{};
http.createServer(async(incoming,out)=>{
 const fail=(status,error)=>{out.writeHead(status,{'Content-Type':'application/json'});out.end(JSON.stringify({error}));};
 try{
  if(!hosted && incoming.headers.host!==new URL(local).host)return fail(403,'Use '+local);
  const headers=new Headers(incoming.headers);
  headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');
  const url=new URL(incoming.url,origin);
  if(url.origin!==origin)return fail(403,'Invalid origin');
  if(demo){
   headers.set('oai-authenticated-user-id','local-preview');
   headers.set('oai-authenticated-user-email','Local demo');
   headers.set('x-backend','preview');
  }else if(headers.get('x-backend')==='preview'||url.searchParams.has('preview'))return fail(403,'Demo disabled');
  const chunks=[];let size=0;
  for await(const chunk of incoming){size+=chunk.length;if(size>52428800)return fail(413,'File too large');chunks.push(chunk);}
  const req=new Request(url,{method:incoming.method,headers,body:['GET','HEAD'].includes(incoming.method)?undefined:Buffer.concat(chunks)});
  const res=await app.fetch(req,env);
  out.writeHead(res.status,Object.fromEntries(res.headers));out.end(Buffer.from(await res.arrayBuffer()));
 }catch{fail(500,'Request failed');}
}).listen(port,hosted?'0.0.0.0':'127.0.0.1',()=>console.log('ZingaroCard '+(demo?'temporary demo':'Supabase')+' at '+origin));
