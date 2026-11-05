import {jobplanetQueries,readJobplanetPage,readJobplanetSearchSelection} from '../extension/jobplanet-lookup.js';
import {preview,merge,key} from '../extension/core.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function setup(){let listener,userId='user-a';const removed=[],delivered=[],tabsById={7:{id:7,url:'https://boot-da.vercel.app/'}};let nextTabId=50;const state={},session={},sent=[],opened=[];const chrome={runtime:{id:'test',getManifest:()=>({version:'1.7.0'}),onMessage:{addListener:f=>listener=f}},storage:{local:{get:async()=>structuredClone(state),set:async value=>Object.assign(state,structuredClone(value))},session:{get:async keys=>structuredClone(Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(key=>key in session).map(key=>[key,session[key]]))),set:async value=>Object.assign(session,structuredClone(value))}},tabs:{remove:async id=>{removed.push(id);delete tabsById[id];},get:async id=>{if(!tabsById[id])throw Error('Tab closed');return tabsById[id];},sendMessage:async(id,message)=>{delivered.push({id,message});return {received:true};},query:async()=>[{id:7,url:'https://boot-da.vercel.app/'}],create:async value=>{opened.push(value.url);const tab={id:nextTabId++,url:value.url};tabsById[tab.id]=tab;return tab;},update:async(id,value)=>{opened.push(value.url);tabsById[id]={...tabsById[id],id,...value};return tabsById[id];},onUpdated:{addListener(){}},onRemoved:{addListener(){}}},scripting:{executeScript:async({args})=>{const [path,body]=args;if(path?.companyId)return [{result:{state:'ok',name:'선택기업',rating:4.2,url:path.url}}];if(path==='/api/account')return [{result:{userId,email:userId+'@test'}}];sent.push({path,body});return [{result:body.expectedUserId===userId?{ok:true,userId,matchedRows:2}:{error:'로그인 계정이 변경되었습니다.'}}];}},alarms:{create:async()=>{},onAlarm:{addListener(){}}}};
 vm.runInNewContext(readFileSync(new URL('../extension/background.js',import.meta.url),'utf8').replace(/^(?:import .*;\r?\n)+/,''),{preview,merge,key,jobplanetQueries,readJobplanetPage,readJobplanetSearchSelection,structuredClone,chrome,URL,Date,Map,Error,TextEncoder});
 return {state,session,sent,opened,delivered,removed,tabsById,setUser:id=>userId=id,send:(message,url='https://boot-da.vercel.app/',id=7,openerTabId=undefined)=>new Promise(resolve=>listener(message,{id:'test',tab:{url,id,openerTabId}},resolve))};}
test('company linking binds verified account before opening the encoded search',async()=>{const t=setup();assert.equal((await t.send({type:'startJobplanetLink',company:'A&B 회사'})).ok,true);assert.equal(t.session.jobplanetLinks['50'].userId,'user-a');assert.equal(new URL(t.opened.at(-1)).searchParams.get('query'),'A&B 회사');assert.equal(t.sent.length,0);});

