export function oauthOptions(provider,origin){
 const options={redirectTo:new URL('/auth/callback',origin).href};
 // Supabase Kakao adds default scopes even when options.scopes is empty.
 // A singular scope query parameter overrides that provider default.
 if(provider==='kakao')options.queryParams={scope:''};
 if(provider==='google')options.queryParams={scope:'openid email'};
 return options;
}
