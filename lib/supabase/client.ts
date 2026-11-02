import {createBrowserClient} from '@supabase/ssr';
import {supabaseConfig} from './config';
export function createClient(){
 const config=supabaseConfig();if(!config)throw Error('Supabase 환경변수를 설정해주세요.');
 return createBrowserClient(config.url,config.key);
}
