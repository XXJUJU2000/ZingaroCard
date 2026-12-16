// Used by uploads, downloads and the media archive.
export function mediaFilename(card, file) {
 const clean=(value,max)=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,max);
 const ref=clean(card.number,32)||'Job';
 const store=clean(card.custom?.store_name||card.customer,48)||'Store';
 const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/webm':'webm','application/pdf':'pdf'})[file.mime]||'bin';
 return `${ref}_${store}_${clean(file.id,36)||'attachment'}.${ext}`;
}
export function mediaQuery(params) {
 const q=(params.get('q')||'').trim().slice(0,200),from=params.get('from')||'',to=params.get('to')||'';
 for(const value of [from,to])if(value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))))throw Error('Invalid date filter.');
 if(from&&to&&from>to)throw Error('Invalid date range: From must be before To.');
 const offset=Number(params.get('offset')||0);
 if(!Number.isSafeInteger(offset)||offset<0)throw Error('Invalid page.');
 return {q,from,to,offset};
}
export function mediaMatches(card,{q,from,to}) {
 return (!from||card.date>=from)&&(!to||(card.date&&card.date<=to))&&[card.number,card.custom?.store_name,card.customer,card.site,card.summary,card.technician].join(' ').toLowerCase().includes(q.toLowerCase());
}
