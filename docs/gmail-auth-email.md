# Gmail API로 Supabase 인증 메일 발송

BootDa는 Supabase Auth에서 인증 링크를 만들고 `send-auth-email` Edge Function에서 Gmail API로 메일을 보냅니다. 웹앱의 가입 화면과 `/auth/callback`을 그대로 사용합니다.

1. Google Cloud 프로젝트에서 Gmail API를 활성화합니다. OAuth 클라이언트를 만들고 발송 전용 Gmail 계정으로 `https://www.googleapis.com/auth/gmail.send`만 승인합니다. 오프라인 액세스로 refresh token을 받습니다. Google OAuth Playground를 쓴다면 전용 Web 클라이언트에 `https://developers.google.com/oauthplayground`를 리디렉션 URI로 등록하고 **Use your own OAuth credentials**를 선택합니다. 외부 앱이 테스트 상태이면 Gmail 권한의 refresh token은 7일 후 만료됩니다. 운영 연결 전에 게시 및 검증 요건을 확인합니다.
2. Supabase의 [Edge Function Secrets](https://supabase.com/dashboard/project/rqsibkflmxdsynxwqdvi/functions/secrets)에 `GMAIL_SENDER_EMAIL`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`을 입력합니다. 값은 채팅이나 Git에 남기지 않습니다. `SUPABASE_URL`은 Edge Runtime에서 제공합니다.
3. [Auth Hooks](https://supabase.com/dashboard/project/rqsibkflmxdsynxwqdvi/auth/hooks)에서 Send Email HTTP Hook의 URL에 `https://rqsibkflmxdsynxwqdvi.supabase.co/functions/v1/send-auth-email`을 입력합니다. 생성한 Hook secret을 `SEND_EMAIL_HOOK_SECRET`으로 Edge Function Secrets에 저장한 뒤 Hook을 활성화합니다. 함수는 Supabase의 웹훅 서명을 검증하므로 Edge Gateway의 JWT 검증을 끈 상태로 배포합니다.
4. [BootDa 로그인](https://boot-da.vercel.app/login)을 로그아웃 상태에서 열고, 본인이 수신할 수 있는 신규 이메일로 가입합니다. 인증 메일이 도착하면 가입을 요청한 브라우저에서 링크를 열어 워크스페이스가 표시되는지 확인합니다. Google 외의 이메일에서도 같은 절차로 확인합니다.

운영에서 발송이 실패하면 Supabase Auth 및 Edge Function 로그와 Gmail 발송 계정의 권한 상태를 확인합니다. Hook을 비활성화하면 Supabase의 기존 메일 발송 설정이 다시 적용됩니다.

- [Supabase Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)
- [Google OAuth 오프라인 액세스](https://developers.google.com/identity/protocols/oauth2/web-server#offline)
- [Google OAuth 갱신 토큰 만료 조건](https://developers.google.com/identity/protocols/oauth2#expiration)
