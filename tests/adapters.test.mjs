import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const code=readFileSync(new URL('../extension/extract.js',import.meta.url),'utf8');
function fixture(name,url='http://127.0.0.1:3000/fixtures/'+name+'.html') {const dom=new JSDOM(readFileSync(new URL('../public/fixtures/'+name+'.html',import.meta.url),'utf8'),{url,runScripts:'outside-only'});dom.window.HTMLElement.prototype.getBoundingClientRect=function(){if(this.closest('[hidden]'))return {width:0,height:0};const off=this.closest('[data-application-id="s-003"]');return {width:200,height:40,top:off?2000:100,bottom:off?2040:140,left:0,right:200};};dom.window.eval(code);return dom.window;}

test('JobKorea supplied DOM excludes recommendations and uses original application date on cancellation',async()=>{
 const w=fixture('jobkorea-dom','https://www.jobkorea.co.kr/User/ApplyMng');
 w.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:40,top:2000,bottom:2040,left:0,right:200});
 const r=await w.extractVisibleApplications(true);
 assert.equal(r.records.length,2);assert.equal(r.skipped,0);
 assert.deepEqual(JSON.parse(JSON.stringify(r.records[0])),{source:'jobkorea',applicationId:'10001',company:'샘플기업',position:'프론트엔드 개발자 채용',appliedAt:'2026-10-21',status:'지원완료',url:'https://www.jobkorea.co.kr/Recruit/GI_Read/50208298',notes:''});
 assert.equal(r.records[1].appliedAt,'2026-10-02');assert.equal(r.records[1].status,'지원취소');
 assert.equal(r.records[1].position,'개발자 (신입·주니어) 채용');assert.match(r.limit,/1페이지 수집 완료/);
 w.document.querySelector('tbody > tr').hidden=true;assert.equal(w.extractVisibleApplications().records.length,1);w.close();
});

test('JobKorea rejects incomplete records, invalid dates, unsafe URLs and unrelated pages',()=>{
 const w=fixture('jobkorea-dom','https://www.jobkorea.co.kr/User/ApplyMng');
 const link=w.document.querySelector('.description a');
 for(const href of ['javascript:alert(1)','https://www.jobkorea.co.kr.evil.example/Recruit/GI_Read/1','/User/Resume/Apply?passRNo=123']){link.href=href;assert.equal(w.extractVisibleApplications().records[0].url,'');}
 w.document.querySelector('[data-idx]').setAttribute('data-applydate','20260230000000');
 assert.equal(w.extractVisibleApplications().skipped,1);
 w.document.querySelectorAll('[data-idx]')[1].removeAttribute('data-idx');assert.equal(w.extractVisibleApplications().records.length,0);
 w.history.replaceState(null,'','/Recruit/GI_Read/123');assert.match(w.extractVisibleApplications().error,/입사지원 현황/);w.close();
 const fake=fixture('jobkorea-dom','https://www.jobkorea.co.kr.evil.example/User/ApplyMng');assert.ok(fake.extractVisibleApplications().error);fake.close();
});
test('saramin fixture collects only visible viewport records',()=>{const w=fixture('saramin');const r=w.extractVisibleApplications();assert.equal(r.records.length,2);assert.equal(r.records[0].company,'샘플테크');w.document.querySelector('.status').textContent='면접예정';assert.equal(w.extractVisibleApplications().records[0].status,'면접예정');w.close();});
test('wanted adapter and unsupported real host fail closed',()=>{const w=fixture('wanted');assert.equal(w.extractVisibleApplications().records[0].source,'wanted');w.close();const real=fixture('wanted','https://www.wanted.co.kr/applications');assert.match(real.extractVisibleApplications().error,/지원 현황/);real.close();});
test('user-provided Saramin structure extracts only approved fields and normalizes date',()=>{
 const w=fixture('saramin-dom','https://www.saramin.co.kr/zf_user/member/apply/status');
 const result=w.extractVisibleApplications();
 assert.deepEqual(JSON.parse(JSON.stringify(result.records)),[{source:'saramin',applicationId:'10001',company:'샘플기업㈜',position:'React 개발자 채용',appliedAt:'2026-10-30',status:'지원완료',url:'',notes:''}]);
 w.document.querySelector('.txt_status').textContent='면접예정';assert.equal(w.extractVisibleApplications().records[0].status,'면접예정');
 w.document.querySelector('.TipBox > span').style.display='none';assert.equal(w.extractVisibleApplications().records[0].position,'프론트엔드');
 w.document.querySelector('.col_date').style.display='none';assert.equal(w.extractVisibleApplications().records.length,0);w.close();
});
test('Saramin DOM is denied on lookalike hosts and mismatched pages',()=>{
 const fake=fixture('saramin-dom','https://www.saramin.co.kr.attacker.example/');assert.ok(fake.extractVisibleApplications().error);fake.close();
 const wrong=fixture('wanted','https://www.saramin.co.kr/');assert.match(wrong.extractVisibleApplications().error,/목록/);wrong.close();
});


