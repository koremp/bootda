# Supabase 로그인 설정

boot-da 프로젝트: https://supabase.com/dashboard/project/rqsibkflmxdsynxwqdvi
조직: koremp's Org / 리전: 서울 (ap-northeast-2)

## 구현된 기능

- 회원 탈퇴: 대시보드 상단의 **회원 탈퇴**에서 `탈퇴`를 입력하면 본인 계정, 로그인 세션, DB 지원 기록·변경 이력·동기화 내역을 영구 삭제합니다. 완료 후 로그인 화면으로 이동합니다.
- 탈퇴 시 해당 계정의 웹앱 로컬 기록도 정리합니다. Chrome 확장에 저장한 기록과 내려받은 파일은 별도로 삭제해야 하며, Google·Kakao 계정 자체는 삭제되지 않습니다.
- 계정 삭제 DB 함수는 `supabase/account-deletion.sql`, 롤백 가능한 합성 데이터 검증은 `supabase/verify-account-deletion.sql`에 있습니다. 기존 프로젝트에 함수가 이미 적용되어 있으면 다시 생성할 필요가 없습니다.
- Google 및 Kakao OAuth: 브라우저에서 Supabase Auth → 제공자 → `/auth/callback`으로 돌아와 PKCE 코드를 교환합니다.
- 이메일/비밀번호 회원가입 및 로그인. 이메일 인증이 필요한 계정은 인증 메일 확인 후 로그인합니다.
- `/auth/confirm`: 이메일 템플릿의 token_hash를 검증하는 대안 경로입니다.
- 서버에서 `getUser()`로 검증한 사용자만 대시보드 표시. Next.js 16 `proxy.ts`에서 세션 갱신.
- 로그아웃과 계정 변경 감지. 계정별 브라우저 로컬 기록 분리.
- 비밀번호, Google/Kakao client secret, service_role 키를 앱/확장에 보관하지 않습니다.

`.env.local`에 새 프로젝트 URL과 publishable key를 연결했습니다. 이 파일은 Git에서 제외됩니다. 배포 시 `.env.example`의 두 환경변수를 배포 환경에도 넣으세요.

## Supabase Auth 설정

https://supabase.com/dashboard/project/rqsibkflmxdsynxwqdvi/auth/url-configuration

로컬 실행 주소는 `http://127.0.0.1:3000`입니다. localhost와 127.0.0.1을 섞지 마세요.

- Site URL: `http://127.0.0.1:3000`
- Redirect URLs: `http://127.0.0.1:3000/auth/callback`
- token_hash 이메일 템플릿 사용 시: `http://127.0.0.1:3000/auth/confirm`도 추가
- 배포 시 실제 HTTPS 도메인의 Site URL과 동일한 경로의 Redirect URLs 추가

프로젝트 생성 직후 읽기 전용 Auth settings 확인 결과: Email 활성화, Google/Kakao 비활성화, 이메일 인증 필요. 기존 ksl-rag는 변경하지 않았습니다.

## Google

1. Google Auth Platform에서 앱 동의 화면, 대상 및 테스트 사용자를 설정합니다.
2. 웹 애플리케이션용 OAuth client를 생성합니다.
3. Google의 승인된 리디렉션 URI에 다음을 등록합니다.

   `https://rqsibkflmxdsynxwqdvi.supabase.co/auth/v1/callback`

4. Supabase Authentication → Sign In / Providers → Google에서 활성화하고 Google Client ID와 Client Secret을 등록합니다.
5. 로컬 앱에서 Google로 계속하기를 눌러 테스트합니다.

Google client secret은 Supabase 대시보드에만 입력하세요.

## Kakao

1. Kakao Developers에서 앱을 만들고 Web 플랫폼/사이트 도메인에 로컬 및 배포 도메인을 등록합니다.
2. 카카오 로그인을 활성화하고 Redirect URI를 등록합니다.

   `https://rqsibkflmxdsynxwqdvi.supabase.co/auth/v1/callback`

