// This function is self-contained so Chrome can serialize it for executeScript.
function extractVisibleApplications() {
  const visible=el=>{if(!el)return false;const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&s.opacity!=='0'&&r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&(!el.checkVisibility||el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));};
  // Site adapters deliberately require fixture marker. Real DOM is unverified.
  const adapters={saramin:{row:'.application-row',company:'.company',position:'.position',date:'.date',status:'.status'},wanted:{row:'.application-card',company:'.company-name',position:'.job-title',date:'.applied-date',status:'.application-status'}};
  const source=document.querySelector('meta[name="job-ledger-fixture"]')?.getAttribute('content');
  const local=['localhost','127.0.0.1'].includes(location.hostname)||location.protocol==='file:';
  if(!local||!adapters[source])throw new Error('실제 사이트 DOM은 검증되지 않았습니다. localhost 샘플 페이지 또는 CSV/직접 입력을 사용하세요.');
  const a=adapters[source], records=[];
  for(const el of document.querySelectorAll(a.row)){if(!visible(el))continue;const read=selector=>{const e=el.querySelector(selector);return visible(e)?e.textContent.trim():'';};const company=read(a.company),position=read(a.position);if(!company||!position)continue;records.push({source,applicationId:el.getAttribute('data-application-id')||'',company,position,appliedAt:read(a.date),status:read(a.status),url:'',notes:''});}
  return {records,source,limit:'현재 화면에 보이는 샘플 행과 필드만 수집합니다. 화면 밖·숨김·다음 페이지는 제외됩니다.'};
}

