import {jobplanetQueries,readJobplanetPage} from '../extension/jobplanet-lookup.js';
import {preview,merge,key} from '../extension/core.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function setup(){let listener,userId='user-a';const delivered=[];const state={},session={},sent=[],opened=[];const chrome={runtime:{id:'test',getManifest:()=>({version:'1.7.0'}),onMessage:{addListener:f=>listener=f}},storage:{local:{get:async()=>structuredClone(state),set:async value=>Object.assign(state,structuredClone(value))},session:{get:async()=>structuredClone(session),set:async value=>Object.assign(session,structuredClone(value))}},tabs:{get:async()=>({id:7,url:'https://boot-da-good-job.vercel.app/'}),sendMessage:async(id,message)=>{delivered.push({id,message});return {received:true};},query:async()=>[{id:7,url:'https://boot-da-good-job.vercel.app/'}],create:async value=>{opened.push(value.url);return {id:50};},update:async(id,value)=>{opened.push(value.url);return {id,...value};},onUpdated:{addListener(){}},onRemoved:{addListener(){}}},scripting:{executeScript:async({args})=>{const [path,body]=args;if(path?.companyId)return [{result:{state:'ok',name:'선택기업',rating:4.2,url:path.url}}];if(path==='/api/account')return [{result:{userId,email:userId+'@test'}}];sent.push({path,body});return [{result:body.expectedUserId===userId?{ok:true,userId,matchedRows:2}:{error:'로그인 계정이 변경되었습니다.'}}];}},alarms:{create:async()=>{},onAlarm:{addListener(){}}}};
 vm.runInNewContext(readFileSync(new URL('../extension/background.js',import.meta.url),'utf8').replace(/^(?:import .*;\r?\n)+/,''),{preview,merge,key,jobplanetQueries,readJobplanetPage,structuredClone,chrome,URL,Date,Map,Error,TextEncoder});
 return {state,session,sent,opened,delivered,setUser:id=>userId=id,send:(message,url='https://boot-da-good-job.vercel.app/',id=7,openerTabId=undefined)=>new Promise(resolve=>listener(message,{id:'test',tab:{url,id,openerTabId}},resolve))};}
test('company linking binds verified account before opening the encoded search',async()=>{const t=setup();assert.equal((await t.send({type:'startJobplanetLink',company:'A&B 회사'})).ok,true);assert.equal(t.session.jobplanetLinks['50'].userId,'user-a');assert.equal(new URL(t.opened.at(-1)).searchParams.get('query'),'A&B 회사');assert.equal(t.sent.length,0);});
test('company page approval uses the sender URL rather than a forged message URL',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});assert.equal((await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/search?query=a',50)).company,'샘플');const result=await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123',url:'https://evil.example'},'https://www.jobplanet.co.kr/companies/123/reviews/name',50);assert.equal(result.ok,true);assert.equal(t.sent[0].path,'/api/company-link');assert.equal(t.sent[0].body.url,'https://www.jobplanet.co.kr/companies/123');assert.equal(t.sent[0].body.expectedUserId,'user-a');});
test('unbound tabs, lookalike domains and search-result approval are rejected',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',51)).error,/우클릭/);assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr.evil.example/companies/123',50)).error,/잡플래닛/);assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/search?query=a',50)).error,/기업 페이지/);assert.equal(t.sent.length,0);});
test('switching the web account cannot link an earlier account target',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});t.setUser('user-b');assert.match((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',50)).error,/변경/);});

test('company result opened in a new tab inherits only the bound opener context',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});const result=await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/companies/123',51,50);assert.equal(result.company,'샘플');assert.equal(t.session.jobplanetLinks['51'].userId,'user-a');assert.equal((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',51)).ok,true);});

test('browser restart cannot reuse a persisted tab id as a company link',async()=>{const t=setup();t.state.jobplanetLinks={'50':{company:'샘플',origin:'https://boot-da-good-job.vercel.app',userId:'user-a',at:Date.now()}};assert.match((await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/companies/123',50)).error,/우클릭/);});
test('navigation after panel approval cannot link a different company id',async()=>{const t=setup();await t.send({type:'startJobplanetLink',company:'샘플'});const result=await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/456',50);assert.match(result.error,/변경/);assert.equal(t.sent.length,0);});

test('selection flow binds the source tab and returns only the confirmed rating',async()=>{
 const t=setup();await t.send({type:'startJobplanetLink',company:'(주)샘플',requestId:'request-1'});
 assert.equal(t.session.jobplanetLinks['50'].sourceTabId,7);
 assert.equal((await t.send({type:'jobplanetLinkContext'},'https://www.jobplanet.co.kr/search?query=a',50)).selection,true);
 assert.equal((await t.send({type:'linkJobplanetCompany',expectedCompanyId:'123'},'https://www.jobplanet.co.kr/companies/123',50)).ok,true);
 assert.equal(t.delivered.length,1);assert.equal(t.delivered[0].id,7);assert.equal(t.delivered[0].message.id,'request-1');
 assert.equal(t.delivered[0].message.result.rating,4.2);assert.equal(t.sent.length,0);assert.equal(t.session.jobplanetLinks['50'],undefined);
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