3. 현재 앱은 이메일·닉네임·프로필 사진 동의항목을 요청하지 않습니다. 카카오 앱의 해당 동의항목도 사용 안 함으로 설정하고, Supabase Kakao 제공자에서 Allow users without an email을 켜세요.
4. 카카오 REST API 키와 Client Secret을 Supabase의 Kakao 제공자 설정에 등록하고 활성화합니다.
5. 로컬 앱에서 Kakao로 계속하기를 눌러 테스트합니다.

공급자 콘솔의 redirect URI는 Supabase 주소입니다. Supabase의 Redirect URLs는 Next.js 주소입니다. 두 주소의 용도가 다릅니다.

## 이메일

Supabase Authentication에서 Email 제공자와 이메일 인증 정책을 설정합니다. 회원가입은 `signUp`, 로그인은 `signInWithPassword`를 사용합니다. 앱은 회원가입 비밀번호 최소 8자를 요구하며 서버의 더 강한 정책도 적용됩니다.

기본 인증 메일은 PKCE 코드가 포함된 `/auth/callback`으로 돌아옵니다. 가입에 사용한 브라우저에서 링크를 여세요. 다른 브라우저/기기에서 인증해야 하면 Confirm signup 템플릿을 다음 형태로 구성하고 `/auth/confirm` 경로를 사용하세요.

`{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`

