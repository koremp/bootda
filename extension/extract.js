// This function is self-contained so Chrome can serialize it for executeScript.
function extractVisibleApplications(allPages=false, pageDocument=null) {
  try {
  const doc=pageDocument||document;
  const isSaramin=location.protocol==='https:'&&['www.saramin.co.kr','saramin.co.kr'].includes(location.hostname);
  const isJobkorea=location.protocol==='https:'&&['www.jobkorea.co.kr','jobkorea.co.kr'].includes(location.hostname);
  const isWanted=location.protocol==='https:'&&['www.wanted.co.kr','wanted.co.kr'].includes(location.hostname);
  const applicationPath=isJobkorea?/^\/User\/ApplyMng\/?$/i:/^\/zf_user\/persons\/apply-status-list(?:\/page\/\d+)?\/?$/;
  const pageNumber=url=>url.pathname.match(/\/page\/(\d+)/)?.[1]||url.searchParams.get(isJobkorea?'Page':'page')||'1';
  // Kept inside the serialized extractor; link-only mode is also used by the worker.
  const pageLinks=(current,base)=>{
    if(isWanted){
      const url=new URL(base),limit=Number(url.searchParams.get('limit')||10),page=Number(url.searchParams.get('page')||1);
      if(!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(page)||page<1)throw Error('원티드 페이지 번호 또는 페이지 크기가 올바르지 않습니다.');
      const count=current.querySelectorAll('[class*="List_table__"] > ul > li[class*="List_table_tr__"]').length;
      const next=current.querySelector('[data-role="pagination-next-button"]');
      if(next?(next.disabled||next.getAttribute('aria-disabled')==='true'):count<limit)return [];
      url.searchParams.set('page',String(page+1));url.searchParams.set('offset',String(page*limit));url.searchParams.set('limit',String(limit));url.hash='';
      return [url.href];
    }
    if(!isJobkorea)return [...current.querySelectorAll('.PageBox a[href]')].map(a=>new URL(a.getAttribute('href'),base).href);
    const links=[];
    const form=current.querySelector('form[action="/User/ApplyMng"]');
    const filters=new URLSearchParams(new URL(base).search);
    for(const input of form?.querySelectorAll('input[name],select[name]')||[])if(!input.disabled&&(!['checkbox','radio'].includes(input.type)||input.checked))filters.set(input.name,input.value);
    for(const link of current.querySelectorAll('.tplPagination a, .tplPagination button')){
      const href=link.getAttribute('href')||'';
      let target;try{target=new URL(href,base);}catch{}
      let number=target?.origin===location.origin&&applicationPath.test(target.pathname)?target.searchParams.get('Page'):null;
      number ||= link.getAttribute('data-page');
      // Only pagination calls containing a page-specific function and integer argument.
      number ||= (href+' '+(link.getAttribute('onclick')||'')).match(/\b[\w$]*page[\w$]*\s*\(\s*['"]?(\d+)['"]?\s*\)/i)?.[1];
      if(!number||!/^\d+$/.test(number)||Number(number)<1)throw Error('잡코리아 페이지 이동 정보를 읽지 못했습니다. 페이지 링크 구조를 확인해주세요.');
      const next=new URL(base);next.search=filters.toString();
      if(target?.origin===location.origin&&applicationPath.test(target.pathname))for(const [name,value] of target.searchParams)next.searchParams.set(name,value);
      next.searchParams.set('Page',String(Number(number)));next.hash='';links.push(next.href);
    }
    return links;
  };
  if(isWanted&&!/^\/status\/applications\/applied\/?$/.test(location.pathname))throw Error('원티드 지원 현황(/status/applications/applied)에서 실행하세요.');
  if(allPages===true&&isWanted)throw Error('원티드는 페이지 이동하며 전체 수집을 사용하세요.');
  if(allPages==='links')return pageLinks(doc,location.href);
  if(allPages&&(isSaramin||isJobkorea)&&applicationPath.test(location.pathname))return (async()=>{
    try{
      const initial=new URL(location.href);
      if(isJobkorea)initial.searchParams.set('Page',doc.querySelector('input[name="Page"]')?.value||doc.querySelector('.tplPagination .now')?.textContent.trim()||pageNumber(initial));
      const records=new Map(),queue=[{doc,url:initial.href}],visited=new Set();let pages=0;
      while(queue.length){
        const item=queue.shift();const url=new URL(item.url);const page=pageNumber(url);
        if(visited.has(page))continue;
        if(pages>=100)throw Error('100페이지 제한에 도달했습니다. 조회 기간을 나눠 수집하세요.');
        visited.add(page);
        let current=item.doc;
        if(!current){
          const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
          try{const response=await fetch(url.href,{credentials:'same-origin',signal:controller.signal});
            if(!response.ok)throw Error('HTTP '+response.status);
            const destination=new URL(response.url||url.href);if(destination.origin!==location.origin||!applicationPath.test(destination.pathname))throw Error('로그인 또는 다른 페이지로 이동했습니다.');
            const destinationPage=pageNumber(destination);
            if(destinationPage!==page)throw Error('요청한 페이지와 다른 페이지가 반환되었습니다. 페이지 이동 수집을 사용하세요.');
            current=new DOMParser().parseFromString(await response.text(),'text/html');
          }finally{clearTimeout(timer);}
        }
        if(isJobkorea){const actual=current.querySelector('input[name="Page"]')?.value||current.querySelector('.tplPagination .now')?.textContent.trim();if((!item.doc&&!actual)||(actual&&actual!==page))throw Error('요청한 페이지와 다른 페이지 목록이 반환되었습니다.');}
        const parsed=extractVisibleApplications(false,current);
        if(parsed.error)throw Error(page+'페이지: '+parsed.error);
        if(parsed.skipped)throw Error(page+'페이지에서 불완전한 지원 기록 '+parsed.skipped+'건을 발견했습니다. 현재 페이지를 확인하세요.');
        if(!parsed.records.length)throw Error(page+'페이지에서 지원 기록을 읽지 못했습니다.');
        for(const row of parsed.records)if(!records.has(row.applicationId))records.set(row.applicationId,row);
        pages++;
        for(const link of pageLinks(current,url.href)){
          const next=new URL(link,url.href);
          if(next.origin!==location.origin||!applicationPath.test(next.pathname))continue;
          const number=pageNumber(next);
          if(number&&/^\d+$/.test(number)&&!visited.has(number))queue.push({url:next.href});
        }
      }
      return {records:[...records.values()],source:isJobkorea?'jobkorea':'saramin',skipped:0,limit:pages+'페이지 수집 완료 · 현재 조회 조건의 페이지 목록 전체를 읽었습니다. 저장할 항목을 확인하세요.'};
    }catch(error){return {error:'전체 페이지 수집 실패: '+(error.message||String(error))};}
  })();
  const visible=el=>{if(!el)return false;const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&s.opacity!=='0'&&r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&(!el.checkVisibility||el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));};
  // Real Saramin adapter is based on user-provided HTML, not a live-site guarantee.
  const adapters={saramin:{row:'.application-row',company:'.company',position:'.position',date:'.date',status:'.status'},wanted:{row:'.application-card',company:'.company-name',position:'.job-title',date:'.applied-date',status:'.application-status'}};
  let source=doc.querySelector('meta[name="boot-da-fixture"]')?.getAttribute('content');
  const local=['localhost','127.0.0.1'].includes(location.hostname)||location.protocol==='file:';
  const saramin=location.protocol==='https:'&&['www.saramin.co.kr','saramin.co.kr'].includes(location.hostname);
  const jobkorea=location.protocol==='https:'&&['www.jobkorea.co.kr','jobkorea.co.kr'].includes(location.hostname);
  const certificate=saramin&&location.pathname==='/zf_user/persons/certificate';
  const readable=el=>{
    if(!saramin&&!jobkorea&&!isWanted&&!pageDocument)return visible(el);
    if(!el)return false;
    for(let node=el;node;node=node.parentElement){const style=getComputedStyle(node);if(node.hidden||style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||style.opacity==='0')return false;}
    // Wanted list rows can use display:contents and have no bounding box.
    if(pageDocument||isWanted)return true;
    const rect=el.getBoundingClientRect();
    return rect.width>0&&rect.height>0&&(!el.checkVisibility||el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));
  };
  const companyLogo=el=>{
    const area=el.querySelector('[class*="List_table_td_company_logo__"],.apply-board,.col_summary')||el;
    for(const img of area.querySelectorAll('img')){
      if(/icon|badge|tracking|pixel/i.test(img.getAttribute('class')||''))continue;
      for(const raw of [img.currentSrc,img.getAttribute('data-src'),img.getAttribute('data-original'),img.getAttribute('src')]){
        if(!raw)continue;
        try{const u=new URL(raw,/^https?:/.test(doc.baseURI)?doc.baseURI:location.href);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!/placeholder|no[_-]?logo|default[_-]?logo|blank\.(gif|png)/i.test(u.pathname))return {logoUrl:u.href};}catch{}
      }
    }
    // Some company cells render logos as CSS backgrounds rather than img elements.
    for(const node of [area,...area.querySelectorAll('[class*="logo"],[class*="Logo"],.company,.corp')]){
      const background=node.style.backgroundImage || (!pageDocument ? getComputedStyle(node).backgroundImage : '');
      const raw=background?.match(/^url\(["']?(.+?)["']?\)$/)?.[1];
      if(!raw)continue;
      try{const u=new URL(raw,location.href);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!/placeholder|no[_-]?logo|default[_-]?logo/i.test(u.pathname))return {logoUrl:u.href};}catch{}
    }
    return {};
  };
  const readVisible=el=>{
    if(!readable(el))return '';
    const walker=doc.createTreeWalker(el,NodeFilter.SHOW_TEXT);const parts=[];
    while(walker.nextNode())if(readable(walker.currentNode.parentElement))parts.push(walker.currentNode.textContent);
    return parts.join(' ').replace(/\s+/g,' ').trim();
  };
  if(isWanted||(local&&source==='wanted-dom')){
    const list=doc.querySelector('[class*="List_table__"] > ul');
    if(!list)throw Error('원티드 지원 현황 목록을 찾지 못했습니다. 로그인 후 지원 현황을 열어주세요.');
    const records=[];let skipped=0;const rows=list.querySelectorAll(':scope > li[class*="List_table_tr__"]');
    for(const el of rows){
      if(!readable(el))continue;
      const read=name=>readVisible(el.querySelector('[class*="List_table_td_'+name+'__"]'));
      const company=read('company_name'),position=read('position'),status=read('status');
      const date=read('create_time').match(/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})$/);
      const appliedAt=date?date[1]+'-'+date[2].padStart(2,'0')+'-'+date[3].padStart(2,'0'):'';
      const validDate=appliedAt&&new Date(appliedAt+'T00:00:00Z');
      if(!company||!position||!status||!validDate||!Number.isFinite(validDate.getTime())||validDate.toISOString().slice(0,10)!==appliedAt){skipped++;continue;}
      // Supplied DOM has no application ID or posting link. Keep identity stable across status changes.
      const applicationId='wanted-dom:'+JSON.stringify([company.normalize('NFKC'),position.normalize('NFKC'),appliedAt]);
      records.push({...companyLogo(el),source:'wanted',applicationId,company,position,appliedAt,status,url:'',notes:''});
    }
    const summary=new Map();
    for(const link of doc.querySelectorAll('[class*="Summary_Summary__"] a[href]')){
      try{
        const url=new URL(link.getAttribute('href'),location.href);
        if(url.origin!==location.origin||url.pathname!=='/status/applications/applied')continue;
        const raw=link.querySelector('dt')?.textContent.trim();
        if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw||''))continue;
        const count=Number(raw.replaceAll(',',''));
        if(Number.isSafeInteger(count))summary.set(url.searchParams.get('status')||'all',count);
      }catch{}
    }
    const params=new URL(location.href).searchParams;
    const totalApplications=summary.get('all')??null;
    // Summary counters do not describe a keyword/date-filtered result set.
    const filtered=[...params].some(([name,value])=>value&&!['status','page','offset','limit'].includes(name));
    const plannedTotal=filtered?null:summary.get(params.get('status')||'all')??null;
    return {records,skipped,source:'wanted',totalApplications,plannedTotal,diagnostics:{rows:rows.length,readable:records.length+skipped,skipped},limit:'원티드 현재 페이지 목록 전체를 수집합니다. 여러 페이지는 페이지 이동하며 전체 수집을 사용하세요. 같은 회사·포지션·지원일은 하나의 기록으로 처리합니다.'};
  }
  if(jobkorea||(local&&source==='jobkorea-dom')){
    if(jobkorea&&!/^\/User\/ApplyMng\/?$/i.test(location.pathname))throw Error('잡코리아 입사지원 현황(/User/ApplyMng)에서 실행하세요.');
    const list=doc.querySelector('.applymng-list table tbody');
    if(!list)throw Error('잡코리아 입사지원 현황 목록을 찾지 못했습니다. 로그인 후 목록을 열어주세요.');
    const records=[];let skipped=0;
    for(const el of list.querySelectorAll(':scope > tr')){
      // Recommendation rows and spacer rows are siblings, not applications.
      if(!el.querySelector('.apply-board')||!readable(el))continue;
      const read=s=>readVisible(el.querySelector(s));
      const company=read('.apply-board .company');
      const position=read('.apply-board .description').replace(/\s+\((?:~\d{1,2}\/\d{1,2}|마감|상시채용)\)\s*$/,'').trim();
      const status=read('.apply-status .status');
      const control=el.querySelector('button[data-idx][data-applydate]');
      const applicationId=control?.getAttribute('data-idx')||'';
      // The displayed date on cancelled rows is the cancellation date.
      const rawDate=control?.getAttribute('data-applydate')||'';
      const date=/^(\d{4})(\d{2})(\d{2})\d{6}$/.exec(rawDate);
      const appliedAt=date?date.slice(1).join('-'):'';
      const validDate=appliedAt&&new Date(appliedAt+'T00:00:00Z');
      if(!company||!position||!['지원완료','지원취소'].includes(status)||!/^\d+$/.test(applicationId)||!validDate||!Number.isFinite(validDate.getTime())||validDate.toISOString().slice(0,10)!==appliedAt){skipped++;continue;}
      let url='';
      const link=el.querySelector('.apply-board .description a[href]');
      if(readable(link))try{
        const u=new URL(link.getAttribute('href'),location.href);
        if(u.protocol==='https:'&&['www.jobkorea.co.kr','jobkorea.co.kr'].includes(u.hostname)&&!u.port&&!u.username&&!u.password&&/^\/Recruit\/GI_Read\/\d+\/?$/i.test(u.pathname))url='https://www.jobkorea.co.kr'+u.pathname;
      }catch{}
      records.push({...companyLogo(el),source:'jobkorea',applicationId,company,position,appliedAt,status,url,notes:''});
    }
    return {records,skipped,source:'jobkorea',limit:`잡코리아: 현재 페이지 목록 전체(화면 아래 포함)를 수집합니다. 불완전한 행 ${skipped}개 제외. 다음 페이지는 직접 이동 후 다시 수집하세요. 추천공고·이력서·열람 정보는 제외합니다.`};
  }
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
      records.push({...companyLogo(el),source:'saramin',applicationId,company,position,appliedAt:date.slice(1).join('-'),status,url:postingUrl,notes:''});
    }
    return {records,skipped,source:'saramin',statusUnavailable:certificate,limit:certificate?`구직활동 확인서: 현재 페이지에 표시된 목록 전체를 수집합니다(화면 아래 포함). 불완전한 행 ${skipped}개 제외. 신규 상태는 지원완료이며 기존 상태는 유지합니다. 조회 기간과 100개 보기를 설정하세요. 숨김 항목·다음 페이지는 제외됩니다.`:`사용자 제공 HTML 기반 어댑터. 현재 페이지 목록 전체를 수집합니다. 불완전한 행 ${skipped}개 제외.  열람 여부·이름·첨부 문서는 수집하지 않습니다.`};
  }
  if(!local||!adapters[source])throw new Error('실제 사이트 DOM은 검증되지 않았습니다. localhost 샘플 페이지 또는 CSV/직접 입력을 사용하세요.');
  const a=adapters[source], records=[];
  for(const el of doc.querySelectorAll(a.row)){if(!visible(el))continue;const read=selector=>{const e=el.querySelector(selector);return visible(e)?e.textContent.trim():'';};const company=read(a.company),position=read(a.position);if(!company||!position)continue;records.push({...companyLogo(el),source,applicationId:el.getAttribute('data-application-id')||'',company,position,appliedAt:read(a.date),status:read(a.status),url:'',notes:''});}
  return {records,source,limit:'현재 화면에 보이는 샘플 행과 필드만 수집합니다. 화면 밖·숨김·다음 페이지는 제외됩니다.'};
  } catch (error) {
    // Return a serializable error: Chrome may return null for uncaught exceptions.
    return {error: error instanceof Error ? error.message : String(error)};
  }
}



