import {loadEnvFile} from 'node:process';
loadEnvFile('.env.local');
const url=new URL('/auth/v1/authorize',process.env.NEXT_PUBLIC_SUPABASE_URL);
url.searchParams.set('provider','kakao');url.searchParams.set('redirect_to','http://127.0.0.1:3000/auth/callback');url.searchParams.set('scope','');
const response=await fetch(url,{redirect:'manual',headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}});
const location=response.headers.get('location');
if(!location){console.log(JSON.stringify({status:response.status,error:await response.text()}));process.exitCode=1;}else{const destination=new URL(location);const scope=destination.searchParams.get('scope');if(destination.host!=='kauth.kakao.com'||scope!=='')throw Error('Supabase did not clear Kakao scope');console.log(JSON.stringify({status:response.status,host:destination.host,scope}));}
