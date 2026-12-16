export const supabaseConfig={url:process.env.SUPABASE_URL||'',key:process.env.SUPABASE_PUBLISHABLE_KEY||''};
export async function supabaseAPI(req){const u=new URL(req.url),p=u.pathname,auth=req.headers.get('authorization');if(!auth)return err('Sign in to your Supabase account.',401);const headers={apikey:supabaseConfig.key,Authorization:auth};async function call(path,opts={}){let r=await fetch(supabaseConfig.url+path,{...opts,headers:{...headers,'Content-Type':'application/json',...opts.headers}});if(!r.ok){let d=await r.json().catch(()=>({}));let message=d.message||d.error_description||d.error||'Supabase request failed';if(r.status===404||d.code==='PGRST205'||d.code==='42P01')message='Database setup is pending. Run supabase/setup.sql in your Supabase SQL Editor, then try again.';throw Error(message);}if(r.status===204)return null;return r.json();}
let identity=await fetch(supabaseConfig.url+'/auth/v1/user',{headers});if(!identity.ok)return err('Your Supabase session expired. Sign in again.',401);let user=await identity.json(),owner=user.id;
const rest=(table,query='',opts={})=>call('/rest/v1/fn_'+table+'?'+query,opts),post=(data)=>({method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(data)}),ownerQ='owner=eq.'+owner;
function convert(r){return {...r.data,id:r.id,revision:r.revision,signedAt:r.signed_at,createdAt:r.created_at,updatedAt:r.updated_at};}
async function template(){let rows=await rest('templates',ownerQ);return effectiveTemplate(rows[0]?.data);}
if(p==='/api/bootstrap'&&req.method==='GET'){let [t,c]=await Promise.all([template(),rest('cards',ownerQ+'&order=updated_at.desc&limit=2000')]);return json({user:user.email,template:t,cards:c.map(convert),backend:'supabase'});}
if(p==='/api/media/jobs'&&req.method==='GET'){
 const filter=mediaQuery(u.searchParams),query=new URLSearchParams({owner:'eq.'+owner,order:'data->>date.desc,id.desc',limit:'21',offset:String(filter.offset)});
 if(filter.from)query.append('data->>date','gte.'+filter.from);
 if(filter.to)query.append('data->>date','lte.'+filter.to);
 if(filter.q){const pattern='"%'+filter.q.replace(/[\\%_*]/g,'\\$&').replace(/"/g,'\\"')+'%"';query.set('or','('+['data->>number','data->custom->>store_name','data->>customer','data->>site','data->>summary','data->>technician'].map(key=>key+'.ilike.'+pattern).join(',')+')');}
 const rows=await rest('cards',query.toString());return json({cards:rows.slice(0,20).map(convert),hasMore:rows.length>20});
}
if(p==='/api/template'&&req.method==='PUT'){let t=validateTemplate(await readJSON(req));await rest('templates','on_conflict=owner',{...post({owner,data:t}),headers:{Prefer:'resolution=merge-duplicates,return=representation'}});return json(t);}
if(p==='/api/cards/bulk'&&req.method==='POST'){
 const raw=await readJSON(req),prepared=await prepareBulk(raw,await template(),owner);
 if(prepared.errors.length)return json({error:'Correct the highlighted rows before importing.',errors:prepared.errors},400);
 if(raw.preview===true)return json({valid:true,rows:prepared.rows.map(r=>({row:r.row,card:r.data}))});
 const inserted=await rest('cards','on_conflict=id',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify(prepared.rows.map(({id,owner,data})=>({id,owner,data})))});
 const created=new Set(inserted.map(r=>r.id)),ids=prepared.rows.map(r=>r.id).join(',');
 const saved=await rest('cards',ownerQ+'&id=in.('+ids+')');
 if(saved.length!==prepared.rows.length)throw Error('Import confirmation failed. Retry the same file to safely check its cards.');
 return json({results:prepared.rows.map(r=>({row:r.row,created:created.has(r.id),card:convert(saved.find(c=>c.id===r.id))}))});
}
if(p==='/api/cards'&&req.method==='POST'){let data=validateCard(await readJSON(req),await template()),id=uuid();data.number='JC-'+now().slice(0,4)+'-'+id.slice(0,8).toUpperCase();let r=await rest('cards','',post({id,owner,data}));return json(convert(r[0]),201);}
let m=p.match(/^\/api\/cards\/([a-f0-9-]+)(?:\/(sign|files))?$/);if(m){let id=m[1],action=m[2],rows=await rest('cards','id=eq.'+id+'&'+ownerQ),c=rows[0];if(!c)return err('Card not found',404);if(req.method==='GET'&&!action){let [files,events]=await Promise.all([rest('attachments','card_id=eq.'+id+'&'+ownerQ+'&order=created_at'),rest('audit','card_id=eq.'+id+'&'+ownerQ+'&order=created_at.desc')]);return json({...convert(c),files,events});}
if(c.signed_at)return err('Signed version is locked.',409);
if(req.method==='PUT'&&!action){let raw=await readJSON(req),data=validateCard(raw,c.data.template);data.number=c.data.number;let r=await rest('cards','id=eq.'+id+'&'+ownerQ+'&revision=eq.'+Number(raw.revision)+'&signed_at=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({data})});if(!r.length)return err('Card changed elsewhere. Close and reopen it.',409);return json(convert(r[0]));}
if(req.method==='POST'&&action==='sign'){let r=await readJSON(req);let c=await call('/rest/v1/rpc/fn_sign_card',post({p_id:id,p_revision:r.revision,p_name:r.name,p_image:r.image,p_consent:r.consent}));return json(convert(Array.isArray(c)?c[0]:c));}
if(req.method==='POST'&&action==='files'){const mime=req.headers.get('content-type')?.split(';')[0];if(!['image/jpeg','image/png','image/webp','video/mp4','video/webm','application/pdf'].includes(mime))return err('Unsupported file type.');if(Number(req.headers.get('content-length'))>52428800)return err('Maximum 50 MB per file.',413);let reader=req.body.getReader(),parts=[],length=0;for(;;){let {done,value}=await reader.read();if(done)break;length+=value.length;if(length>52428800){await reader.cancel();return err('Maximum 50 MB per file.',413);}parts.push(value);}let bytes=new Uint8Array(length),offset=0;for(let part of parts){bytes.set(part,offset);offset+=part.length;}if(!sniff(bytes,mime))return err('File type does not match its contents.');let fid=uuid(),key=owner+'/'+id+'/'+fid,name=mediaFilename(c.data,{id:fid,mime});await call('/storage/v1/object/fieldnote/'+key,{method:'POST',headers:{'Content-Type':mime},body:bytes});let a=await rest('attachments','',post({id:fid,card_id:id,owner,name,mime,size:length}));return json(a[0],201);}
}
const file=p.match(/^\/api\/files\/([a-f0-9-]+)(?:\/url)?$/);if(file&&req.method==='GET'){let a=(await rest('attachments','id=eq.'+file[1]+'&'+ownerQ))[0];if(!a)return err('File not found',404);let signed=await call('/storage/v1/object/sign/fieldnote/'+owner+'/'+a.card_id+'/'+a.id,{method:'POST',body:JSON.stringify({expiresIn:300})});return json({url:supabaseConfig.url+'/storage/v1'+signed.signedURL});}
return err('Not found',404);}
