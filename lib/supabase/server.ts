import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import {supabaseConfig} from './config';
export async function createClient(){
 const config=supabaseConfig();if(!config)throw Error('Supabase 환경변수를 설정해주세요.');
 const store=await cookies();
 return createServerClient(config.url,config.key,{cookies:{getAll:()=>store.getAll(),setAll(values){
  try{values.forEach(({name,value,options})=>store.set(name,value,options));}catch{/* Server Components use proxy for session refresh. */}
 }}});
}
