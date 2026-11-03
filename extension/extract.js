// This function is self-contained so Chrome can serialize it for executeScript.
function extractVisibleApplications(allPages=false, pageDocument=null) {
  try {
  const doc=pageDocument||document;
  const isSaramin=location.protocol==='https:'&&['www.saramin.co.kr','saramin.co.kr'].includes(location.hostname);
  const applicationPath=/^\/zf_user\/persons\/apply-status-list(?:\/page\/\d+)?\/?$/;
  if(allPages&&isSaramin&&applicationPath.test(location.pathname))return (async()=>{
    try{
      const records=new Map(),queue=[{doc,url:location.href}],visited=new Set();let pages=0;
      while(queue.length){
        const item=queue.shift();const url=new URL(item.url);const page=url.pathname.match(/\/page\/(\d+)/)?.[1]||url.searchParams.get('page')||'1';
        if(visited.has(page))continue;
        if(pages>=100)throw Error('100페이지 제한에 도달했습니다. 조회 기간을 나눠 수집하세요.');
        visited.add(page);
        let current=item.doc;
        if(!current){
          const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
          try{const response=await fetch(url.href,{credentials:'same-origin',signal:controller.signal});
            if(!response.ok)throw Error('HTTP '+response.status);
            const destination=new URL(response.url||url.href);if(destination.origin!==location.origin||!applicationPath.test(destination.pathname))throw Error('로그인 또는 다른 페이지로 이동했습니다.');
            const destinationPage=destination.pathname.match(/\/page\/(\d+)/)?.[1]||destination.searchParams.get('page')||'1';
            if(destinationPage!==page)throw Error('요청한 페이지와 다른 페이지가 반환되었습니다. 페이지 이동 수집을 사용하세요.');
            current=new DOMParser().parseFromString(await response.text(),'text/html');
          }finally{clearTimeout(timer);}
        }
        const parsed=extractVisibleApplications(false,current);
        if(parsed.error)throw Error(page+'페이지: '+parsed.error);
        if(parsed.skipped)throw Error(page+'페이지에서 불완전한 지원 기록 '+parsed.skipped+'건을 발견했습니다. 현재 페이지를 확인하세요.');
        if(!parsed.records.length)throw Error(page+'페이지에서 지원 기록을 읽지 못했습니다.');
        for(const row of parsed.records)if(!records.has(row.applicationId))records.set(row.applicationId,row);
        pages++;
        for(const link of current.querySelectorAll('.PageBox a[href]')){
          const next=new URL(link.getAttribute('href'),url.href);
          if(next.origin!==location.origin||!applicationPath.test(next.pathname))continue;
          const number=next.pathname.match(/\/page\/(\d+)/)?.[1]||next.searchParams.get('page');
          if(number&&/^\d+$/.test(number)&&!visited.has(number))queue.push({url:next.href});
        }
      }
      return {records:[...records.values()],source:'saramin',limit:pages+'페이지 수집 완료 · 현재 조회 조건의 페이지 목록 전체를 읽었습니다. 저장할 항목을 확인하세요.'};
    }catch(error){return {error:'전체 페이지 수집 실패: '+(error.message||String(error))};}
  })();
  const visible=el=>{if(!el)return false;const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&s.opacity!=='0'&&r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&(!el.checkVisibility||el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));};
  // Real Saramin adapter is based on user-provided HTML, not a live-site guarantee.
  const adapters={saramin:{row:'.application-row',company:'.company',position:'.position',date:'.date',status:'.status'},wanted:{row:'.application-card',company:'.company-name',position:'.job-title',date:'.applied-date',status:'.application-status'}};
  let source=doc.querySelector('meta[name="boot-da-good-job-fixture"]')?.getAttribute('content');
  const local=['localhost','127.0.0.1'].includes(location.hostname)||location.protocol==='file:';
  const saramin=location.protocol==='https:'&&['www.saramin.co.kr','saramin.co.kr'].includes(location.hostname);
  const certificate=saramin&&location.pathname==='/zf_user/persons/certificate';
  const readable=el=>{
    if(!saramin&&!pageDocument)return visible(el);
    if(!el)return false;
    for(let node=el;node;node=node.parentElement){const style=getComputedStyle(node);if(node.hidden||style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||style.opacity==='0')return false;}
    if(pageDocument)return true;
    const rect=el.getBoundingClientRect();
    return rect.width>0&&rect.height>0&&(!el.checkVisibility||el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));
  };
  const readVisible=el=>{
    if(!readable(el))return '';
    const walker=doc.createTreeWalker(el,NodeFilter.SHOW_TEXT);const parts=[];
    while(walker.nextNode())if(readable(walker.currentNode.parentElement))parts.push(walker.currentNode.textContent);
    return parts.join(' ').replace(/\s+/g,' ').trim();
  };
  if(saramin||(local&&source==='saramin-dom')){
    const elements=doc.querySelectorAll(certificate?'#frmCtf .list_certificate .row':'#list_form .list_status .row._apply_list');
    if(!elements.length)throw new Error('사람인 지원내역 목록 구조를 찾지 못했습니다. 지원내역 또는 구직활동 확인서 목록을 열어주세요.');
    const records=[];let skipped=0;
    for(const el of elements){
      if(!readable(el))continue;
      const read=s=>readVisible(el.querySelector(s));
      const company=read('.col_summary .corp');
      const position=certificate?read('.recruit .ellipsis'):read('.recruit .TipBox > span')||read('.recruit .division');
      const date=read('.col_date').match(/^(\d{4})[.\-/](\d{2})[.\-/](\d{2})(?:\s|$)/);
      const status=certificate?'지원완료':read('.status .txt_status');
      const applicationId=certificate?el.querySelector('input.checkbox_idx[name="idxs[]"]')?.value:el.getAttribute('data-recruitapply_idx');
      if(!company||!position||!date||!status||!/^\d+$/.test(applicationId||'')){skipped++;continue;}
      let postingUrl='';
      for(const link of el.querySelectorAll('.recruit a[href]')){
        if(!readable(link))continue;
        try{const u=new URL(link.getAttribute('href'),location.href),id=u.searchParams.get('rec_idx');
          if(!['http:','https:'].includes(u.protocol)||!['www.saramin.co.kr','saramin.co.kr'].includes(u.hostname)||u.port||u.username||u.password)continue;
          if(u.pathname==='/zf_user/jobs/relay/view'&&/^\d+$/.test(id||'')){postingUrl='https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx='+id;break;}
          if(/^\/zf_user\/jobs\/view\/\d+\/?$/.test(u.pathname)){postingUrl='https://www.saramin.co.kr'+u.pathname;break;}
        }catch{}
      }
      records.push({source:'saramin',applicationId,company,position,appliedAt:date.slice(1).join('-'),status,url:postingUrl,notes:''});
    }
    return {records,skipped,source:'saramin',statusUnavailable:certificate,limit:certificate?`구직활동 확인서: 현재 페이지에 표시된 목록 전체를 수집합니다(화면 아래 포함). 불완전한 행 ${skipped}개 제외. 신규 상태는 지원완료이며 기존 상태는 유지합니다. 조회 기간과 100개 보기를 설정하세요. 숨김 항목·다음 페이지는 제외됩니다.`:`사용자 제공 HTML 기반 어댑터. 현재 페이지 목록 전체를 수집합니다. 불완전한 행 ${skipped}개 제외.  열람 여부·이름·첨부 문서는 수집하지 않습니다.`};
  }
  if(!local||!adapters[source])throw new Error('실제 사이트 DOM은 검증되지 않았습니다. localhost 샘플 페이지 또는 CSV/직접 입력을 사용하세요.');
  const a=adapters[source], records=[];
  for(const el of doc.querySelectorAll(a.row)){if(!visible(el))continue;const read=selector=>{const e=el.querySelector(selector);return visible(e)?e.textContent.trim():'';};const company=read(a.company),position=read(a.position);if(!company||!position)continue;records.push({source,applicationId:el.getAttribute('data-application-id')||'',company,position,appliedAt:read(a.date),status:read(a.status),url:'',notes:''});}
  return {records,source,limit:'현재 화면에 보이는 샘플 행과 필드만 수집합니다. 화면 밖·숨김·다음 페이지는 제외됩니다.'};
  } catch (error) {
    // Return a serializable error: Chrome may return null for uncaught exceptions.
    return {error: error instanceof Error ? error.message : String(error)};
  }
}

