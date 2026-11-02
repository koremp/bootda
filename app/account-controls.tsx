'use client';
import {useEffect,useState,useRef} from 'react';
import DeleteAccountDialog from './delete-account-dialog';
import {createClient} from '../lib/supabase/client';
export default function AccountControls({email,userId}:{email:string;userId:string}){
 const [error,setError]=useState(''),[deleting,setDeleting]=useState(false);const finishingDeletion=useRef(false);
 useEffect(()=>{const {data:{subscription}}=createClient().auth.onAuthStateChange((event,session)=>{
  if(finishingDeletion.current||deleting)return;
  if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&session?.user.id!==userId))window.location.replace('/login');
 });return ()=>subscription.unsubscribe();},[userId,deleting]);
 async function logout(){const {error}=await createClient().auth.signOut({scope:'local'});if(error){setError('로그아웃하지 못했습니다. 다시 시도해주세요.');return;}window.location.replace('/login');}
 async function deleted(){finishingDeletion.current=true;
  try{localStorage.removeItem('job-ledger.v1.'+userId);}catch{}
  try{await createClient().auth.signOut({scope:'local'});}catch{}
  window.location.replace('/login?deleted=1');
 }
 return <><aside className="account-bar"><span>{email}</span><button onClick={()=>void logout()}>로그아웃</button><button className="danger-link" onClick={()=>setDeleting(true)}>회원 탈퇴</button>{error&&<p role="alert">{error}</p>}</aside>{deleting&&<DeleteAccountDialog email={email} userId={userId} onClose={()=>setDeleting(false)} onDeleted={deleted}/>}</>;
}
