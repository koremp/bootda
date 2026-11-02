'use client';
import {useState,type FormEvent} from 'react';
import {createClient} from '../../lib/supabase/client';
import {oauthOptions} from '../../lib/oauth-options.mjs';
export default function LoginForm({configured,callbackError}:{configured:boolean;callbackError:boolean}){
 const [mode,setMode]=useState<'login'|'signup'>('login'),[busy,setBusy]=useState(false),[message,setMessage]=useState(callbackError?'로그인을 완료하지 못했습니다. 다시 시도해주세요.':''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 async function oauth(provider:'google'|'kakao'){
  setBusy(true);setMessage('');try{const {error}=await createClient().auth.signInWithOAuth({provider,options:oauthOptions(provider,window.location.origin)});if(error)throw error;}catch{setMessage('소셜 로그인을 시작하지 못했습니다. 잠시 후 다시 시도하거나 다른 로그인 방법을 이용해주세요.');setBusy(false);}
 }
 async function submit(event:FormEvent){
  event.preventDefault();setBusy(true);setMessage('');
  try{
   const supabase=createClient();
   if(mode==='signup'){
    const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+'/auth/callback'}});if(error)throw error;
    if(!data.session){setMessage('가입이 가능한 주소라면 확인 메일이 발송됩니다. 메일의 인증 링크를 누른 뒤 로그인해주세요.');setPassword('');return;}
   }else{const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;}
   window.location.assign('/');
  }catch{setMessage(mode==='signup'?'가입하지 못했습니다. 비밀번호 정책과 이메일 주소를 확인하고 잠시 후 다시 시도해주세요.':'로그인하지 못했습니다. 이메일·비밀번호와 이메일 인증 여부를 확인해주세요.');}finally{setBusy(false);}
 }
 return <section className="auth-card">
 {!configured&&<p role="alert" className="error">Supabase 연결 설정이 필요합니다. 프로젝트의 .env.local에 URL과 publishable key를 입력해주세요.</p>}
 <div className="social-buttons"><button disabled={!configured||busy} onClick={()=>void oauth('google')}>Google로 계속하기</button><button className="kakao" disabled={!configured||busy} onClick={()=>void oauth('kakao')}>Kakao로 계속하기</button></div>
 <hr/><h2>이메일 {mode==='login'?'로그인':'회원가입'}</h2>
 <form onSubmit={submit}><label>이메일<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>비밀번호<input type="password" autoComplete={mode==='login'?'current-password':'new-password'} required minLength={mode==='signup'?8:1} value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={!configured||busy} type="submit">{busy?'처리 중…':mode==='login'?'로그인':'회원가입'}</button></form>
 <button disabled={busy} onClick={()=>{setMode(mode==='login'?'signup':'login');setMessage('');setPassword('');}}>{mode==='login'?'이메일로 회원가입':'이미 계정이 있나요? 로그인'}</button>
 {message&&<p role="status">{message}</p>}
 </section>;
}
