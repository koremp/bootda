import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {oauthOptions} from '../lib/oauth-options.mjs';
test('Kakao SDK authorize URL explicitly clears provider scope while retaining PKCE and callback',async()=>{
 const client=createClient('https://test.supabase.co','test-publishable-key',{auth:{flowType:'pkce',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await client.auth.signInWithOAuth({provider:'kakao',options:{...oauthOptions('kakao','http://127.0.0.1:3000'),skipBrowserRedirect:true}});
 assert.equal(error,null);const url=new URL(data.url);
 assert.equal(url.searchParams.get('provider'),'kakao');assert.equal(url.searchParams.has('scope'),true);assert.equal(url.searchParams.get('scope'),'');assert.equal(url.searchParams.has('scopes'),false);
 assert.equal(url.searchParams.get('redirect_to'),'http://127.0.0.1:3000/auth/callback');assert.equal(url.searchParams.get('code_challenge_method'),'s256');assert.ok(url.searchParams.get('code_challenge'));
});
test('Google SDK URL requests only identity and email without profile scope',async()=>{
 const client=createClient('https://test.supabase.co','test-publishable-key',{auth:{flowType:'pkce',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await client.auth.signInWithOAuth({provider:'google',options:{...oauthOptions('google','http://127.0.0.1:3000'),skipBrowserRedirect:true}});
 assert.equal(error,null);const url=new URL(data.url);assert.equal(url.searchParams.get('provider'),'google');
 assert.equal(url.searchParams.get('scope'),'openid email');assert.equal(url.searchParams.has('scopes'),false);assert.equal(url.searchParams.get('code_challenge_method'),'s256');assert.equal(url.searchParams.get('redirect_to'),'http://127.0.0.1:3000/auth/callback');
});
