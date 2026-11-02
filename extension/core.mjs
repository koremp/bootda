export const fields = ['source','applicationId','company','position','appliedAt','status','url','notes'];
export function clean(value) { return String(value ?? '').normalize('NFKC').trim().slice(0,2000); }
export function normalize(row) {
  const r = Object.fromEntries(fields.map(k=>[k,clean(row[k])]));
  if (!r.company || !r.position) throw new Error('회사와 직무가 필요합니다.');
  if (r.appliedAt && !/^\d{4}-\d{2}-\d{2}$/.test(r.appliedAt)) throw new Error('날짜는 YYYY-MM-DD 형식이어야 합니다.');
  if (r.url) { const u = new URL(r.url); if(!['http:','https:'].includes(u.protocol)) throw new Error('HTTP(S) URL만 허용합니다.'); u.search=''; u.hash=''; r.url=u.href; }
  r.source ||= 'manual'; r.status ||= '지원완료'; return r;
}
export function key(row) { const r=normalize(row); return JSON.stringify(r.applicationId ? [r.source,r.applicationId] : [r.source,r.company.toLowerCase(),r.position.toLowerCase(),r.appliedAt]); }
export function preview(existing,incoming) {
  const seen = new Set(); return incoming.map(raw=> { const row=normalize(raw), id=key(row); const old=existing.find(r=>key(r)===id); const duplicate=seen.has(id); seen.add(id); return {row,id,old,kind:duplicate?'duplicate':!old?'new':old.status!==row.status?'changed':'same'}; });
}
export function merge(existing,changes,now=new Date().toISOString()) {
  const result=structuredClone(existing);
  for(const c of changes) { if(!['new','changed'].includes(c.kind)) continue; const i=result.findIndex(r=>key(r)===c.id); if(i<0) result.push({...c.row,updatedAt:now,history:[]}); else if(result[i].status!==c.row.status) { const old=result[i]; result[i]={...old,status:c.row.status,updatedAt:now,history:[...(old.history||[]),{from:old.status,to:c.row.status,at:now}]}; } } return result;
}
export function parseCSV(text) {
  const rows=[]; let row=[],cell='',quoted=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++) { const c=text[i]; if(c==='"') { if(quoted&&text[i+1]==='"'){cell+='"';i++;} else if(quoted) quoted=false; else if(cell==='') quoted=true; else throw new Error('잘못된 CSV 따옴표'); } else if(c===','&&!quoted){row.push(cell);cell='';} else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';} else cell+=c; }
  if(quoted)throw new Error('닫히지 않은 CSV 따옴표'); row.push(cell);if(row.some(Boolean))rows.push(row);
  const header=rows.shift()||[]; if(!fields.every(f=>header.includes(f)))throw new Error('CSV 헤더가 올바르지 않습니다. 내보내기 파일을 참고하세요.');
  return rows.map(r=>normalize(Object.fromEntries(header.map((h,i)=>[h,r[i]||'']))));
}
export function toCSV(rows) { const esc=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"'; return '\uFEFF'+[fields,...rows.map(r=>fields.map(k=>r[k]))].map(r=>r.map(esc).join(',')).join('\r\n'); }