test('automatic mismatch is deferred without revealing the tab and releases it for the next company',async()=>{
 const t=setup();
 await t.send({type:'startJobplanetLink',company:'First',mode:'automatic',requestId:'defer-1'});
 assert.equal((await t.send({type:'revealJobplanetSelection'},'https://www.jobplanet.co.kr/search/companies?query=First',50)).ok,true);
 assert.equal(t.tabsById[50].active,false);
 assert.equal(t.delivered[0].message.result.state,'deferred');
 assert.equal(t.session.jobplanetLinks['50'],undefined);
 assert.equal(t.session.jobplanetSearchTab.awaitingNext,true);
 await t.send({type:'startJobplanetLink',company:'First',mode:'manual',requestId:'manual-1'});
 assert.equal(t.session.jobplanetSearchTab.tabId,50);
 assert.equal((await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/search/companies?query=First',50)).mode,'manual');
 await t.send({type:'revealJobplanetSelection'},'https://www.jobplanet.co.kr/search/companies?query=First',50);
 assert.equal(t.tabsById[50].active,true);
});

test('batch requests without mode never reveal the search during automatic work',async()=>{
 const t=setup();
 await t.send({type:'startJobplanetLink',company:'First',requestId:'legacy-batch',progress:{total:3,current:1,completed:0}});
 assert.equal((await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/search/companies?query=First',50)).mode,'automatic');
 await t.send({type:'revealJobplanetSelection',expectedRequestId:'legacy-batch',expectedQuery:'First'},'https://www.jobplanet.co.kr/search/companies?query=First',50);
 assert.equal(t.tabsById[50].active,false);
 assert.equal(t.delivered[0].message.result.state,'deferred');
});

test('manual phase cannot begin until every automatic search has finished',async()=>{
 const t=setup();
 const response=await t.send({type:'startJobplanetLink',company:'First',mode:'manual',requestId:'early-manual',progress:{total:3,current:1,automaticChecked:2}});
 assert.match(response.error,/전체 자동 검색/);
 assert.equal(t.opened.length,0);
});

test('late reveal from an earlier request cannot activate or defer the current search',async()=>{
 const t=setup();
 await t.send({type:'startJobplanetLink',company:'First',mode:'automatic',requestId:'new-request'});
 const response=await t.send({type:'revealJobplanetSelection',expectedRequestId:'old-request',expectedQuery:'First'},'https://www.jobplanet.co.kr/search/companies?query=First',50);
 assert.match(response.error,/요청이 변경/);
 assert.equal(t.tabsById[50].active,false);
 assert.equal(t.delivered.length,0);
});
test('company page approval uses the sender URL rather than a forged message URL',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});assert.equal((await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/search?query=a',50)).company,'샘플');const result=await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123',url:'https://evil.example'},'https://www.jobplanet.co.kr/companies/123/reviews/name',50);assert.equal(result.ok,true);assert.equal(t.sent[0].path,'/api/company-link');assert.equal(t.sent[0].body.url,'https://www.jobplanet.co.kr/companies/123');assert.equal(t.sent[0].body.expectedUserId,'user-a');});
test('unbound tabs, lookalike domains and search-result approval are rejected',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',51)).error,/우클릭/);assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr.evil.example/companies/123',50)).error,/잡플래닛/);assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/search?query=a',50)).error,/기업 페이지/);assert.equal(t.sent.length,0);});
test('switching the web account cannot link an earlier account target',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});t.setUser('user-b');assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',50)).error,/변경/);});

test('company result opened in a new tab inherits only the bound opener context',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});const result=await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/companies/123',51,50);assert.equal(result.company,'샘플');assert.equal(t.session.jobplanetLinks['51'].userId,'user-a');assert.equal((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',51)).ok,true);});

