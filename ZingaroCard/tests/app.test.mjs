import test from 'node:test';import assert from 'node:assert/strict';import app,{validateTemplate,validateCard,defaultTemplate,sniff} from '../dist/server/index.js';import {makeEnv} from './helpers.mjs';
const env=makeEnv();let id,revision;
const request=async(path,method='GET',body,owner='alice',origin='https://test.local')=>app.fetch(new Request('https://test.local/api/'+path,{method,headers:{'oai-authenticated-user-id':owner,'oai-authenticated-user-email':owner+'@example.com','X-Backend':'preview',Origin:origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env);
test('anonymous API access is denied',async()=>{let r=await app.fetch(new Request('https://test.local/api/bootstrap'),env);assert.equal(r.status,401);});
test('cross-origin writes are denied',async()=>{assert.equal((await request('cards','POST',{},'alice','https://evil.example')).status,403);});
test('create and edit card, reject stale revisions',async()=>{let data={customer:'Customer A',date:'2026-12-14',status:'Draft',work:'Inspection completed',items:[{description:'Labour',qty:2,rate:400}],custom:{}};let r=await request('cards','POST',data);assert.equal(r.status,201);let c=await r.json();id=c.id;revision=c.revision;assert.equal(c.items[0].rate,400);r=await request('cards/'+id,'PUT',{...c,summary:'Updated',revision});assert.equal(r.status,200);revision=(await r.json()).revision;r=await request('cards/'+id,'PUT',{...c,revision:1});assert.equal(r.status,409);});
test('other account cannot read or sign a card',async()=>{assert.equal((await request('cards/'+id,'GET',null,'bob')).status,404);assert.equal((await request('cards/'+id+'/sign','POST',{},'bob')).status,404);let cards=await (await request('bootstrap','GET',null,'bob')).json();assert.equal(cards.cards.length,0);});
test('upload files and restrict file reads by owner',async()=>{const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,0,0]);let r=await app.fetch(new Request('https://test.local/api/cards/'+id+'/files',{method:'POST',headers:{'oai-authenticated-user-id':'alice','X-Backend':'preview',Origin:'https://test.local','Content-Type':'image/png','X-File-Name':'photo.png'},body:bytes}),env);assert.equal(r.status,201);let a=await r.json();assert.match(a.name,/^JC-\d{4}-[A-F0-9]+_Customer-A_[a-f0-9-]+\.png$/);assert.equal((await request('files/'+a.id,'GET',null,'bob')).status,404);assert.equal((await request('files/'+a.id)).status,200);revision=(await (await request('cards/'+id)).json()).revision;});
test('signing stores a snapshot and rejects subsequent edits',async()=>{let image='data:image/png;base64,'+Buffer.from([137,80,78,71,13,10,26,10,0]).toString('base64');assert.equal((await request('cards/'+id+'/sign','POST',{name:'Customer',image,consent:false,revision})).status,400);let r=await request('cards/'+id+'/sign','POST',{name:'Customer',image,consent:true,revision});assert.equal(r.status,200);let c=await r.json();assert.equal(c.status,'Completed');assert.equal(c.signedFiles.length,1);assert.equal(c.snapshotHash.length,64);assert.equal((await request('cards/'+id,'PUT',{...c,customer:'tampered'})).status,409);assert.throws(()=>env.sqlite.prepare('UPDATE cards SET data=? WHERE id=?').run('{}',id),/Signed/);});
test('validation rejects invalid rates and duplicate custom fields',()=>{assert.throws(()=>validateCard({customer:'A',date:'2026-12-14',status:'Draft',items:[{qty:-1,rate:1}]},defaultTemplate),/Check/);assert.throws(()=>validateTemplate({...defaultTemplate,fields:[defaultTemplate.fields[0],defaultTemplate.fields[0]]}),/Invalid/);assert.equal(sniff(new TextEncoder().encode('<script>bad</script>'),'image/png'),false);});
test('Supabase signing accepts a composite-row response',async()=>{let original=globalThis.fetch;let c={id:'aaaa-bbbb',owner:'alice',revision:2,data:{customer:'A',work:'Done'},created_at:'2026-12-14',updated_at:'2026-12-14',signed_at:null};globalThis.fetch=async url=>{let v=url.endsWith('/auth/v1/user')?{id:'alice',email:'alice@example.com'}:url.includes('/rpc/')?[{...c,signed_at:'2026-12-14',data:{...c.data,status:'Completed'}}]:[c];return new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});};try{let r=await app.fetch(new Request('https://test.local/api/cards/aaaa-bbbb/sign',{method:'POST',headers:{Origin:'https://test.local','oai-authenticated-user-id':'owner',Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify({name:'A',revision:2,image:'test',consent:true})}),env);assert.equal(r.status,200);assert.equal((await r.json()).status,'Completed');}finally{globalThis.fetch=original;}});
test('Supabase missing schema explains the required setup',async()=>{let original=globalThis.fetch;globalThis.fetch=async url=>url.endsWith('/auth/v1/user')?new Response(JSON.stringify({id:'alice'})):new Response(JSON.stringify({code:'PGRST205'}),{status:404});try{let r=await app.fetch(new Request('https://test.local/api/bootstrap',{headers:{'oai-authenticated-user-id':'owner',Authorization:'Bearer test'}}),env);assert.match((await r.json()).error,/supabase\/setup.sql/);}finally{globalThis.fetch=original;}});
test('Zingaro job sheet fields and both signatures survive saving and locking',async()=>{
 const image='data:image/png;base64,'+Buffer.from([137,80,78,71,13,10,26,10,0]).toString('base64');
 let c=await (await request('cards','POST',{customer:'Client',summary:'Installation',date:'2026-12-15',status:'Draft',work:'Installed and checked',technician:'Team A',custom:{region:'GAUTENG',store_name:'Store A',start_km:'100',end_km:'150'},items:[{description:'Display unit',qty:2,rate:0}],jobsheet:{teamSignature:image,checks:[{answer:'yes',comment:'Pictures sent'}]}})).json();
 assert.equal(c.template.layout,'zingaro-202601');assert.equal(c.jobsheet.checks.length,10);assert.equal(c.jobsheet.teamSignature,image);
 let r=await request('cards/'+c.id);c=await r.json();assert.equal(c.custom.store_name,'Store A');assert.equal(c.jobsheet.checks[0].comment,'Pictures sent');
 r=await request('cards/'+c.id+'/sign','POST',{name:'Manager',image,consent:true,revision:c.revision});assert.equal(r.status,200);c=await r.json();assert.equal(c.signature.name,'Manager');assert.equal(c.jobsheet.teamSignature,image);assert.equal((await request('cards/'+c.id,'PUT',{...c,jobsheet:{checks:[]}})).status,409);
});
test('job sheet rejects invalid odometers, answers and team signature data',()=>{
 const c={customer:'Client',date:'2026-12-15',status:'Draft'};
 assert.throws(()=>validateCard({...c,custom:{start_km:200,end_km:100}},defaultTemplate),/End KM/);
 assert.throws(()=>validateCard({...c,jobsheet:{checks:[{answer:'maybe'}]}},defaultTemplate),/checkpoint/);
 assert.throws(()=>validateCard({...c,jobsheet:{teamSignature:'javascript:alert(1)'}},defaultTemplate),/signature/);
 assert.equal(validateTemplate(defaultTemplate).layout,'zingaro-202601');
});
test('legacy card snapshots remain editable without being converted',async()=>{
 const legacy={company:'Existing company',title:'Service card',terms:'Accepted',fields:[{id:'asset',label:'Asset',type:'text',required:false}]};
 env.sqlite.prepare('INSERT INTO templates VALUES(?,?)').run('legacy',JSON.stringify(legacy));
 let c=await (await request('cards','POST',{customer:'Client',date:'2026-12-15',status:'Draft',custom:{asset:'Unit 10'}},'legacy')).json();
 await request('template','PUT',defaultTemplate,'legacy');
 let updated=await (await request('cards/'+c.id,'PUT',{...c,summary:'Updated'},'legacy')).json();
 assert.equal(updated.template.title,'Service card');assert.equal(updated.template.layout,undefined);assert.equal(updated.custom.asset,'Unit 10');
});
test('untouched starter upgrades while customised templates are preserved',async()=>{
 const {effectiveTemplate}=await import('../dist/server/index.js');
 const starter={company:'Your service company',title:'Service & maintenance job card',terms:'I confirm that the work described in this job card has been explained to me and completed to my satisfaction.',fields:[{id:'equipment',label:'Equipment / asset',type:'text',required:false},{id:'serial',label:'Serial / registration number',type:'text',required:false},{id:'inspection',label:'Next inspection',type:'date',required:false}]};
 assert.equal(effectiveTemplate(starter).layout,'zingaro-202601');assert.equal(effectiveTemplate({...starter,company:'My company'}).layout,undefined);
});

