let bulkState={filename:'',rows:[],batchKey:'',validated:false,working:false,message:'',error:''};
const bulkAccount=()=>backend==='preview'?'preview':session?.user?.id||'';
function renderBulk(){
 ensureBulkEntry();
 const b=bulkState,direct=bulkMode==='direct',invalid=b.rows.filter(r=>r.errors.length).length,done=b.rows.filter(r=>r.result).length,pending=b.rows.length-done;
 $('#content').innerHTML=`<div class="title-row"><div><h1>Bulk jobs</h1><p>Enter multiple jobs here and create their cards together.</p></div></div><div class="panel"><div class="tabs"><button data-bulk-mode="direct" class="${direct?'selected':''}" ${b.working?'disabled':''}>Enter jobs here</button><button data-bulk-mode="csv" class="${!direct?'selected':''}" ${b.working?'disabled':''}>Upload CSV</button></div></div>${direct?bulkEntryHTML():`<div class="panel section"><h2>1. Fill in the spreadsheet</h2><p>Open the template in Excel or Google Sheets. Keep the headings and enter one job per row. Client name and job date are required. Format the job date column as Text, enter <strong>YYYY-MM-DD</strong> dates and save as <strong>CSV UTF-8</strong>. Up to three unitary descriptions and quantities can be included for each job.</p><p class="subtle">Every card starts as a draft using your current card template, with its own job reference. Attach photos and videos, capture signatures and complete each job after importing. Custom required fields still apply.</p><h2>2. Upload and review</h2><label class="dropzone">Choose CSV spreadsheet<input id="bulk-file" type="file" accept=".csv,text/csv" ${b.working?'disabled':''}></label><p class="subtle">Maximum 2 MB and 200 jobs per file. Re-uploading the original unchanged CSV safely resumes that import. A changed spreadsheet is treated as a new import, so it may create new cards.</p></div><button class="btn" id="bulk-template">Download CSV template</button>`}<div id="bulk-status" role="status" aria-live="polite">${b.error?`<p class="error">${esc(b.error)}</p>`:''}${b.message?`<p class="notice">${esc(b.message)}</p>`:''}${b.storageWarning?`<p class="notice">${esc(b.storageWarning)}</p>`:''}</div><div id="bulk-preview">${b.rows.length?`<div class="panel section"><div class="title-row"><div><h2>Review and create job cards</h2><p>${esc(b.filename)} · ${b.rows.length} rows · ${invalid} with errors · ${done} confirmed</p></div><div class="actions"><button class="btn primary" id="bulk-import" ${b.working||!b.validated||invalid||!pending?'disabled':''}>${done?'Retry / create remaining '+pending:'Create '+pending+' draft job cards'}</button><button class="btn" id="bulk-report">Download import report</button></div></div><p class="subtle">${invalid?(direct?'Correct the marked jobs above, then select Review jobs again. Nothing has been created.':'Correct the marked rows in your spreadsheet and upload it again. Nothing has been created.'):'Review the details below before creating the cards. Existing cards are never overwritten.'}</p><div class="table-wrap"><table><thead><tr><th>Row</th><th>Client / store</th><th>Job date / team</th><th>Requested work</th><th>Result</th></tr></thead><tbody>${b.rows.map(r=>`<tr><td>${direct?r.row-1:r.row}</td><td><strong>${esc(r.card.customer)}</strong><small>${esc(r.card.custom.store_name||r.card.site)}</small><details><summary>All job details</summary><dl class="bulk-details">${bulkColumns(state.template).filter(c=>!c.key.startsWith('description_')&&!c.key.startsWith('qty_')).map(c=>{const value=c.key.startsWith('custom_')?r.card.custom[c.key.slice(7)]:r.card[c.key];return value?`<dt>${esc(c.label)}</dt><dd>${esc(value)}</dd>`:'';}).join('')}</dl></details></td><td>${esc(r.card.date)}<small>${esc(r.card.technician||'Unassigned')}</small></td><td>${r.card.items.map(i=>`${esc(i.qty)} × ${esc(i.description)}`).join('<br>')||'—'}<small>${esc(r.card.problem||r.card.summary)}</small></td><td>${r.errors.length?`<span class="bulk-row-error">${r.errors.map(esc).join('<br>')}</span>`:r.result?`<span class="badge done">${r.result.created?'Created':'Already imported'}</span><br><button class="job-link" data-open="${esc(r.result.card.id)}">${esc(r.result.card.number)}</button>`:`<span class="badge ${b.validated?'assigned':''}">${b.validated?'Ready':'Checking'}</span>`}</td></tr>`).join('')}</tbody></table></div></div>`:''}</div>`;
 document.querySelectorAll('[data-bulk-mode]').forEach(button=>button.onclick=()=>switchBulkMode(button.dataset.bulkMode));
 if(direct)bindBulkEntry();
 $('#bulk-template')?.addEventListener('click',()=>download('ZingaroCard-Bulk-Jobs-Template.csv',csvEncode([bulkColumns(state.template).map(c=>c.label)]),'text/csv;charset=utf-8'));
 $('#bulk-file')?.addEventListener('change',previewBulk);$('#bulk-import')?.addEventListener('click',importBulk);$('#bulk-report')?.addEventListener('click',bulkReport);bindCommon();
}
function refreshBulk(){if(state.page==='bulk'&&$('#bulk-status'))renderBulk();}
async function previewBulk(event){
 const file=event.target.files[0];if(!file||bulkState.working)return;
 bulkState={source:'csv',filename:file.name,rows:[],batchKey:'',validated:false,working:true,message:'Reading and checking your spreadsheet…',error:'',account:bulkAccount()};refreshBulk();
 try{
  if(!/\.csv$/i.test(file.name))throw Error('Save the spreadsheet as CSV UTF-8 before uploading.');if(file.size>2*1024*1024)throw Error('The CSV is too large. Use a file smaller than 2 MB.');
  bulkState.rows=bulkCSVRows(await file.text(),state.template);
  await validateBulkPreview();
 }catch(e){bulkState.error=e.message;bulkState.message='';}finally{bulkState.working=false;refreshBulk();}
}
async function validateBulkPreview(seed=''){
 const invalid=bulkState.rows.filter(r=>r.errors.length).length;if(invalid)throw Error(invalid+' row(s) need correction. Nothing has been created.');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(seed?{seed,rows:bulkState.rows.map(r=>({row:r.row,card:r.card}))}:bulkState.rows.map(r=>({row:r.row,card:r.card})))));bulkState.batchKey=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
  for(let i=0;i<bulkState.rows.length;i+=10){
   if(bulkAccount()!==bulkState.account)throw Error('Your account changed. Sign in to the correct account and review the jobs again.');
   try{await api('cards/bulk',{method:'POST',body:JSON.stringify({batchKey:bulkState.batchKey,preview:true,rows:bulkState.rows.slice(i,i+10).map(({row,card})=>({row,card}))})});}
   catch(e){if(!e.details)throw e;for(const detail of e.details){bulkState.rows.find(r=>r.row===detail.row)?.errors.push(detail.message);}}
  }
  if(bulkState.rows.some(r=>r.errors.length))throw Error('Correct the highlighted rows and review them again. Nothing has been created.');
  bulkState.validated=true;bulkState.message='Preview ready. No cards have been created yet.';
}
async function importBulk(){
 const b=bulkState;if(b.working||!b.validated||b.rows.some(r=>r.errors.length))return;b.working=true;b.started=true;b.error='';persistBulkEntry();
 const pending=b.rows.filter(r=>!r.result);
 try{
  for(let i=0;i<pending.length;i+=10){
   if(bulkAccount()!==b.account)throw Error('Your account changed. Return to the correct account to resume this batch.');
   b.message=`Creating jobs… ${b.rows.filter(r=>r.result).length} of ${b.rows.length} confirmed. Keep this tab open.`;refreshBulk();
   const result=await api('cards/bulk',{method:'POST',body:JSON.stringify({batchKey:b.batchKey,rows:pending.slice(i,i+10).map(({row,card})=>({row,card}))})});
   for(const saved of result.results){b.rows.find(r=>r.row===saved.row).result=saved;state.cards=state.cards.filter(c=>c.id!==saved.card.id);state.cards.unshift(saved.card);}
   $('#nav-count').textContent=state.cards.length;persistBulkEntry();
  }
  const created=b.rows.filter(r=>r.result?.created).length;b.message=`Import complete: ${created} created, ${b.rows.length-created} already imported. Open a job below or find it under Job cards.`;
 }catch(e){b.error=e.message+(bulkMode==='direct'?' Confirmed rows are kept. Retry the remaining jobs below.':' Confirmed rows are kept. Retry here, or upload the original unchanged CSV to safely resume.');b.message=`${b.rows.filter(r=>r.result).length} of ${b.rows.length} rows confirmed.`;}
 finally{b.working=false;persistBulkEntry();refreshBulk();}
}
function bulkReport(){download('ZingaroCard-Bulk-Import-Report.csv',csvEncode([[bulkMode==='direct'?'Job':'CSV row','Client','Store','Job date','Result','Job reference','Errors'],...bulkState.rows.map(r=>[bulkMode==='direct'?r.row-1:r.row,r.card.customer,r.card.custom.store_name,r.card.date,r.result?(r.result.created?'Created':'Already imported'):r.errors.length?'Invalid':'Not imported',r.result?.card.number||'',r.errors.join('; ')])]),'text/csv;charset=utf-8');}
window.addEventListener('beforeunload',event=>{if(bulkState.working){event.preventDefault();event.returnValue='';}});