test('browser restart cannot reuse a persisted tab id as a company link',async()=>{const t=setup();t.state.jobplanetLinks={'50':{company:'샘플',origin:'https://boot-da.vercel.app',userId:'user-a',at:Date.now()}};assert.match((await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/companies/123',50)).error,/우클릭/);});
test('navigation after panel approval cannot link a different company id',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});const result=await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/456',50);assert.match(result.error,/변경/);assert.equal(t.sent.length,0);});

test('selection flow binds the source tab and returns only the confirmed rating',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'(주)샘플',requestId:'request-1'});
 assert.equal(t.session.jobplanetLinks['50'].sourceTabId,7);
 assert.equal((await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/search?query=a',50)).selection,true);
 assert.equal((await t.send({type:'revealJobplanetSelection'},'https://www.jobplanet.co.kr/search?query=a',50)).ok,true);
 assert.equal((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',50)).ok,true);
 assert.equal(t.delivered.length,1);assert.equal(t.delivered[0].id,7);assert.equal(t.delivered[0].message.id,'request-1');
 assert.equal(t.delivered[0].message.result.rating,4.2);assert.deepEqual(t.removed,[]);assert.equal(t.tabsById[7].active,undefined);assert.equal(t.sent.length,0);assert.equal(t.session.jobplanetLinks['50'],undefined);
});
test('user can mark no company from the bound search page',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플',requestId:'request-2'});
 assert.equal((await t.send({type:'confirmJobplanetMissing'},'https://www.jobplanet.co.kr/search?query=a',50)).ok,true);
 assert.equal(t.delivered[0].message.result.state,'missing');assert.equal(t.delivered[0].message.result.rating,undefined);
});
test('selection cannot return a rating to a changed app account',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플',requestId:'request-3'});t.setUser('user-b');
 assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',50)).error,/변경/);assert.equal(t.delivered.length,0);
});

test('closing the selection panel releases the waiting website without saving',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플',requestId:'cancel-me'});
 assert.equal((await t.send({type:'cancelJobplanetSelection'},'https://www.jobplanet.co.kr/search?query=a',50)).ok,true);
 assert.match(t.delivered[0].message.error,/취소/);assert.equal(t.delivered[0].message.result,undefined);assert.equal(t.session.jobplanetLinks['50'],undefined);
});

test('company can be selected directly from its bound search results',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플',requestId:'direct-search'});
 const result=await t.send({type:'selectJobplanetSearchCompany',expectedCompanyId:'123',expectedName:'선택기업',expectedQuery:'샘플',rating:5,url:'https://evil.example'},'https://www.jobplanet.co.kr/search/companies?query='+encodeURIComponent('샘플'),50);
 assert.equal(result.ok,true);assert.equal(t.delivered[0].message.result.rating,4.2);assert.equal(t.delivered[0].message.result.matched,true);
});
test('a changed query cannot confirm an earlier search card',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플',requestId:'stale-search'});
 const result=await t.send({type:'selectJobplanetSearchCompany',expectedCompanyId:'123',expectedName:'선택기업',expectedQuery:'샘플'},'https://www.jobplanet.co.kr/search/companies?query=changed',50);
 assert.match(result.error,/변경/);assert.equal(t.delivered.length,0);
});

test('searches without batch progress reuse the same tab and normalize search names',async()=>{
 const t=setup();
 await t.send({type:'startJobplanetLink',company:'주식회사 맘편한세상(맘시터)',requestId:'first'});
 assert.equal(new URL(t.opened.at(-1)).searchParams.get('query'),'맘편한세상');
 await t.send({type:'confirmJobplanetMissing'},'https://www.jobplanet.co.kr/search/companies?query='+encodeURIComponent('맘편한세상'),50);
 await t.send({type:'startJobplanetLink',company:'(주)튜링(교육)',requestId:'next'});
 assert.equal(t.opened.filter(url=>url==='about:blank').length,1);
 assert.deepEqual(t.removed,[]);
 assert.equal(t.session.jobplanetSearchTab.tabId,50);
 assert.equal(new URL(t.tabsById[50].url).searchParams.get('query'),'튜링');
 assert.equal(t.session.jobplanetLinks['50'].company,'(주)튜링(교육)');
});
test('a closed or unrelated reused tab is replaced without navigating the unrelated page',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});
 t.tabsById[50].url='https://other.example/';
 await t.send({type:'startJobplanetLink',company:'다음회사'});
 assert.equal(t.tabsById[50].url,'https://other.example/');
 assert.equal(t.session.jobplanetSearchTab.tabId,51);
 delete t.tabsById[51];
 await t.send({type:'startJobplanetLink',company:'마지막회사'});
 assert.equal(t.session.jobplanetSearchTab.tabId,52);
});

test('failed selection delivery leaves Jobplanet open for recovery',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플',requestId:'delivery-failed'});
 delete t.tabsById[7];
 const result=await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',50);
 assert.ok(result.error);assert.deepEqual(t.removed,[]);assert.ok(t.tabsById[50]);
});
test('an unrelated previous search tab is never closed by a later selection',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'첫회사',requestId:'first'});
 await t.send({type:'startJobplanetLink',company:'다음회사',requestId:'second'});
 await t.send({type:'confirmJobplanetMissing'},'https://www.jobplanet.co.kr/search/companies?query=next',51);
 assert.deepEqual(t.removed,[]);assert.ok(t.tabsById[50]);assert.ok(t.tabsById[51]);
});

