export const fields = ['source','applicationId','company','position','appliedAt','status','url','notes'];
export function clean(value) { return String(value ?? '').normalize('NFKC').trim().slice(0,2000); }
export function logoUrl(value) { if(typeof value!=='string'||value.length>2000)return;try{const u=new URL(value);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;}catch{} }
export function normalize(row) {
  const r = Object.fromEntries(fields.map(k=>[k,clean(row[k])]));
  if (!r.company || !r.position) throw new Error('회사와 직무가 필요합니다.');
  if (r.appliedAt && !/^\d{4}-\d{2}-\d{2}$/.test(r.appliedAt)) throw new Error('날짜는 YYYY-MM-DD 형식이어야 합니다.');
  if (r.url) { const u = new URL(r.url); if(!['http:','https:'].includes(u.protocol)) throw new Error('HTTP(S) URL만 허용합니다.'); const rec=u.searchParams.get('rec_idx');const posting=['www.saramin.co.kr','saramin.co.kr'].includes(u.hostname)&&u.pathname==='/zf_user/jobs/relay/view'&&/^\d+$/.test(rec||'');u.search='';if(posting)u.searchParams.set('rec_idx',rec);u.hash='';u.username='';u.password='';r.url=u.href; }
  if(logoUrl(row.logoUrl))r.logoUrl=logoUrl(row.logoUrl);
  if(row.jobplanet){const j=row.jobplanet;if(typeof j!=='object'||Array.isArray(j))throw Error('기업 정보 형식 오류');const info={};if(logoUrl(j.logoUrl))info.logoUrl=logoUrl(j.logoUrl);if(j.url){const u=new URL(j.url);if(u.protocol!=='https:'||u.hostname!=='www.jobplanet.co.kr'||u.port||u.username||u.password||!/^\/companies\/\d+(?:\/reviews(?:\/[^/]*)?)?\/?$/.test(u.pathname))throw Error('잡플래닛 기업 페이지 주소를 입력하세요.');info.url=u.origin+u.pathname;}if(j.rating!==undefined&&j.rating!==null&&j.rating!==''){const n=Number(j.rating);if(!Number.isFinite(n)||n<0||n>5)throw Error('평점은 0~5 사이여야 합니다.');info.rating=n;}if(j.personalRating!==undefined&&j.personalRating!==null&&j.personalRating!==''){const n=Number(j.personalRating);if(!['number','string'].includes(typeof j.personalRating)||!Number.isFinite(n)||n<0||n>5)throw Error('주관적 별점은 0~5 사이여야 합니다.');info.personalRating=n;}if(j.reviewCount!==undefined){if(!Number.isSafeInteger(j.reviewCount)||j.reviewCount<0)throw Error('리뷰 수 오류');info.reviewCount=j.reviewCount;}info.note=clean(j.note);info.state=['unlinked','missing','linked','blocked','unavailable','ambiguous','ok'].includes(j.state)?j.state:'unlinked';if(j.checkedAt&&Number.isFinite(Date.parse(j.checkedAt)))info.checkedAt=new Date(j.checkedAt).toISOString();r.jobplanet=info;}
  r.source ||= 'manual'; r.status ||= '지원완료'; return r;
}
export function key(row) { const r=normalize(row); return JSON.stringify(r.applicationId ? [r.source,r.applicationId] : [r.source,r.company.toLowerCase(),r.position.toLowerCase(),r.appliedAt]); }
export function preview(existing,incoming) {
  const seen = new Set(); return incoming.map(raw=> { const row=normalize(raw), id=key(row); const old=existing.find(r=>key(r)===id); const duplicate=seen.has(id); seen.add(id); return {row,id,old,kind:duplicate?'duplicate':!old?'new':(old.status!==row.status||(!old.url&&row.url)||(!old.logoUrl&&row.logoUrl))?'changed':'same'}; });
}
export function merge(existing,changes,now=new Date().toISOString()) {
  const result=structuredClone(existing);
  for(const c of changes) { if(!['new','changed'].includes(c.kind)) continue; const i=result.findIndex(r=>key(r)===c.id); if(i<0) result.push({...c.row,updatedAt:now,history:[]}); else { const old=result[i],statusChanged=old.status!==c.row.status; result[i]={...old,...(old.logoUrl||c.row.logoUrl?{logoUrl:old.logoUrl||c.row.logoUrl}:{}),url:old.url||c.row.url,status:c.row.status,updatedAt:now,history:statusChanged?[...(old.history||[]),{from:old.status,to:c.row.status,at:now}]:(old.history||[])}; } } return result;
}
export function parseCSV(text) {
  const rows=[]; let row=[],cell='',quoted=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++) { const c=text[i]; if(c==='"') { if(quoted&&text[i+1]==='"'){cell+='"';i++;} else if(quoted) quoted=false; else if(cell==='') quoted=true; else throw new Error('잘못된 CSV 따옴표'); } else if(c===','&&!quoted){row.push(cell);cell='';} else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';} else cell+=c; }
  if(quoted)throw new Error('닫히지 않은 CSV 따옴표'); row.push(cell);if(row.some(Boolean))rows.push(row);
  const header=rows.shift()||[]; if(!fields.every(f=>header.includes(f)))throw new Error('CSV 헤더가 올바르지 않습니다. 내보내기 파일을 참고하세요.');
  return rows.map(r=>normalize(Object.fromEntries(header.map((h,i)=>[h,r[i]||'']))));
}
export function toCSV(rows) { const exportFields=[...fields,'logoUrl']; const esc=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"'; return '\uFEFF'+[exportFields,...rows.map(r=>exportFields.map(k=>r[k]))].map(r=>r.map(esc).join(',')).join('\r\n'); }
