const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const response=await fetch(url+'/auth/v1/settings',{headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}});
if(!response.ok)throw Error('Auth settings HTTP '+response.status);
const settings=await response.json();console.log(JSON.stringify({email:settings.external?.email,google:settings.external?.google,kakao:settings.external?.kakao,emailAutoconfirm:settings.mailer_autoconfirm}));