test('company-name linking keeps its search available after saving',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});
 const result=await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',50);
 assert.equal(result.ok,true);assert.equal(t.sent[0].path,'/api/company-link');
 assert.deepEqual(t.removed,[]);assert.equal(t.tabsById[7].active,undefined);assert.equal(t.session.jobplanetLinks['50'],undefined);
});

test('failed company-name linking keeps the search open and does not activate the website',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});t.setUser('user-b');
 const result=await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',50);
 assert.ok(result.error);assert.deepEqual(t.removed,[]);assert.ok(t.session.jobplanetLinks['50']);assert.equal(t.tabsById[7].active,undefined);
});


test('background batches reuse the search tab and never take focus on completion',async()=>{
 for(const selection of ['confirmJobplanetMissing','linkJobplanetCompany']){
  const t=setup();
  await t.send({type:'startJobplanetLink',company:'First',requestId:'batch-1',progress:{total:2,current:1,completed:0}});
  assert.equal(t.tabsById[50].active,false);
  assert.equal((await t.send({type:selection,expectedCompanyId:'123'},'https://www.jobplanet.co.kr/'+(selection==='confirmJobplanetMissing'?'search/companies?query=First':'companies/123'),50)).ok,true);
  assert.deepEqual(t.removed,[]);assert.equal(t.tabsById[7].active,undefined);
  assert.equal(t.session.jobplanetLinks['50'],undefined);
  await t.send({type:'startJobplanetLink',company:'Second',requestId:'batch-2',progress:{total:2,current:2,completed:1}});
  assert.equal(t.session.jobplanetSearchTab.tabId,50);
  assert.equal(t.opened.filter(url=>url==='about:blank').length,1);
  assert.equal(new URL(t.tabsById[50].url).searchParams.get('query'),'Second');
  assert.equal(t.session.jobplanetLinks['50'].requestId,'batch-2');
  await t.send({type:'confirmJobplanetMissing'},'https://www.jobplanet.co.kr/search/companies?query=Second',50);
  assert.deepEqual(t.removed,[]);assert.equal(t.tabsById[7].active,undefined);
  assert.equal(t.session.jobplanetSearchTab.awaitingNext,true);
 }
});

test('manual batch stays on the same search tab through the final selection',async()=>{
 const t=setup();
 assert.ok((await t.send({type:'revealJobplanetSelection'},'https://www.jobplanet.co.kr/search/companies?query=First',50)).error);
 await t.send({type:'startJobplanetLink',company:'First',mode:'manual',requestId:'manual-1',progress:{total:2,current:1,completed:0}});
 assert.equal(t.tabsById[50].active,true);
 assert.equal((await t.send({type:'revealJobplanetSelection'},'https://www.jobplanet.co.kr/search/companies?query=First',50)).ok,true);
 assert.equal(t.tabsById[50].active,true);
 assert.equal(t.session.jobplanetLinks['50'].manualSelection,true);
 await t.send({type:'confirmJobplanetMissing'},'https://www.jobplanet.co.kr/search/companies?query=First',50);
 assert.equal(t.tabsById[7].active,undefined);
 assert.equal(t.session.jobplanetSearchTab.awaitingNext,true);
 await t.send({type:'startJobplanetLink',company:'Second',mode:'manual',requestId:'manual-2',progress:{total:2,current:2,completed:1}});
 assert.equal(t.session.jobplanetSearchTab.tabId,50);
 assert.equal(t.tabsById[50].active,true);
 await t.send({type:'confirmJobplanetMissing'},'https://www.jobplanet.co.kr/search/companies?query=Second',50);
 assert.deepEqual(t.removed,[]);
 assert.equal(t.tabsById[7].active,undefined);
});