test('certificate collects 100 rendered rows below viewport, excludes hidden rows and preserves IDs',()=>{
 const w=fixture('saramin-certificate','https://www.saramin.co.kr/zf_user/persons/certificate?page_count=100');
 const list=w.document.querySelector('#frmCtf .list_certificate');
 const template=list.querySelector('.row').cloneNode(true);list.replaceChildren();
 for(let i=0;i<100;i++){const row=template.cloneNode(true);row.querySelector('input').value=String(20000+i);list.append(row);}
 const hidden=template.cloneNode(true);hidden.hidden=true;list.append(hidden);
 w.HTMLElement.prototype.getBoundingClientRect=function(){return {width:200,height:40,top:2000,bottom:2040,left:0,right:200};};
 let result=w.extractVisibleApplications();assert.equal(result.records.length,100);assert.equal(result.records[99].applicationId,'20099');
 assert.match(result.limit,/목록 전체/);assert.equal(result.statusUnavailable,true);assert.equal(result.records[0].status,'지원완료');assert.equal(result.records[0].position,'React 개발자 채용');assert.equal(result.records[0].notes,'');
 list.firstElementChild.querySelector('.col_date').style.display='none';
 assert.equal(w.extractVisibleApplications().records.length,99);
 w.history.replaceState(null,'','/zf_user/persons/apply-status-list');
 assert.ok(w.extractVisibleApplications().error);w.close();
});


test('application pagination follows supplied links, deduplicates IDs and fails on interrupted fetch',async()=>{
 const w=fixture('saramin-dom','https://www.saramin.co.kr/zf_user/persons/apply-status-list');
 const first=w.document.querySelector('._apply_list').outerHTML;
 w.document.querySelector('#list_form .list_status').innerHTML=first;
 const pagination=w.document.createElement('div');pagination.className='PageBox';
 pagination.innerHTML='<span>1</span><a data-page="2" href="/zf_user/persons/apply-status-list/page/2?page=1&amp;search_period=1">2</a><a href="https://evil.example/zf_user/persons/apply-status-list/page/3">3</a>';
 w.document.body.append(pagination);const requested=[];
 w.fetch=async url=>{requested.push(url);return {ok:true,url,text:async()=>'<form id="list_form"><div class="list_status">'+first+first.replaceAll('10001','10002')+'</div></form><div class="PageBox"><a href="/zf_user/persons/apply-status-list">1</a></div>'};};
 const result=await w.extractVisibleApplications(true);assert.equal(result.records.length,2);assert.equal(requested.length,1);assert.match(requested[0],/page\/2\?page=1&search_period=1/);assert.match(result.limit,/2페이지/);
 w.fetch=async()=>({ok:false,status:503});const failed=await w.extractVisibleApplications(true);assert.match(failed.error,/503/);assert.equal(failed.records,undefined);w.close();
});