운영에서는 [Supabase SMTP 설정](https://supabase.com/dashboard/project/rqsibkflmxdsynxwqdvi/auth/smtp)에 발송 서비스의 SMTP 인증 정보와 검증된 발신 주소를 등록합니다. [Supabase 기본 발송 서비스](https://supabase.com/docs/guides/auth/auth-smtp)는 프로젝트 팀의 이메일 주소에만 발송하며 프로젝트당 시간당 2통으로 제한됩니다. SMTP를 설정한 뒤 [Auth 발송 한도](https://supabase.com/dashboard/project/rqsibkflmxdsynxwqdvi/auth/rate-limits)를 확인하고, 팀 외부 이메일로 회원가입하여 메일 수신과 인증 링크 완료까지 확인합니다.

## 확장 프로그램과 Next.js 연결

지원 기록은 이제 Supabase DB에 저장됩니다. Chrome 확장 v1.5.0의 계정 연결과 자동 동기화는 [SYNC_SETUP.md](SYNC_SETUP.md)를 참고하세요. JSON / CSV 가져오기도 DB에 저장됩니다. 기존 계정별/로그인 전 로컬 기록은 ‘기존 브라우저 기록 가져오기’로 미리보기 후 가져올 수 있으며 원본은 보존합니다.

## 실행 및 검증

```powershell
ppnpm install --frozen-lockfile
pnpm dev
```

http://127.0.0.1:3000 접속. Google/Kakao 설정을 마친 뒤 실제 OAuth 동의와 복귀, 이메일 가입/인증/로그인, 로그아웃을 각각 확인하세요.

```powershell
pnpm test
pnpm typecheck
pnpm build
node tests/smoke.mjs
node --env-file=.env.local tests/auth-settings.mjs
```

단위 테스트 22개, 타입 검사, 운영 빌드, HTTP smoke(로그인 UI·미인증 리디렉션·잘못된 콜백·fixture), 실제 프로젝트 Auth settings 조회를 수행했습니다. 실제 제공자 로그인 완료는 client secret 설정 전이라 검증할 수 없습니다.

참고: https://supabase.com/docs/guides/auth/server-side/creating-a-client
https://supabase.com/docs/guides/auth/social-sign-in/auth-google
https://supabase.com/docs/guides/auth/social-sign-in/auth-kakao
https://supabase.com/docs/guides/auth/passwords


## 카카오 최소 정보 로그인 변경

`lib/oauth-options.mjs`에서 카카오에만 `queryParams: { scope: '' }`를 적용합니다. Supabase의 기본 카카오 scope(account_email, profile_image, profile_nickname)를 비워 전달합니다. 단순히 `scopes: ''`를 지정하면 기본값이 남습니다. 실제 호스팅 Supabase의 302 Location을 확인해 `kauth.kakao.com`으로 전달되는 scope가 빈 값임을 검증했습니다. PKCE와 OAuth state 처리는 계속 Supabase가 담당합니다.

Supabase Kakao의 **Allow users without an email**은 반드시 활성화하고, 카카오 앱에서 세 동의항목을 **사용 안 함**으로 바꿔주세요. 카카오 앱 자체에서 필수 동의로 설정해두면 scope가 비어 있어도 앱 설정에 따른 동의가 표시될 수 있습니다. 기본 서비스 로그인 동의는 카카오 정책을 따릅니다. 기존에 사용자가 동의한 정보나 Supabase에 저장된 기존 프로필을 삭제하는 변경은 아닙니다. Google과 이메일 로그인은 그대로 유지합니다.


## Google 이메일 최소 요청

Google 로그인은 `queryParams: {scope: 'openid email'}`로 Supabase의 기본 `profile` scope를 대체합니다. 로그인 식별용 `openid`와 이메일만 요청하며 이름/프로필 사진용 `profile`은 요청하지 않습니다. Google의 Client ID나 Redirect URI는 바꿀 필요가 없습니다. 이미 저장된 Supabase 프로필이나 과거 Google 동의 이력을 삭제하는 작업은 아닙니다.

## Vercel 운영 인증 URL 설정값

운영 도메인: https://bootda.my

Supabase Authentication → URL Configuration에서 아래 값을 저장해야 합니다. 이 문서의 값은 설정 지침이며 원격 적용 여부를 보장하지 않습니다.

- Site URL: `https://bootda.my`
- Redirect URLs에 `https://bootda.my/auth/callback` 추가
- token_hash 이메일 인증용 `https://bootda.my/auth/confirm` 추가
- 확장 로그인용 `https://bootda.my/auth/extension/callback` 추가
- 기존 로컬 개발 Redirect URLs는 유지

Google 로그인 후 `job-ledger-psi.vercel.app`으로 이동한다면 위 Site URL과 Redirect URLs를 확인하세요. 앱은 현재 접속 주소를 `redirectTo`로 전달하므로, 앱 코드 변경만으로 Supabase의 이전 기본 주소를 갱신할 수는 없습니다. 이 설정은 Supabase 대시보드에서 별도로 저장해야 합니다.

확장 v1.8.0부터 팝업의 **Google로 로그인하고 동기화 연결**을 사용합니다. Chrome 인증 창에서 Google 로그인 후 창이 자동으로 닫히고 계정이 연결됩니다. 웹앱 탭은 필요하지 않습니다. 확장에는 Supabase 토큰을 전달하거나 저장하지 않으며, 서버에서 PKCE 코드를 교환하고 웹앱 쿠키로 계정을 검증합니다. 로컬 검증 시 해당 로컬 주소의 `/auth/extension/callback`도 Redirect URLs에 추가하세요.

Google·Kakao 제공자 콘솔의 Redirect URI는 기존 Supabase `/auth/v1/callback` 주소를 유지합니다.


## bootda.my 전환 확인

- Supabase Authentication → URL Configuration: Site URL을 `https://bootda.my`로 설정하고 위 세 콜백 URL을 Redirect URLs에 등록합니다.
- Google OAuth 클라이언트의 Authorized redirect URIs는 기존 Supabase `/auth/v1/callback` 주소를 유지합니다. Google Auth Platform의 홈페이지·개인정보처리방침 URL과 승인된 도메인은 `bootda.my` 기준으로 갱신합니다. JavaScript origins를 등록해 사용 중이면 `https://bootda.my`도 추가합니다.
- 이메일 템플릿에 이전 웹앱 주소가 하드코딩되어 있는지 확인합니다. 도메인이 달라져 기존 웹 로그인 쿠키가 공유되지 않으므로 새 주소에서 다시 로그인합니다.
- Vercel에서 `bootda.my`의 HTTPS 연결을 확인합니다. 이전 주소의 리디렉션은 새 확장 버전 배포와 로그인 검증 후 설정합니다.
- Chrome 웹 스토어의 홈페이지·개인정보처리방침 URL을 갱신하고 확장 1.11.30을 배포합니다. 로컬 확장은 새로고침 후 계정을 다시 연결합니다.
