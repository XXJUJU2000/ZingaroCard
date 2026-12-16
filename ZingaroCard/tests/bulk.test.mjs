import test from 'node:test';
import assert from 'node:assert/strict';
import app,{defaultTemplate} from '../dist/server/index.js';
import {makeEnv} from './helpers.mjs';
import {bulkColumns,bulkCSVRows,parseBulkCSV,csvEncode} from '../shared/bulk.js';
const env=makeEnv(),key='a'.repeat(64),valid={customer:'Client',date:'2026-12-16',status:'Draft',custom:{store_name:'Store'},items:[{description:'Display',qty:2,rate:0}]};
const request=async(body,owner='bulk-owner')=>app.fetch(new Request('https://test.local/api/cards/bulk',{method:'POST',headers:{'oai-authenticated-user-id':owner,'X-Backend':'preview',Origin:'https://test.local','Content-Type':'application/json'},body:JSON.stringify(body)}),env);
const count=owner=>env.sqlite.prepare('SELECT count(*) n FROM cards WHERE owner=?').get(owner).n;
test('CSV handles UTF-8 BOM, quoted commas/newlines, escaped quotes and regional separators',()=>{
 const source='\ufeffClient name,Job date,Store name,Unitary description 1,Quantity 1,Team comments / work completed\r\n"H&A, Retail",2026-12-16,Animal Kingdom,"Stand ""A""",2,"Installed\nChecked"\r\n';
 const rows=bulkCSVRows(source,defaultTemplate);assert.equal(rows[0].card.customer,'H&A, Retail');assert.equal(rows[0].card.items[0].description,'Stand "A"');assert.equal(rows[0].card.work,'Installed\nChecked');assert.deepEqual(rows[0].errors,[]);
 assert.equal(bulkCSVRows('Client name;Job date\nExample;2026-12-16',defaultTemplate)[0].card.customer,'Example');
 assert.equal(bulkCSVRows('Client name\tJob date\nExample\t2026-12-16',defaultTemplate)[0].card.customer,'Example');
 assert.throws(()=>parseBulkCSV('Client,date\n"Unclosed,2026-12-16'),/unclosed/);
});
test('CSV detects invalid rows, duplicate jobs/headers, unknown columns and impossible dates',()=>{
 const rows=bulkCSVRows('Client name,Job date,Quantity 1\n,16/12/2026,-3\nA,2026-02-30,\nB,2026-12-16,\nB,2026-12-16,',defaultTemplate);
 assert.ok(rows[0].errors.length>=3);assert.match(rows[1].errors.join(' '),/valid job date/);assert.match(rows[3].errors.join(' '),/Identical to row 4/);
 assert.throws(()=>bulkCSVRows('Client name,customer,Job date\nA,B,2026-12-16',defaultTemplate),/duplicate column/);
 assert.throws(()=>bulkCSVRows('Client name,Unknown,Job date\nA,B,2026-12-16',defaultTemplate),/Unknown column/);
 assert.equal(bulkCSVRows('Client name,Job date\n\nA,2026-12-16',defaultTemplate)[0].row,3);
 assert.throws(()=>bulkCSVRows('Client name,Job date\n'+Array.from({length:201},(_,i)=>`A${i},2026-12-16`).join('\n'),defaultTemplate),/200/);
});
test('downloaded template supports custom fields and reports neutralise spreadsheet formulas',()=>{
 const t={...defaultTemplate,fields:[...defaultTemplate.fields,{id:'order',label:'Order number',required:true}]};
 const columns=bulkColumns(t),header=columns.map(c=>c.label),data=columns.map(c=>({customer:'A',date:'2026-12-16',custom_order:'PO-123',description_1:'Display',qty_1:'4'})[c.key]||'');
 const rows=bulkCSVRows(csvEncode([header,data]),t);assert.deepEqual(rows[0].errors,[]);assert.equal(rows[0].card.custom.order,'PO-123');
 assert.ok(csvEncode([['=HYPERLINK("bad")']]).includes("'=HYPERLINK"));
});
test('preview creates nothing, imports issue references, retries preserve edits and account isolation',async()=>{
 const body={batchKey:key,rows:[{row:2,card:valid},{row:3,card:{...valid,customer:'Second'}}]};
 const preview=await request({...body,preview:true});assert.equal(preview.status,200);assert.equal(count('bulk-owner'),0);
 let response=await request(body),data=await response.json();assert.equal(response.status,200);assert.equal(data.results.length,2);assert.ok(data.results.every(r=>r.created));assert.notEqual(data.results[0].card.id,data.results[1].card.id);assert.match(data.results[0].card.number,/^JC-/);assert.equal(count('bulk-owner'),2);
 const first=data.results[0].card;env.sqlite.prepare('UPDATE cards SET data=? WHERE id=?').run(JSON.stringify({...first,customer:'Edited later'}),first.id);
 env.sqlite.prepare('UPDATE cards SET signed_at=? WHERE id=?').run('2026-12-16T12:00:00Z',first.id);
 const again=await (await request(body)).json();assert.ok(again.results.every(r=>!r.created));assert.equal(again.results[0].card.customer,'Edited later');assert.equal(again.results[0].card.signedAt,'2026-12-16T12:00:00Z');assert.equal(count('bulk-owner'),2);
 const other=await (await request(body,'other-owner')).json();assert.ok(other.results.every(r=>r.created));assert.notEqual(other.results[0].card.id,first.id);
});
test('one invalid row rejects the whole chunk, while oversized batches and non-drafts fail',async()=>{
 let r=await request({batchKey:'b'.repeat(64),rows:[{row:2,card:valid},{row:3,card:{...valid,customer:''}}]},'invalid-owner');assert.equal(r.status,400);assert.equal((await r.json()).errors[0].row,3);assert.equal(count('invalid-owner'),0);
 r=await request({batchKey:key,rows:[{row:2,card:{...valid,status:'Completed'}}]});assert.equal(r.status,400);
 r=await request({batchKey:key,rows:Array.from({length:26},(_,i)=>({row:i+2,card:valid}))});assert.equal(r.status,400);
});
test('Supabase import scopes identities and uses insert-ignore so retries cannot overwrite',async()=>{
 const original=globalThis.fetch;let saved=[],posts=0;
 globalThis.fetch=async(url,options={})=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'supabase-owner'});
  if(url.includes('fn_templates'))return Response.json([]);
  if(options.method==='POST'){
   assert.ok(url.includes('on_conflict=id'));assert.equal(options.headers.Prefer,'resolution=ignore-duplicates,return=representation');const records=JSON.parse(options.body);assert.ok(records.every(r=>r.owner==='supabase-owner'));posts++;const fresh=records.filter(r=>!saved.some(s=>s.id===r.id)).map(r=>({...r,revision:1}));saved.push(...fresh);return Response.json(fresh);
  }
  assert.ok(url.includes('owner=eq.supabase-owner'));return Response.json(saved);
 };
 try{
  const call=preview=>app.fetch(new Request('https://test.local/api/cards/bulk',{method:'POST',headers:{Origin:'https://test.local',Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify({batchKey:key,preview,rows:[{row:2,card:valid}]})}),{});
  assert.equal((await call(true)).status,200);assert.equal(posts,0);assert.equal((await (await call(false)).json()).results[0].created,true);assert.equal((await (await call(false)).json()).results[0].created,false);assert.equal(saved.length,1);
 }finally{globalThis.fetch=original;}
});

test('direct entry validates jobs without changing phone numbers, commas or line breaks',async()=>{
 const {bulkDirectRows}=await import('../shared/bulk.js');
 const drafts=[{customer:'H&A, Retail',date:'2026-12-16',custom_store_name:'Store One',custom_contact_number:'+27831234567',description_1:'Display "A"',qty_1:'2',work:'Installed\nChecked'},{customer:'H&A, Retail',date:'2026-12-16',custom_store_name:'Store Two'}];
 const rows=bulkDirectRows(drafts,defaultTemplate);assert.equal(rows.length,2);assert.deepEqual(rows[0].errors,[]);assert.equal(rows[0].card.custom.contact_number,'+27831234567');assert.equal(rows[0].card.items[0].description,'Display "A"');assert.equal(rows[0].card.work,'Installed\nChecked');
 const duplicated=bulkDirectRows([drafts[0],drafts[0]],defaultTemplate);assert.match(duplicated[1].errors[0],/Identical to job 1/);
 assert.match(bulkDirectRows([{customer:'',date:'2026-02-30'}],defaultTemplate)[0].errors.join(' '),/Client name is required/);
 assert.throws(()=>bulkDirectRows([],defaultTemplate),/between 1 and 200/);
});
