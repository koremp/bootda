import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {oauthOptions} from '../lib/oauth-options.mjs';
test('Kakao login is temporarily blocked before starting OAuth',()=>{
 assert.throws(()=>oauthOptions('kakao','http://127.0.0.1:3000'),/카카오 로그인은 일시 중단/);
});
test('Google SDK URL requests only identity and email without profile scope',async()=>{
 const client=createClient('https://test.supabase.co','test-publishable-key',{auth:{flowType:'pkce',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await client.auth.signInWithOAuth({provider:'google',options:{...oauthOptions('google','http://127.0.0.1:3000'),skipBrowserRedirect:true}});
 assert.equal(error,null);const url=new URL(data.url);assert.equal(url.searchParams.get('provider'),'google');
 assert.equal(url.searchParams.get('scope'),'openid email');assert.equal(url.searchParams.has('scopes'),false);assert.equal(url.searchParams.get('code_challenge_method'),'s256');assert.equal(url.searchParams.get('redirect_to'),'http://127.0.0.1:3000/auth/callback');
});