// Executed once per row so the worker can persist progress and honor cancellation.
async function enrichWantedApplication(applicationId) {
  const pause=()=>new Promise(resolve=>setTimeout(resolve,200));
  const visible=el=>{
    if(!el||el.closest('[hidden],[aria-hidden="true"]'))return false;
    const style=getComputedStyle(el),rect=el.getBoundingClientRect();
    return style.display!=='none'&&style.visibility!=='hidden'&&rect.width>0&&rect.height>0;
  };
  const posting=href=>{try{
    const u=new URL(href,location.href);
    if(u.protocol==='https:'&&['www.wanted.co.kr','wanted.co.kr'].includes(u.hostname)&&!u.port&&!u.username&&!u.password&&/^\/wd\/\d+\/?$/.test(u.pathname))return 'https://www.wanted.co.kr'+u.pathname.replace(/\/$/,'');
  }catch{}return '';};
  const dialogs=()=>[...document.querySelectorAll('[role="dialog"],[aria-modal="true"],[class*="Modal"],[class*="modal"]')].filter(visible);
  const links=()=>[...document.querySelectorAll('a[href]')].filter(visible).filter(a=>posting(a.getAttribute('href')));
  try{
    if(location.protocol!=='https:'||!['www.wanted.co.kr','wanted.co.kr'].includes(location.hostname)||!/^\/status\/applications\/applied\/?$/.test(location.pathname))throw Error('원티드 지원 현황에서만 공고 링크를 수집할 수 있습니다.');
    if(dialogs().length)throw Error('열려 있는 팝업을 닫고 다시 수집해주세요.');
    const payload=extractVisibleApplications(false);
    if(payload.error||payload.skipped)throw Error(payload.error||'불완전한 지원 목록입니다.');
    const record=payload.records.find(row=>row.applicationId===applicationId);
    if(!record)throw Error('수집할 지원 기록이 현재 페이지에 없습니다.');
    const rows=[...document.querySelectorAll('[class*="List_table__"] > ul > li[class*="List_table_tr__"]')];
    const row=rows.find(el=>{
      const text=name=>(el.querySelector('[class*="List_table_td_'+name+'__"]')?.textContent||'').replace(/\s+/g,' ').trim();
      const date=text('create_time').match(/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})$/);
      const day=date?date[1]+'-'+date[2].padStart(2,'0')+'-'+date[3].padStart(2,'0'):'';
      return visible(el.querySelector('[class*="List_table_td_company_name__"]'))&&text('company_name')===record.company&&text('position')===record.position&&day===record.appliedAt;
    });
    const company=row?.querySelector('[class*="List_table_td_company_name__"]');
    if(!company)throw Error('클릭할 회사명을 찾지 못했습니다.');
    const before=new Set(links());
    company.click();
    let scope=null,url='',close=null;
    for(let i=0;i<60;i++){
      const opened=dialogs();
      const candidates=links().filter(a=>!before.has(a)||opened.some(dialog=>dialog.contains(a)));
      const urls=[...new Set(candidates.map(a=>posting(a.getAttribute('href'))))];
      if(urls.length>1)throw Error('팝업에서 여러 공고 링크가 발견되어 자동 연결을 중단했습니다.');
      if(urls.length===1){
        url=urls[0];const anchor=candidates.find(a=>posting(a.getAttribute('href'))===url);
        scope=anchor.closest('[class*="Modal_modalContent__"], [class*="ApplicationModal_ApplicationModal__"]')||opened.filter(dialog=>dialog.contains(anchor)).sort((a,b)=>a.contains(b)?1:b.contains(a)?-1:0)[0];
        if(!scope){
          for(let node=anchor.parentElement;node&&node!==document.body;node=node.parentElement){
            if(['fixed','absolute'].includes(getComputedStyle(node).position)){scope=node;break;}
          }
        }
        if(scope)break;
      }
      await pause();
    }
    if(!url||!scope)throw Error('회사명 팝업에서 채용공고 링크(/wd/번호)를 찾지 못했습니다.');
    const buttons=[...scope.querySelectorAll('button,[role="button"]')].filter(visible);
    // Supplied Wanted modal uses an unlabelled icon button in its header.
    const headerButtons=[...scope.querySelectorAll('.ModalHeader > button[data-component="icon-button"]')].filter(button=>visible(button)&&!button.disabled&&button.getAttribute('aria-disabled')!=='true');
    close=headerButtons.length===1?headerButtons[0]:null;
    close ||= buttons.find(button=>/^(?:close|닫기|팝업 닫기|모달 닫기|close dialog|close modal|팝업닫기|모달닫기)$/i.test((button.getAttribute('aria-label')||button.getAttribute('title')||button.textContent||'').trim()));
    close ||= buttons.find(button=>/close/i.test(String(button.className)+' '+(button.getAttribute('data-role')||'')+' '+(button.getAttribute('data-testid')||'')));
    if(!close)throw Error('팝업 닫기 버튼을 찾지 못했습니다. 팝업 HTML 구조를 확인해주세요.');
    close.click();
    for(let i=0;i<30;i++){
      if(!scope.isConnected||!visible(scope))return {applicationId,url};
      await pause();
    }
    throw Error('팝업이 닫히지 않아 수집을 중단했습니다.');
  }catch(error){return {error:error.message||String(error)};}
}


