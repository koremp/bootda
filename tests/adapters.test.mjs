import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const code=readFileSync(new URL('../extension/extract.js',import.meta.url),'utf8');
function fixture(name,url='http://127.0.0.1:3000/fixtures/'+name+'.html') {const dom=new JSDOM(readFileSync(new URL('../public/fixtures/'+name+'.html',import.meta.url),'utf8'),{url,runScripts:'outside-only'});dom.window.HTMLElement.prototype.getBoundingClientRect=function(){if(this.closest('[hidden]'))return {width:0,height:0};const off=this.closest('[data-application-id="s-003"]');return {width:200,height:40,top:off?2000:100,bottom:off?2040:140,left:0,right:200};};dom.window.eval(code);return dom.window;}
test('saramin fixture collects only visible viewport records',()=>{const w=fixture('saramin');const r=w.extractVisibleApplications();assert.equal(r.records.length,2);assert.equal(r.records[0].company,'샘플테크');w.document.querySelector('.status').textContent='면접예정';assert.equal(w.extractVisibleApplications().records[0].status,'면접예정');w.close();});
test('wanted adapter and unsupported real host fail closed',()=>{const w=fixture('wanted');assert.equal(w.extractVisibleApplications().records[0].source,'wanted');w.close();const real=fixture('wanted','https://www.wanted.co.kr/applications');assert.match(real.extractVisibleApplications().error,/검증/);real.close();});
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
