// Run after pnpm build. No real accounts or OAuth consent are submitted.
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const reservation=createServer();await new Promise(resolve=>reservation.listen(0,'127.0.0.1',resolve));const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
const base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{stdio:'ignore'});
try {
 let ready=false;
 for(let i=0;i<40;i++){try{const r=await fetch(base+'/login');if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready,'production server must start');
 const board=await fetch(base+'/kanban',{redirect:'manual'});assert.equal(board.status,307);
 const protectedPage=await fetch(base,{redirect:'manual'});assert.equal(protectedPage.status,307);assert.equal(new URL(protectedPage.headers.get('location'),base).pathname,'/login');
 const login=await fetch(base+'/login');const html=await login.text();for(const text of ['Google로 계속하기','이메일','비밀번호'])assert.ok(html.includes(text));
 assert.ok(!html.includes('Kakao로 계속하기'));assert.ok(!html.includes('카카오로 계속하기'));
 assert.ok(html.includes('Chrome 확장과 지원 기록을 동기화하려면'));
 assert.ok(html.includes('확장의 계정 연결 설정에서 로그인 계정을'));
 for(const path of ['/terms','/privacy']){
  assert.ok(html.includes('href="'+path+'"'),'login must link to '+path);
  const policy=await fetch(base+path);assert.equal(policy.status,200);
  const policyHtml=await policy.text();assert.ok(policyHtml.includes('boot.da.good.job@gmail.com'));
  if(path==='/privacy')assert.ok(policyHtml.includes('임도균'));
 }
 const extensionStart=await fetch(base+'/auth/extension?return_url=https://evil.example&state=bad',{redirect:'manual'});assert.equal(extensionStart.status,400);
 const extensionCallback=await fetch(base+'/auth/extension/callback?code=bad',{redirect:'manual'});assert.equal(extensionCallback.status,400);
 const extensionDenied=await fetch(base+'/api/extension/applications',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json','X-Boot-Da-Good-Job':'1'},body:'{}'});assert.equal(extensionDenied.status,403);
 const extensionAnonymous=await fetch(base+'/api/extension/applications',{method:'POST',headers:{Origin:'chrome-extension://'+'a'.repeat(32),'Content-Type':'application/json','X-Boot-Da-Good-Job':'1'},body:JSON.stringify({mode:'import',fromExtension:true,expectedUserId:'not-a-user',records:[]})});assert.equal(extensionAnonymous.status,401);
 assert.ok(!html.includes('Supabase 연결 설정이 필요합니다'),'project must be configured');
 const callback=await fetch(base+'/auth/callback?next=https://evil.example',{redirect:'manual'});assert.equal(callback.status,307);assert.equal(new URL(callback.headers.get('location'),base).pathname,'/login');assert.equal(new URL(callback.headers.get('location'),base).origin,base);
 const confirmation=await fetch(base+'/auth/confirm?token_hash=fake&type=recovery',{redirect:'manual'});assert.equal(new URL(confirmation.headers.get('location'),base).pathname,'/login');
 for(const path of ['/api/account','/api/applications']){const response=await fetch(base+path);assert.equal(response.status,401);assert.match(response.headers.get('cache-control'),/no-store/);}
 const denied=await fetch(base+'/api/applications',{method:'POST',headers:{'Origin':'https://evil.example','Content-Type':'application/json','X-Boot-Da-Good-Job':'1'},body:'{}'});assert.equal(denied.status,403);
 const noSession=await fetch(base+'/api/applications',{method:'POST',headers:{'Origin':base,'Content-Type':'application/json','X-Boot-Da-Good-Job':'1'},body:JSON.stringify({mode:'import',expectedUserId:'attacker',records:[]})});assert.equal(noSession.status,401);
 const crossDelete=await fetch(base+'/api/account',{method:'DELETE',headers:{Origin:'https://evil.example','Content-Type':'application/json','X-Boot-Da-Good-Job':'1'},body:'{}'});assert.equal(crossDelete.status,403);
 const anonymousDelete=await fetch(base+'/api/account',{method:'DELETE',headers:{Origin:base,'Content-Type':'application/json','X-Boot-Da-Good-Job':'1'},body:JSON.stringify({expectedUserId:'not-a-user',confirmation:'탈퇴'})});assert.equal(anonymousDelete.status,401);
 const deletedNotice=await fetch(base+'/login?deleted=1');assert.ok((await deletedNotice.text()).includes('회원 탈퇴가 완료되었습니다.'));
 for(const path of ['/fixtures/saramin.html','/fixtures/wanted.html'])assert.equal((await fetch(base+path)).status,200);
 const anonymousCompanyLink=await fetch(base+'/api/company-link',{method:'POST',headers:{Origin:base,'Content-Type':'application/json','X-Boot-Da-Good-Job':'1'},body:JSON.stringify({company:'샘플',url:'https://www.jobplanet.co.kr/companies/123'})});assert.equal(anonymousCompanyLink.status,401);
 const anonymousLookup=await fetch(base+'/api/jobplanet',{method:'POST',headers:{Origin:base,'Content-Type':'application/json','X-Boot-Da-Good-Job':'1'},body:JSON.stringify({url:'https://www.jobplanet.co.kr/companies/123'})});assert.equal(anonymousLookup.status,401);
 console.log('Auth smoke passed: protected dashboard, login UI, invalid callback, unauthenticated API rejection, cross-origin rejection, fixtures.');
}finally{child.kill();}