// The table shell is rendered before the client finishes loading applications.
async function waitForApplicationList() {
  let last=null;
  const wanted=location.protocol==='https:'&&['www.wanted.co.kr','wanted.co.kr'].includes(location.hostname);
  const expected=new URL(location.href).searchParams.get('page')||'1';
  for(let i=0;i<30;i++){
    if(document.querySelector('#list_form .list_status .row._apply_list, .applymng-list table tbody, [class*="List_table__"] > ul')){
      const payload=extractVisibleApplications(false);last=payload;
      const wantedPage=document.querySelector('[data-role="pagination-item-page"][aria-current="page"]')?.textContent.trim();
      const actualPage=wantedPage||(document.querySelector('.applymng-list')?(document.querySelector('input[name="Page"]')?.value||document.querySelector('.tplPagination .now')?.textContent.trim()):null);
      if(!wanted||(payload.records?.length&&(!actualPage||actualPage===expected))){
        const links=extractVisibleApplications('links');
        return links?.error?{payload:links}:{payload,links,actualPage};
      }
    }
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  if(wanted){
    const d=last?.diagnostics;
    return {payload:{error:'원티드 목록 로딩을 15초 기다렸지만 지원 기록을 읽지 못했습니다. '+(d?'발견한 행 '+d.rows+'개, 읽을 수 있는 행 '+d.readable+'개, 불완전한 행 '+d.skipped+'개. ':'목록 구조를 찾지 못했습니다. ')+(last?.error||'지원 현황에 회사 목록이 표시되는지 확인해주세요.')}};
  }
  return {payload:{error:'15초 동안 지원내역 목록을 찾지 못했습니다.'}};
}
