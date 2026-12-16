let bulkMode='direct',bulkOwner=null,bulkSavedModes={},bulkDraft=null;
const emptyBulk=()=>({filename:'',rows:[],batchKey:'',validated:false,working:false,started:false,message:'',error:''});
function newBulkEntry(){return {date:today(),priority:'Normal',...(state.template.fields.some(f=>f.id==='region')?{custom_region:'GAUTENG'}:{})};}
function ensureBulkEntry(){
 const owner=bulkAccount();if(bulkOwner===owner&&bulkDraft)return;
 bulkOwner=owner;bulkMode='direct';bulkSavedModes={};bulkState=emptyBulk();bulkDraft={id:crypto.randomUUID(),rows:[newBulkEntry()]};
 try{const saved=JSON.parse(sessionStorage.getItem('zingaro-bulk-entry-'+owner)||'null');if(saved?.draft?.rows?.length&&saved.draft.rows.length<=200){bulkDraft=saved.draft;bulkState={...emptyBulk(),...saved.batch,working:false};if(bulkState.started&&!bulkState.rows.every(r=>r.result))bulkState.message='Your batch has been restored. Retry the remaining jobs to confirm what was saved.';}}catch{}
}
function persistBulkEntry(){
 if(bulkMode!=='direct'||!bulkDraft)return;
 try{sessionStorage.setItem('zingaro-bulk-entry-'+bulkOwner,JSON.stringify({draft:bulkDraft,batch:{...bulkState,working:false}}));}
 catch{bulkState.storageWarning='This browser could not keep a draft copy. Keep this tab open until the batch finishes.';}
}
function switchBulkMode(mode){if(bulkState.working)return;persistBulkEntry();bulkSavedModes[bulkMode]=bulkState;bulkMode=mode;bulkState=bulkSavedModes[mode]||emptyBulk();renderBulk();}
function directEntryField(column,index){
 const value=bulkDraft.rows[index][column.key]??'',custom=column.key.startsWith('custom_')?state.template.fields.find(f=>f.id===column.key.slice(7)):null;
 const required=['customer','date'].includes(column.key)||custom?.required;
 const type=column.key==='date'?'date':column.key.startsWith('qty_')?'number':custom?.type||(['work','problem'].includes(column.key)?'textarea':'text');
 const attrs=`data-entry="${index}" data-entry-key="${esc(column.key)}" aria-label="Job ${index+1}: ${esc(column.label)}" ${required?'required':''}`;
 let input=column.key==='priority'?`<select ${attrs}>${['Normal','High','Urgent'].map(v=>`<option ${v===value?'selected':''}>${v}</option>`).join('')}</select>`:type==='textarea'?`<textarea ${attrs} maxlength="${custom?'2000':'5000'}">${esc(value)}</textarea>`:`<input ${attrs} type="${type}" ${type==='number'?'min="0" step="any"':''} value="${esc(value)}">`;
 return `<label class="field">${esc(column.label.replace(' (YYYY-MM-DD)',''))}${required?' *':''}${input}</label>`;
}
function bulkEntryHTML(){
 const locked=bulkState.working||bulkState.started,columns=bulkColumns(state.template),main=['customer','summary','custom_store_name','site','date','technician','description_1','qty_1'];
 return `<section class="panel section"><div class="title-row"><div><h2>Enter your jobs</h2><p>Add a row for each store or job. Duplicate a row to reuse its details, then change the store or work.</p></div><strong>${bulkDraft.rows.length} / 200 jobs</strong></div><p class="subtle">Each job gets its own reference and starts as a draft. Add media and signatures to the individual job cards later. Your entries are kept in this browser tab while you are signed in.</p><form id="bulk-entry-form" novalidate><fieldset class="bulk-entry-fieldset" ${locked?'disabled':''}><div id="bulk-entry-rows">${bulkDraft.rows.map((draft,i)=>{
 const row=bulkState.rows.find(r=>r.row===i+2);
 return `<section class="bulk-entry-row" data-entry-row="${i}"><div class="bulk-entry-heading"><h3>Job ${i+1}</h3><div class="actions"><button type="button" class="btn" data-entry-copy="${i}" ${bulkDraft.rows.length>=200?'disabled':''}>Duplicate row</button><button type="button" class="btn ghost" data-entry-remove="${i}" ${bulkDraft.rows.length===1?'disabled':''}>Remove</button></div></div><div class="bulk-entry-grid">${main.map(key=>columns.find(c=>c.key===key)).filter(Boolean).map(c=>directEntryField(c,i)).join('')}</div><details class="bulk-entry-more" ${row?.errors.length?'open':''}><summary>Contact, extra units, comments and other details</summary><div class="bulk-entry-grid">${columns.filter(c=>!main.includes(c.key)).map(c=>directEntryField(c,i)).join('')}</div></details>${row?.errors.length?`<p class="error">${row.errors.map(esc).join('<br>')}</p>`:''}</section>`;}).join('')}</div><button type="button" id="bulk-add-row" class="btn" ${bulkDraft.rows.length>=200?'disabled':''}>＋ Add job row</button></fieldset><div class="actions bulk-entry-actions">${bulkState.started?'<span class="subtle">These entries are locked to keep retries safe. Use the results below to open your cards.</span>':'<button class="btn primary" type="submit" id="bulk-review" '+(bulkState.working?'disabled':'')+'>Review jobs</button>'}${bulkState.started&&bulkState.rows.every(r=>r.result)?'<button type="button" class="btn primary" id="bulk-new-batch">Start a new batch</button>':''}</div></form></section>`;
}
function invalidateBulkEntry(){bulkState={...emptyBulk(),account:bulkAccount()};persistBulkEntry();const preview=$('#bulk-preview');if(preview)preview.innerHTML='';const status=$('#bulk-status');if(status)status.innerHTML='';}
function bindBulkEntry(){
 $('#bulk-entry-form').onsubmit=event=>{event.preventDefault();previewDirectBulk();};
 document.querySelectorAll('[data-entry]').forEach(input=>input.oninput=()=>{bulkDraft.rows[Number(input.dataset.entry)][input.dataset.entryKey]=input.value;invalidateBulkEntry();});
 $('#bulk-add-row').onclick=()=>{if(bulkDraft.rows.length>=200)return;bulkDraft.rows.push(newBulkEntry());invalidateBulkEntry();renderBulk();document.querySelector('[data-entry-row]:last-child input')?.focus();};
 document.querySelectorAll('[data-entry-copy]').forEach(button=>button.onclick=()=>{if(bulkDraft.rows.length>=200)return;const i=Number(button.dataset.entryCopy);bulkDraft.rows.splice(i+1,0,{...bulkDraft.rows[i]});invalidateBulkEntry();renderBulk();document.querySelector(`[data-entry-row="${i+1}"] input`)?.focus();});
 document.querySelectorAll('[data-entry-remove]').forEach(button=>button.onclick=()=>{if(bulkDraft.rows.length<=1)return;bulkDraft.rows.splice(Number(button.dataset.entryRemove),1);invalidateBulkEntry();renderBulk();});
 $('#bulk-new-batch')?.addEventListener('click',()=>{bulkDraft={id:crypto.randomUUID(),rows:[newBulkEntry()]};bulkState=emptyBulk();persistBulkEntry();renderBulk();});
}
async function previewDirectBulk(){
 if(bulkState.working||bulkState.started)return;
 bulkState={...emptyBulk(),source:'direct',filename:'Jobs entered on the website',working:true,message:'Checking your jobs…',account:bulkAccount()};refreshBulk();
 try{bulkState.rows=bulkDirectRows(bulkDraft.rows,state.template);await validateBulkPreview(bulkDraft.id);}
 catch(e){bulkState.error=e.message;bulkState.message='';}
 finally{bulkState.working=false;persistBulkEntry();refreshBulk();$('#bulk-status')?.scrollIntoView?.({block:'nearest'});}
}
