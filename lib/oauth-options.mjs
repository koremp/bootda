export function oauthOptions(provider,origin){
 // Temporarily suspend Kakao login while keeping the provider setup reusable.
 if(provider==='kakao')throw new Error('카카오 로그인은 일시 중단되었습니다. 다른 로그인 방법을 이용해주세요.');
 const options={redirectTo:new URL('/auth/callback',origin).href};
 if(provider==='google')options.queryParams={scope:'openid email'};
 return options;
}