test('media archive searches references and stores with inclusive job dates and owner isolation',async()=>{
 let c=await (await request('cards','POST',{customer:'Archive client',date:'2026-12-16',status:'Draft',custom:{store_name:'Animal Kingdom'}})).json();
 const query='media/jobs?'+new URLSearchParams({q:'animal kingdom',from:'2026-12-16',to:'2026-12-16'});
 let result=await (await request(query)).json();assert.equal(result.cards.length,1);assert.equal(result.cards[0].id,c.id);
 assert.equal((await (await request('media/jobs?q='+c.number)).json()).cards[0].id,c.id);
 assert.equal((await (await request(query,'GET',null,'bob')).json()).cards.length,0);
 assert.equal((await (await request('media/jobs?from=2026-12-17')).json()).cards.length,0);
 assert.equal((await request('media/jobs?from=2026-12-17&to=2026-12-16')).status,400);
 assert.equal((await request('media/jobs?offset=-1')).status,400);
 for(let i=0;i<21;i++)await request('cards','POST',{customer:'Paging',date:'2026-12-16',status:'Draft'},'pager');
 const first=await (await request('media/jobs','GET',null,'pager')).json(),last=await (await request('media/jobs?offset=20','GET',null,'pager')).json();
 assert.equal(first.cards.length,20);assert.equal(first.hasMore,true);assert.equal(last.cards.length,1);assert.equal(last.hasMore,false);assert.ok(!first.cards.some(c=>c.id===last.cards[0].id));
});
test('attachment names identify the job and store and preserve distinct files',async()=>{
 const {mediaFilename}=await import('../shared/media.js');
 const c={number:'JC-2026-12345678',custom:{store_name:'Animal Kingdom / Pretoria'}};
 assert.equal(mediaFilename(c,{id:'abc',mime:'video/mp4'}),'JC-2026-12345678_Animal-Kingdom-Pretoria_abc.mp4');
 assert.notEqual(mediaFilename(c,{id:'abc',mime:'image/jpeg'}),mediaFilename(c,{id:'def',mime:'image/jpeg'}));
 assert.ok(!mediaFilename({...c,custom:{store_name:'../../<script>"'}},{id:'abc',mime:'image/png'}).includes('/'));
});
test('Supabase media queries remain owner scoped and paginate with escaped search text',async()=>{
 const original=globalThis.fetch,calls=[];globalThis.fetch=async url=>{calls.push(url);return new Response(JSON.stringify(url.endsWith('/auth/v1/user')?{id:'alice'}:Array.from({length:21},(_,i)=>({id:String(i),data:{number:'JC-'+i}}))));};
 try{
 const q='Store, "name"_%';const response=await app.fetch(new Request('https://test.local/api/media/jobs?'+new URLSearchParams({q,from:'2026-12-01',to:'2026-12-16',offset:'20'}),{headers:{Authorization:'Bearer test'}}),{});
 assert.equal(response.status,200);const result=await response.json();assert.equal(result.cards.length,20);assert.equal(result.hasMore,true);
 const query=new URL(calls[1],'https://supabase.test').searchParams;assert.equal(query.get('owner'),'eq.alice');assert.equal(query.get('offset'),'20');assert.equal(query.get('limit'),'21');assert.deepEqual(query.getAll('data->>date'),['gte.2026-12-01','lte.2026-12-16']);assert.ok(query.get('or').includes('data->custom->>store_name.ilike.'));assert.ok(query.get('or').includes('\\"name\\"\\_\\%'));
 }finally{globalThis.fetch=original;}
});
