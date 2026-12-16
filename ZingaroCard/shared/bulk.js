export function bulkColumns(template) {
 return [
  ['Client name','customer'],['Project name','summary'],['Contact person','contact'],['Store address','site'],['Job date (YYYY-MM-DD)','date'],['Team name','technician'],
  ...template.fields.map(f=>[f.label,'custom_'+f.id]),
  ...Array.from({length:3},(_,i)=>[['Unitary description '+(i+1),'description_'+(i+1)],['Quantity '+(i+1),'qty_'+(i+1)]]).flat(),
  ['Team comments / work completed','work'],...(template.layout==='zingaro-202601'?[]:[['Requested work / instructions','problem']]),['Priority','priority']
 ].map(([label,key])=>({label,key}));
}
export function csvEncode(rows) {
 return '\ufeff'+rows.map(row=>row.map(value=>'"'+String(value??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n');
}
export function parseBulkCSV(input) {
 let text=String(input).replace(/^\ufeff/,''),first='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"')quoted=!quoted;if((ch==='\n'||ch==='\r')&&!quoted)break;first+=ch;}
 const count=delimiter=>{let n=0,q=false;for(const ch of first){if(ch==='"')q=!q;else if(ch===delimiter&&!q)n++;}return n;};
 const delimiter=[',',';','\t'].sort((a,b)=>count(b)-count(a))[0];
 let rows=[],row=[],cell='',inQuote=false,closed=false,record=0;
 const addCell=()=>{row.push(cell);cell='';closed=false;};
 const addRow=()=>{addCell();Object.defineProperty(row,'csvRow',{value:++record});if(row.some(value=>value.trim()))rows.push(row);row=[];if(rows.length>201)throw Error('Use no more than 200 job rows per file.');};
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(inQuote){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{inQuote=false;closed=true;}}else cell+=ch;continue;}
  if(ch===delimiter){addCell();continue;}
  if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;addRow();continue;}
  if(ch==='"'){if(cell||closed)throw Error('Invalid CSV quotes. Save the spreadsheet as CSV and try again.');inQuote=true;continue;}
  if(closed){if(ch===' '||ch==='\t')continue;throw Error('Unexpected text after a quoted CSV value.');}
  cell+=ch;
 }
 if(inQuote)throw Error('A CSV value has an unclosed quote.');
 if(cell||row.length||closed)addRow();
 if(rows.length<2)throw Error('Add at least one job row below the column headings.');
 return rows;
}
export function bulkCSVRows(input,template) {
 const table=parseBulkCSV(input),columns=bulkColumns(template),normal=value=>String(value).trim().toLowerCase().replace(/[\s_-]+/g,' '),lookup=new Map();
 for(const c of columns){lookup.set(normal(c.key),c.key);if(!lookup.has(normal(c.label)))lookup.set(normal(c.label),c.key);}
 for(const [alias,key] of [['date','date'],['job date','date'],['customer','customer'],['client','customer'],['store name','custom_store_name'],['description','description_1'],['quantity','qty_1'],['team','technician']])if(!lookup.has(alias))lookup.set(alias,key);
 const headers=table.shift().map(h=>{const key=lookup.get(normal(h));if(!key)throw Error('Unknown column: '+h+'. Use the downloaded template headings.');return key;});
 if(new Set(headers).size!==headers.length)throw Error('There are duplicate column headings. Each column must appear once.');
 for(const required of ['customer','date'])if(!headers.includes(required))throw Error('Missing column: '+columns.find(c=>c.key===required).label);
 return validateBulkValues(table.map((values,index)=>({row:values.csvRow||index+2,errors:values.length!==headers.length?['Column count does not match the header.']:[],data:Object.fromEntries(headers.map((key,i)=>[key,(values[i]||'').trim()]))})),template);
}
export function bulkDirectRows(drafts,template) {
 if(!Array.isArray(drafts)||!drafts.length||drafts.length>200)throw Error('Enter between 1 and 200 jobs.');
 return validateBulkValues(drafts.map((draft,index)=>({row:index+2,errors:[],data:Object.fromEntries(bulkColumns(template).map(c=>[c.key,String(draft[c.key]??'').trim()]))})),template).map(r=>({...r,errors:r.errors.map(error=>error.replace(/Identical to row (\d+)/,(_,n)=>'Identical to job '+(Number(n)-1)))}));
}
function validateBulkValues(entries,template) {
 const seen=new Map();
 return entries.map(({row,errors,data})=>{
  const card={customer:data.customer||'',summary:data.summary||'',contact:data.contact||'',site:data.site||'',date:data.date||'',technician:data.technician||'',status:'Draft',priority:data.priority||'Normal',work:data.work||'',problem:data.problem||'',custom:{},items:[]};
  if(!card.customer)errors.push('Client name is required.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(card.date)||!Number.isFinite(Date.parse(card.date))||(Number.isFinite(Date.parse(card.date))&&new Date(card.date).toISOString().slice(0,10)!==card.date))errors.push('Use a valid job date in YYYY-MM-DD format.');
  const priority=['Normal','High','Urgent'].find(v=>v.toLowerCase()===card.priority.toLowerCase());if(!priority)errors.push('Priority must be Normal, High or Urgent.');else card.priority=priority;
  for(const f of template.fields){const value=data['custom_'+f.id]||'';card.custom[f.id]=value;if(f.required&&!value)errors.push(f.label+' is required.');if(value.length>2000)errors.push(f.label+' exceeds 2,000 characters.');}
  for(let i=1;i<=3;i++){
   const description=data['description_'+i]||'',raw=data['qty_'+i]||'';if(!description&&!raw)continue;
   const qty=raw===''?1:Number(raw);if(!description)errors.push('Unitary description '+i+' is required when a quantity is supplied.');if(!Number.isFinite(qty)||qty<0||qty>1000000)errors.push('Check quantity '+i+'.');if(description.length>300)errors.push('Unitary description '+i+' exceeds 300 characters.');card.items.push({description,qty,rate:0});
  }
  for(const key of ['customer','summary','contact','site','technician'])if(card[key].length>300)errors.push(key+' exceeds 300 characters.');
  for(const key of ['work','problem'])if(card[key].length>5000)errors.push(key+' exceeds 5,000 characters.');
  const fingerprint=JSON.stringify(card);if(seen.has(fingerprint))errors.push('Identical to row '+seen.get(fingerprint)+'. Remove the duplicate or change its job details.');else seen.set(fingerprint,row);
  return {row,card,errors};
 });
}