test('Saramin posting links preserve rec_idx and reject tracking, hidden and offsite links',()=>{
 const w=fixture('saramin-dom','https://www.saramin.co.kr/zf_user/persons/apply-status-list');
 const link=w.document.querySelector('.recruit a');link.setAttribute('href','/zf_user/jobs/relay/view?rec_idx=554433&utm_source=tracking&person=secret#top');
 assert.equal(w.extractVisibleApplications().records[0].url,'https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=554433');
 for(const href of ['javascript:alert(1)','https://www.saramin.co.kr.evil.example/zf_user/jobs/relay/view?rec_idx=1','/zf_user/jobs/relay/view?rec_idx=bad','https://evil.example/']){link.setAttribute('href',href);assert.equal(w.extractVisibleApplications().records[0].url,'');}
 link.setAttribute('href','/zf_user/jobs/relay/view?rec_idx=123');link.style.display='none';assert.equal(w.extractVisibleApplications().records[0]?.url||'','');w.close();
});
test('certificate without a posting link leaves URL empty rather than guessing from application id',()=>{const w=fixture('saramin-certificate','https://www.saramin.co.kr/zf_user/persons/certificate');assert.equal(w.extractVisibleApplications().records[0].url,'');w.close();});

test('whole-list collection refuses partial rows and pagination redirected to page one',async()=>{
 const w=fixture('saramin-dom','https://www.saramin.co.kr/zf_user/persons/apply-status-list');
 const incomplete=w.document.querySelector('._apply_list').cloneNode(true);
 incomplete.querySelector('.col_date').textContent='알 수 없음';
 w.document.querySelector('#list_form .list_status').append(incomplete);
 assert.ok((await w.extractVisibleApplications(true)).error.includes('불완전'));
 const first=w.document.querySelector('._apply_list').outerHTML;
 w.document.querySelector('#list_form .list_status').innerHTML=first;
 w.document.body.insertAdjacentHTML('beforeend','<div class="PageBox"><a href="/zf_user/persons/apply-status-list/page/2">2</a></div>');
 w.fetch=async()=>({ok:true,url:w.location.href,text:async()=>w.document.documentElement.outerHTML});
 const result=await w.extractVisibleApplications(true);
 assert.match(result.error,/다른 페이지/);assert.equal(result.records,undefined);w.close();
});


test('JobKorea pagination retains filters, follows page groups and deduplicates records',async()=>{
 const w=fixture('jobkorea-dom','https://www.jobkorea.co.kr/User/ApplyMng');
 w.document.body.insertAdjacentHTML('afterbegin','<form action="/User/ApplyMng"><input name="Page" value="1"><input name="From_Dt" value="2026-08-05"><input name="ReadStat" value="0"><input name="SearchText" value="개발"></form>');
 w.document.querySelector('.tplPagination ul').insertAdjacentHTML('beforeend',`<li><a href="javascript:goPage(2)">2</a></li>`);
 const html=w.document.documentElement.outerHTML,requests=[];
 w.fetch=async url=>{requests.push(url);const page=new URL(url).searchParams.get('Page');return {ok:true,url,text:async()=>html.replace('name="Page" value="1"','name="Page" value="'+page+'"').replace('data-idx="10001"','data-idx="'+(20000+Number(page))+'"').replace('javascript:goPage(2)',page==='2'?'/User/ApplyMng?Page=3':'/User/ApplyMng?Page=1')};};
 const result=await w.extractVisibleApplications(true);
 assert.equal(result.error,undefined);assert.equal(result.records.length,4);assert.equal(requests.length,2);assert.match(result.limit,/3페이지/);
 for(const url of requests){const u=new URL(url);assert.equal(u.searchParams.get('From_Dt'),'2026-08-05');assert.equal(u.searchParams.get('SearchText'),'개발');assert.equal(u.searchParams.get('ReadStat'),'0');}
 w.fetch=async()=>({ok:false,status:503});assert.match((await w.extractVisibleApplications(true)).error,/503/);w.close();
});

