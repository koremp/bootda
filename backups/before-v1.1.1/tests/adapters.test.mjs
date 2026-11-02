import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const code=readFileSync(new URL('../extension/extract.js',import.meta.url),'utf8');
function fixture(name,url='http://127.0.0.1:3000/fixtures/'+name+'.html') {const dom=new JSDOM(readFileSync(new URL('../public/fixtures/'+name+'.html',import.meta.url),'utf8'),{url,runScripts:'outside-only'});dom.window.HTMLElement.prototype.getBoundingClientRect=function(){if(this.closest('[hidden]'))return {width:0,height:0};const off=this.closest('[data-application-id="s-003"]');return {width:200,height:40,top:off?2000:100,bottom:off?2040:140,left:0,right:200};};dom.window.eval(code);return dom.window;}
test('saramin fixture collects only visible viewport records',()=>{const w=fixture('saramin');const r=w.extractVisibleApplications();assert.equal(r.records.length,2);assert.equal(r.records[0].company,'샘플테크');w.document.querySelector('.status').textContent='면접예정';assert.equal(w.extractVisibleApplications().records[0].status,'면접예정');w.close();});
test('wanted adapter and unsupported real host fail closed',()=>{const w=fixture('wanted');assert.equal(w.extractVisibleApplications().records[0].source,'wanted');w.close();const real=fixture('wanted','https://www.wanted.co.kr/applications');assert.throws(()=>real.extractVisibleApplications(),/검증/);real.close();});
