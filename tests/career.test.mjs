import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupCompanies,stageFor,companyInfo} from '../lib/career.mjs';
import {companyUrl,parseCompany,crawlCompany} from '../lib/jobplanet.mjs';
import {normalize,key} from '../shared/core.mjs';
import {packRecord} from '../lib/application-input.mjs';

test('interview rejection is terminal regardless of round or imported wording',()=>{
 for(const status of ['면접 후 불합격','1차 면접 불합격','2차 면접 불합격','컬쳐핏 면접 불합격','기술 면접 탈락']) assert.equal(stageFor(status),'불합격');
 for(const status of ['1차 면접 예정','2차 면접 결과 대기','컬쳐핏 면접 결과 대기']) assert.equal(stageFor(status),'면접예정');
});
test('company grouping preserves distinct applications and only normalizes legal-name formatting',()=>{
 const rows=[normalize({company:'(주)샘플',position:'개발',applicationId:'a'}),normalize({company:'샘플 주식회사',position:'디자인',applicationId:'b'}),normalize({company:'샘플서비스',position:'개발',applicationId:'c'})];
 const groups=groupCompanies(rows);assert.equal(groups.length,2);assert.equal(groups[0].rows.length,2);assert.notEqual(key(rows[0]),key(rows[1]));assert.equal(stageFor('불합격'),'불합격');assert.equal(stageFor('면접 진행'),'면접예정');assert.equal(stageFor('보류'),'기타');
});
test('enrichment survives normalization and mutation without changing application identity',()=>{
 const row=normalize({company:'샘플',position:'개발'}),info={url:'https://www.jobplanet.co.kr/companies/123/reviews',rating:0,reviewCount:0,note:'내가 직접 확인한 메모',state:'ok'};
 const packed=packRecord({...row,jobplanet:info});assert.equal(packed.data.jobplanet.rating,0);assert.equal(packed.data.jobplanet.reviewCount,0);assert.equal(key(row),key(packed.data));assert.throws(()=>packRecord({...row,jobplanet:{rating:6}}));assert.throws(()=>packRecord({...row,jobplanet:{url:'https://evil.example'}}));
});
test('crawler permits only explicit company pages and refuses private hosts, credentials and redirects offsite',()=>{
 assert.equal(companyUrl('https://www.jobplanet.co.kr/companies/123?x=1'),'https://www.jobplanet.co.kr/companies/123');
 for(const url of ['http://www.jobplanet.co.kr/companies/1','https://127.0.0.1/companies/1','https://www.jobplanet.co.kr.evil.example/companies/1','https://a:b@www.jobplanet.co.kr/companies/1','https://www.jobplanet.co.kr:444/companies/1','https://www.jobplanet.co.kr/search?query=a'])assert.throws(()=>companyUrl(url));
});
test('public metadata parser distinguishes zero reviews from missing data and ignores arbitrary page numbers',()=>{
 assert.deepEqual(parseCompany('<h1>샘플</h1><title>샘플 | 기업리뷰 0건, 0.0 리뷰평점</title>'),{state:'ok',name:'샘플',rating:0,reviewCount:0});
 assert.equal(parseCompany('<h1>샘플</h1><p>2026 채용 5건</p>').state,'unavailable');
 assert.equal(parseCompany('<script type="application/ld+json">{"aggregateRating":{"ratingValue":4.2,"reviewCount":12}}</script>').rating,4.2);
});
test('crawler treats denied access differently from absent company pages',async()=>{
 const original=globalThis.fetch;try{
 for(const [status,state] of [[403,'blocked'],[429,'blocked'],[404,'missing'],[500,'unavailable']]){globalThis.fetch=async()=>new Response('',{status});assert.equal((await crawlCompany('https://www.jobplanet.co.kr/companies/123')).state,state);}
 globalThis.fetch=async()=>new Response('',{status:302,headers:{location:'https://evil.example'}});await assert.rejects(()=>crawlCompany('https://www.jobplanet.co.kr/companies/123'));
 }finally{globalThis.fetch=original;}
});

test('personal ratings remain independent of Jobplanet metadata and survive packing',()=>{
 const row=normalize({company:'샘플',position:'개발',applicationId:'personal'});
 for(const personalRating of [0,2.5,5]){
  const data=packRecord({...row,jobplanet:{rating:4.8,personalRating,note:'내 의견',state:'ok'}}).data;
  assert.equal(data.jobplanet.rating,4.8);assert.equal(data.jobplanet.personalRating,personalRating);assert.equal(key(data),key(row));
  assert.equal(normalize(JSON.parse(JSON.stringify(data))).jobplanet.personalRating,personalRating);
 }
 for(const personalRating of [-1,5.1,'wrong',true,Infinity])assert.throws(()=>packRecord({...row,jobplanet:{personalRating}}),/주관적 별점/);
 const cleared=normalize({...row,jobplanet:{rating:4.8,personalRating:undefined}});assert.equal(cleared.jobplanet.rating,4.8);assert.equal(cleared.jobplanet.personalRating,undefined);
});
test('a personal-only application does not hide another application Jobplanet rating',()=>{
 const base={company:'샘플',position:'개발'};
 const info=companyInfo([{...base,jobplanet:{personalRating:0}},{...base,jobplanet:{rating:4.8,url:'https://www.jobplanet.co.kr/companies/123'}}]);
 assert.equal(info.personalRating,0);assert.equal(info.rating,4.8);
});