test('JobKorea rejects redirected, repeated and unrecognized pagination instead of partial success',async()=>{
 const w=fixture('jobkorea-dom','https://www.jobkorea.co.kr/User/ApplyMng');
 const pager=w.document.querySelector('.tplPagination');pager.innerHTML='<a href="/User/ApplyMng?Page=2">2</a>';
 w.fetch=async url=>({ok:true,url,text:async()=>w.document.documentElement.outerHTML});
 assert.match((await w.extractVisibleApplications(true)).error,/다른 페이지 목록/);
 w.fetch=async()=>({ok:true,url:'https://www.jobkorea.co.kr/Login',text:async()=>''});assert.match((await w.extractVisibleApplications(true)).error,/로그인/);
 pager.innerHTML='<a href="javascript:unknown(2)">2</a>';assert.match((await w.extractVisibleApplications(true)).error,/페이지 이동 정보/);w.close();
});


test('Wanted supplied DOM reads all rows, normalizes dates and keeps identity across status changes',()=>{
 const w=fixture('wanted-dom','https://www.wanted.co.kr/status/applications/applied?page=1&offset=0&limit=10&q=개발');
 w.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:40,top:2000,bottom:2040,left:0,right:200});
 const result=w.extractVisibleApplications();assert.equal(result.records.length,10);assert.equal(result.skipped,0);
 assert.equal(result.records[0].position,'프론트 엔드 개발자');assert.equal(result.records[0].appliedAt,'2026-10-21');
 assert.equal(result.records[4].appliedAt,'2026-10-06');assert.equal(result.records[2].status,'불합격');assert.equal(result.records[0].url,'');
 const id=result.records[0].applicationId;w.document.querySelector('li [class*="td_status__"]').textContent='면접';assert.equal(w.extractVisibleApplications().records[0].applicationId,id);
 const links=w.extractVisibleApplications('links');assert.equal(links.length,1);const next=new URL(links[0]);assert.equal(next.searchParams.get('page'),'2');assert.equal(next.searchParams.get('offset'),'10');assert.equal(next.searchParams.get('q'),'개발');
 w.document.querySelector('li').remove();assert.equal(w.extractVisibleApplications('links').length,0);
 w.document.querySelector('li [class*="td_create_time__"]').textContent='2026. 2. 30';assert.equal(w.extractVisibleApplications().skipped,1);
 w.document.querySelector('li').hidden=true;assert.equal(w.extractVisibleApplications().records.length,8);w.close();
});

test('Wanted rejects unrelated hosts, pages, invalid limits and missing lists',()=>{
 for(const url of ['https://www.wanted.co.kr.evil.example/status/applications/applied','https://www.wanted.co.kr/wd/1']){const w=fixture('wanted-dom',url);assert.ok(w.extractVisibleApplications().error);w.close();}
 const w=fixture('wanted-dom','https://www.wanted.co.kr/status/applications/applied?limit=0');assert.ok(w.extractVisibleApplications('links').error);
 w.document.querySelector('ul').remove();assert.ok(w.extractVisibleApplications().error);w.close();
});


test('Wanted pagination obeys supplied next button even on a full final page',()=>{
 const w=fixture('wanted-pagination','https://www.wanted.co.kr/status/applications/applied?page=9&offset=80&limit=10');
 const last=w.document.querySelector('[data-role="pagination-next-button"]');last.disabled=true;last.setAttribute('aria-disabled','true');
 assert.equal(w.extractVisibleApplications('links').length,0);
 const button=w.document.querySelector('[data-role="pagination-next-button"]');button.disabled=false;button.setAttribute('aria-disabled','false');
 const next=new URL(w.extractVisibleApplications('links')[0]);assert.equal(next.searchParams.get('page'),'10');assert.equal(next.searchParams.get('offset'),'90');w.close();
});

function wantedModal(open){
 const w=fixture('wanted-dom','https://www.wanted.co.kr/status/applications/applied?page=1&offset=0&limit=10');
 const native=w.setTimeout.bind(w);w.setTimeout=(fn)=>native(fn,0);
 w.document.querySelector('li [class*="td_company_name__"]').addEventListener('click',()=>open(w));
 return w;
}

