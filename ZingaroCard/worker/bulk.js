export async function prepareBulk(raw,template,owner) {
 if(!raw||!(/^[a-f0-9]{64}$/).test(raw.batchKey)||!Array.isArray(raw.rows)||!raw.rows.length||raw.rows.length>25)throw Error('Invalid import batch. Preview the CSV again.');
 const seen=new Set(),errors=[],rows=[];
 for(const entry of raw.rows){
  if(!Number.isInteger(entry.row)||entry.row<2||entry.row>100000||seen.has(entry.row))throw Error('Invalid import row number.');seen.add(entry.row);
  try{
   if(entry.card?.status!=='Draft')throw Error('Bulk jobs must start as drafts.');
   const data=validateCard(entry.card,template);
   if(new Date(data.date).toISOString().slice(0,10)!==data.date)throw Error('Invalid job date.');
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(owner+':'+raw.batchKey+':'+entry.row));
   const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
   const id=hex.slice(0,8)+'-'+hex.slice(8,12)+'-4'+hex.slice(13,16)+'-a'+hex.slice(17,20)+'-'+hex.slice(20,32);
   data.number='JC-'+now().slice(0,4)+'-'+id.slice(0,8).toUpperCase();rows.push({row:entry.row,id,owner,data});
  }catch(e){errors.push({row:entry.row,message:e.message});}
 }
 return {rows,errors};
}
