import {redirect} from 'next/navigation';
import {createClient} from '../../lib/supabase/server';
import {supabaseConfig} from '../../lib/supabase/config';
import LoginForm from './login-form';
export const dynamic='force-dynamic';
export default async function LoginPage({searchParams}:{searchParams:Promise<{error?:string;deleted?:string}>}){
 const configured=Boolean(supabaseConfig());
 if(configured){const supabase=await createClient();const {data}=await supabase.auth.getUser();if(data.user)redirect('/');}
 const params=await searchParams;
 return <main className="auth-page"><header><span>JOB LEDGER</span><h1>지원 기록을 한곳에.</h1><p>Google, Kakao 또는 이메일로 로그인하세요.</p></header>{params.deleted==='1'&&<p role="status">회원 탈퇴가 완료되었습니다.</p>}<LoginForm configured={configured} callbackError={params.error==='callback'}/></main>;
}