test('Wanted clicks company, reads only opened modal posting URL, strips tracking and closes it',async()=>{
 const w=wantedModal(w=>{
  const dialog=w.document.createElement('div');dialog.setAttribute('role','dialog');
  dialog.innerHTML='<a href="/wd/12345?tracking=secret#top">채용공고 보기</a><button aria-label="닫기">×</button>';
  dialog.querySelector('button').onclick=()=>dialog.remove();w.document.body.append(dialog);
 });
 w.document.body.insertAdjacentHTML('beforeend','<a href="/wd/999">다른 추천 공고</a>');
 const id=w.extractVisibleApplications().records[0].applicationId;
 const result=await w.enrichWantedApplication(id);assert.equal(result.applicationId,id);assert.equal(result.url,'https://www.wanted.co.kr/wd/12345');assert.equal(w.document.querySelector('[role="dialog"]'),null);w.close();
});

test('Wanted refuses ambiguous modal links, unsafe URLs, missing close and stale row identities',async()=>{
 for(const mode of ['ambiguous','unsafe','no-close','no-link']){
  const w=wantedModal(w=>{
   const dialog=w.document.createElement('div');dialog.setAttribute('role','dialog');
   dialog.innerHTML=(mode==='unsafe'?'<a href="https://www.wanted.co.kr.evil.example/wd/1">공고</a>':mode==='no-link'?'공고 없음':'<a href="/wd/1">공고</a>')+(mode==='ambiguous'?'<a href="/wd/2">다른 공고</a>':'')+(mode==='no-close'?'':'<button aria-label="닫기">×</button>');w.document.body.append(dialog);
  });
  assert.ok((await w.enrichWantedApplication(w.extractVisibleApplications().records[0].applicationId)).error,mode);w.close();
 }
 const w=wantedModal(()=>{});assert.match((await w.enrichWantedApplication('stale')).error,/현재 페이지/);w.close();
});

test('Wanted handles delayed modal rendering and verifies actual close completion',async()=>{
 const w=wantedModal(w=>w.setTimeout(()=>{
  const dialog=w.document.createElement('section');dialog.className='ApplicationModal_root';dialog.innerHTML='<a href="/wd/321">공고</a><button class="Modal_closeIcon">×</button>';dialog.querySelector('button').onclick=()=>dialog.hidden=true;w.document.body.append(dialog);
 }));
 assert.equal((await w.enrichWantedApplication(w.extractVisibleApplications().records[0].applicationId)).url,'https://www.wanted.co.kr/wd/321');w.close();
 const stuck=wantedModal(w=>{const dialog=w.document.createElement('div');dialog.setAttribute('role','dialog');dialog.innerHTML='<a href="/wd/1">공고</a><button aria-label="Close">×</button>';w.document.body.append(dialog);});
 assert.match((await stuck.enrichWantedApplication(stuck.extractVisibleApplications().records[0].applicationId)).error,/닫히지/);stuck.close();
});


test('Wanted display:contents rows remain readable while hidden rows stay excluded',()=>{
 const w=fixture('wanted-dom','https://www.wanted.co.kr/status/applications/applied?page=1');
 const row=w.document.querySelector('li');row.style.display='contents';
 w.HTMLElement.prototype.getBoundingClientRect=function(){return this.tagName==='LI'?{width:0,height:0}:{width:200,height:40,top:100,bottom:140,left:0,right:200};};
 assert.equal(w.extractVisibleApplications().records.length,10);row.hidden=true;assert.equal(w.extractVisibleApplications().records.length,9);w.close();
});

test('Wanted waits for records after the empty list shell appears',async()=>{
 const w=fixture('wanted-dom','https://www.wanted.co.kr/status/applications/applied?page=1');
 const list=w.document.querySelector('ul'),html=list.innerHTML;list.replaceChildren();let waits=0;
 w.setTimeout=fn=>{waits++;if(waits===3)list.innerHTML=html;fn();};
 const result=await w.waitForApplicationList();assert.equal(result.payload.records.length,10);assert.equal(waits,3);w.close();
});

test('Wanted loading timeout reports row diagnostics and never pretends an empty shell is complete',async()=>{
 const w=fixture('wanted-dom','https://www.wanted.co.kr/status/applications/applied?page=1');w.document.querySelector('ul').replaceChildren();
 w.setTimeout=fn=>fn();const result=await w.waitForApplicationList();assert.match(result.payload.error,/발견한 행 0개/);assert.equal(result.payload.records,undefined);w.close();
});


