import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {preview,merge,key} from '../shared/core.mjs';
const popupCode=readFileSync(new URL('../extension/popup.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/,'');
const extractCode=readFileSync(new URL('../extension/extract.js',import.meta.url),'utf8');
function setup(results,{storage={},tabs=[{id:1}]}={}){
 const w=new JSDOM(readFileSync(new URL('../extension/popup.html',import.meta.url),'utf8'),{url:'https://extension.test',runScripts:'outside-only'}).window;
 w.preview=preview;w.merge=merge;w.key=key;w.eval(extractCode);let writes=0;
 w.chrome={runtime:{getManifest:()=>({version:'1.1.1'})},tabs:{query:async()=>tabs},scripting:{executeScript:async params=>typeof results==='function'?results(params):results},storage:{local:{get:async()=>storage,set:async()=>{writes++;}}}};
 w.eval(popupCode);return {w,writes:()=>writes};
}
test('null, missing and malformed injection results show useful error without saving',async()=>{
 for(const result of [[{result:null}],[],[{result:{records:null}}]]){const {w,writes}=setup(result);await w.document.getElementById('scan').onclick();assert.match(w.document.getElementById('message').textContent,/수집 결과를 받지 못했습니다/);assert.ok(w.document.getElementById('confirm').disabled);assert.equal(writes(),0);w.close();}
});
test('injected serialized function reports original missing-list error instead of null records crash',async()=>{
 const page=new JSDOM('<html></html>',{url:'https://www.saramin.co.kr/',runScripts:'outside-only'}).window;
 const {w}=setup(({func})=>[{result:page.eval(`(${func.toString()})()`)}]);await w.document.getElementById('scan').onclick();assert.match(w.document.getElementById('message').textContent,/목록 구조를 찾지 못했습니다/);assert.ok(w.document.getElementById('confirm').disabled);w.close();page.close();
});
test('valid empty results and null storage remain safe; corrupt storage stops preview',async()=>{
 const empty=setup([{result:{records:[]}}],{storage:null});await empty.w.document.getElementById('scan').onclick();assert.match(empty.w.document.getElementById('message').textContent,/0개/);empty.w.close();
 const corrupt=setup([{result:{records:[]}}],{storage:{records:'broken'}});await corrupt.w.document.getElementById('scan').onclick();assert.match(corrupt.w.document.getElementById('message').textContent,/저장 기록 형식/);corrupt.w.close();
});
test('missing current tab is handled before injection',async()=>{const {w}=setup([],{tabs:[]});await w.document.getElementById('scan').onclick();assert.match(w.document.getElementById('message').textContent,/현재 탭/);w.close();});


test('certificate preview preserves existing interview status and adds new applications',async()=>{
 const row={source:'saramin',applicationId:'10001',company:'샘플',position:'개발',appliedAt:'2026-10-30',status:'지원완료',url:'',notes:''};
 const {w}=setup([{result:{statusUnavailable:true,records:[row,{...row,applicationId:'10002'}]}}],{storage:{records:[{...row,status:'면접예정',notes:'기존 메모'}]}});
 await w.document.getElementById('scan').onclick();
 const items=w.document.querySelectorAll('label.item');assert.equal(items.length,2);
 assert.match(items[0].textContent,/same:.*면접예정/);assert.ok(items[0].querySelector('input').disabled);
 assert.match(items[1].textContent,/new:.*지원완료/);assert.ok(items[1].querySelector('input').checked);w.close();
});

test('navigation explains outdated manifest and unavailable worker',async()=>{
 const {w}=setup([]);await w.document.getElementById('navigate').onclick();assert.match(w.document.getElementById('message').textContent,/manifest.json/);
 w.chrome.runtime.getManifest=()=>({version:'1.4.1',background:{service_worker:'background.js'}});
 w.chrome.runtime.sendMessage=async()=>{throw Error('Could not establish connection. Receiving end does not exist.');};
 await w.document.getElementById('navigate').onclick();assert.match(w.document.getElementById('message').textContent,/백그라운드 수집기에 연결하지 못했습니다/);assert.match(w.document.getElementById('message').textContent,/기존 확장은 삭제하지/);w.close();
});
