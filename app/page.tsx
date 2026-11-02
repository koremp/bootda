import {redirect} from 'next/navigation';
import {createClient} from '../lib/supabase/server';
import {supabaseConfig} from '../lib/supabase/config';
import Ledger from './ledger';
import AccountControls from './account-controls';
export const dynamic='force-dynamic';
export default async function Page(){
 if(!supabaseConfig())redirect('/login');
 const supabase=await createClient();const {data,error}=await supabase.auth.getUser();
 if(error||!data.user)redirect('/login');
 return <><AccountControls email={data.user.email||'로그인됨'} userId={data.user.id}/><Ledger key={data.user.id} userId={data.user.id}/></>;
}