test('Wanted supplied nested modal uses unlabelled header close, never application action buttons',async()=>{
 const html=readFileSync(new URL('../public/fixtures/wanted-modal.html',import.meta.url),'utf8');let opened=0,closed=0,wrongClicks=0;
 const w=wantedModal(w=>{
  opened++;const holder=w.document.createElement('div');holder.innerHTML=html;w.document.body.append(holder);
  holder.querySelector('.ModalHeader > button').onclick=()=>{closed++;holder.remove();};
  for(const button of holder.querySelectorAll('#MODAL_BODY button'))button.onclick=()=>wrongClicks++;
 });
 const records=w.extractVisibleApplications().records;
 // Every row uses the same real modal structure; each is opened and closed independently.
 for(let i=0;i<2;i++){
  if(i)w.document.querySelectorAll('li [class*="td_company_name__"]')[i].onclick=()=>w.document.querySelector('li [class*="td_company_name__"]').click();
  const result=await w.enrichWantedApplication(records[i].applicationId);
  assert.equal(result.error,undefined);assert.equal(result.url,'https://www.wanted.co.kr/wd/392183');assert.equal(result.applicationId,records[i].applicationId);
 }
 assert.equal(opened,2);assert.equal(closed,2);assert.equal(wrongClicks,0);assert.equal(w.document.querySelector('.Modal_root__BCRf2'),null);w.close();
});

test('collects company logos in each supported application row, including lazy images',()=>{
 for(const [name,url,selector] of [
  ['wanted-dom','https://www.wanted.co.kr/status/applications/applied','li [class*="List_table_td_company_logo__"]'],
  ['jobkorea-dom','https://www.jobkorea.co.kr/User/ApplyMng','.apply-board .company'],
  ['saramin-dom','https://www.saramin.co.kr/zf_user/member/apply/status','.col_summary .corp']
 ]){
  const w=fixture(name,url);const img=w.document.createElement('img');
  img.setAttribute('data-src','https://images.example/company.png?v=1');w.document.querySelector(selector).append(img);
  assert.equal(w.extractVisibleApplications().records[0].logoUrl,'https://images.example/company.png?v=1');
  img.setAttribute('data-src','javascript:alert(1)');assert.equal(w.extractVisibleApplications().records[0].logoUrl,undefined);
  w.document.querySelector(selector).style.backgroundImage='url(https://images.example/background.png)';assert.equal(w.extractVisibleApplications().records[0].logoUrl,'https://images.example/background.png');w.close();
 }
});


test('Wanted reads supplied summary totals without confusing all applications with selected rejection count',()=>{
 const summary='<ul class="Summary_Summary__example"><li><a href="/status/applications/applied"><dl><dt>88</dt><dd>전체</dd></dl></a></li><li><a href="/status/applications/applied?status=reject"><dl><dt>81</dt><dd>불합격</dd></dl></a></li><li><a href="/status/applications/applied?status=pass"><dl><dt>0</dt><dd>서류 통과</dd></dl></a></li></ul>';
 for(const [query,planned] of [['',88],['?status=reject',81],['?status=pass',0],['?q=개발',null],['?status=reject&start_date=2026-01-01',null]]){
  const w=fixture('wanted-dom','https://www.wanted.co.kr/status/applications/applied'+query);
  w.document.body.insertAdjacentHTML('afterbegin',summary);
  const result=w.extractVisibleApplications();
  assert.equal(result.totalApplications,88);assert.equal(result.plannedTotal,planned);w.close();
 }
 const w=fixture('wanted-dom','https://www.wanted.co.kr/status/applications/applied');
 assert.equal(w.extractVisibleApplications().plannedTotal,null);
 w.document.body.insertAdjacentHTML('afterbegin',summary.replace('88','1,234'));
 assert.equal(w.extractVisibleApplications().plannedTotal,1234);w.close();
});
