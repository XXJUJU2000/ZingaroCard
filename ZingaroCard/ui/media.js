let mediaState={q:'',from:'',to:'',offset:0},mediaRequest=0;
function mediaTile(c,f){return `<div class="media-card">${f.mime.startsWith('image/')?`<img loading="lazy" src="${esc(f.url)}" alt="${esc(f.name)}">`:f.mime.startsWith('video/')?`<video controls preload="metadata" src="${esc(f.url)}"></video>`:'<p class="subtle">PDF document</p>'}<div class="media-info"><strong>${esc(mediaFilename(c,f))}</strong><small>${(f.size/1048576).toFixed(1)} MB · Uploaded ${date(f.created_at)}</small><button type="button" class="btn" data-download="${esc(f.id)}">Download</button></div></div>`;}
async function fileURL(f){return backend==='preview'?'/api/files/'+f.id+'?preview=1':(await api('files/'+f.id+'/url')).url;}
function bindMediaDownloads(container,c){container.querySelectorAll('[data-download]').forEach(button=>button.onclick=async()=>{
 const f=c.files.find(file=>file.id===button.dataset.download);button.disabled=true;button.textContent='Downloading…';
 try{const response=await fetch(await fileURL(f));if(!response.ok)throw Error('Download failed. Please try again.');const blob=await response.blob();const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=mediaFilename(c,f);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 catch(e){toast(e.message);}finally{button.disabled=false;button.textContent='Download';}
 });}
function renderMedia(){
 $('#content').innerHTML=`<div class="title-row"><div><h1>Job media</h1><p>Find photos, videos and documents by job reference, store or job date.</p></div></div><div class="panel"><form id="media-filters" class="filters"><label class="search">SEARCH<input name="q" type="search" placeholder="Job reference, store, customer or team…" value="${esc(mediaState.q)}"></label><label>JOB DATE FROM<input name="from" type="date" value="${esc(mediaState.from)}"></label><label>JOB DATE TO<input name="to" type="date" value="${esc(mediaState.to)}"></label><button class="btn primary">Search</button><button type="button" class="btn" id="media-reset">Reset</button></form></div><div id="media-results" aria-live="polite"></div>`;
 $('#media-filters').onsubmit=e=>{e.preventDefault();mediaState={...Object.fromEntries(new FormData(e.target)),offset:0};loadMediaJobs();};
 $('#media-reset').onclick=()=>{mediaState={q:'',from:'',to:'',offset:0};renderMedia();};loadMediaJobs();
}
async function loadMediaJobs(){
 const request=++mediaRequest,target=$('#media-results');target.innerHTML='<p>Loading jobs…</p>';
 try{const params=new URLSearchParams(mediaState);mediaQuery(params);const result=await api('media/jobs?'+params);if(request!==mediaRequest||!target.isConnected)return;
 target.innerHTML=result.cards.map(c=>`<section class="panel section media-job"><div class="media-job-heading"><div><h2>${esc(c.number)}</h2><strong>${esc(c.custom?.store_name||c.customer)}</strong><p>${esc(c.site)} · ${date(c.date)} · ${esc(c.technician||'Unassigned')}</p></div><div class="actions"><button class="btn" data-open="${esc(c.id)}">Open job sheet</button><button class="btn primary" data-media-job="${esc(c.id)}" aria-expanded="false">View files</button></div></div><div class="media-job-files" hidden></div></section>`).join('')||'<div class="panel empty"><h2>No matching jobs</h2><p>Try another reference, store or date range.</p></div>';
 target.insertAdjacentHTML('beforeend',`<div class="actions"><button class="btn" id="media-previous" ${mediaState.offset===0?'disabled':''}>Previous</button><span>Page ${Math.floor(mediaState.offset/20)+1}</span><button class="btn" id="media-next" ${!result.hasMore?'disabled':''}>Next</button></div>`);
 bindCommon();$('#media-previous').onclick=()=>{mediaState.offset=Math.max(0,mediaState.offset-20);loadMediaJobs();};$('#media-next').onclick=()=>{mediaState.offset+=20;loadMediaJobs();};
 target.querySelectorAll('[data-media-job]').forEach(button=>button.onclick=async()=>{
 const area=button.closest('.media-job').querySelector('.media-job-files');
 if(!area.hidden){area.hidden=true;area.innerHTML='';button.textContent='View files';button.setAttribute('aria-expanded','false');return;}
 button.disabled=true;button.textContent='Loading…';
 try{const c=await api('cards/'+button.dataset.mediaJob);await Promise.all(c.files.map(async f=>{f.url=await fileURL(f);}));area.innerHTML=c.files.length?`<div class="media-grid">${c.files.map(f=>mediaTile(c,f)).join('')}</div>`:'<p>No files attached to this job yet. Open the job sheet to attach photos and video before signing.</p>';area.hidden=false;bindMediaDownloads(area,c);button.textContent='Hide files';button.setAttribute('aria-expanded','true');}
 catch(e){toast(e.message);button.textContent='View files';}finally{button.disabled=false;}
 });
 }catch(e){if(request===mediaRequest&&target.isConnected)target.innerHTML=`<div class="error">${esc(e.message)}</div><button class="btn" id="media-retry">Try again</button>`;$('#media-retry')?.addEventListener('click',loadMediaJobs);}
}
