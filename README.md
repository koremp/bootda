# 붙다-굿잡 · BootDa, Good Job

취업 지원 내역을 모아 관리하는 Next.js 웹앱과 Chrome 확장 프로그램입니다. 지원 기록은 로그인한 계정의 Supabase DB에 저장하며, 확장에서 미리보고 승인한 기록을 웹앱에 동기화합니다.

운영 주소: https://boot-da-good-job.vercel.app

## 주요 기능

- 지원 기록 검색, 정렬, 직접 추가·편집, 개별·선택·전체 삭제
- 지원 상태를 관리하는 칸반 보드(`/kanban`)
- 회사별 묶음 및 지원일별 기록 보기
- CSV·JSON 가져오기 미리보기와 CSV 내보내기
- 회사별 잡플래닛 URL 연결, 평점·리뷰 수·개인 메모 관리
- Google 및 이메일/비밀번호 로그인, 로그아웃, 회원 탈퇴
- Chrome 확장을 통한 사람인 지원내역 수집과 승인 후 계정 동기화

카카오 로그인은 현재 화면에서 임시 제외되어 있습니다. Supabase 제공자 설정과 기존 계정은 별개입니다.

## 개발 환경과 실행

- Node.js 24
- pnpm 9.15.9
- Next.js 16 / React 19 / TypeScript
- Tailwind CSS v4 / shadcn/ui
- Supabase Auth 및 PostgreSQL

```powershell
pnpm install --frozen-lockfile
```

`.env.example`을 참고해 `.env.local`을 설정하고, Supabase 인증 URL을 실행 환경에 맞게 등록합니다. 자세한 설정은 [AUTH_SETUP.md](AUTH_SETUP.md)를 참고하세요.

```powershell
pnpm dev
```

로컬 주소는 `http://127.0.0.1:3000`입니다. 로그인과 확장 연결에 사용하는 호스트를 동일하게 유지하세요.

운영 빌드는 다음과 같이 실행합니다. 개발 서버와 같은 포트에서 동시에 실행하지 마세요.

```powershell
pnpm build
pnpm start
```

## Chrome 확장

현재 확장 버전은 **1.7.1**입니다.

1. Chrome의 `chrome://extensions`에서 개발자 모드를 켭니다.
2. **압축해제된 확장 프로그램 로드**로 이 저장소의 `extension` 폴더를 선택합니다.
3. 웹앱에 로그인하고 확장의 계정 연결 화면에서 대상 계정을 확인해 연결합니다.
4. 사람인 지원내역에서 수집을 실행한 뒤 미리보기에서 저장할 항목을 승인합니다.

승인한 기록은 확장 로컬 저장소에 보관하고 연결 계정에 동기화합니다. 웹앱 탭이 닫히거나 전송에 실패하면 해당 계정의 대기 목록에 보관합니다. 연결 및 재전송 방법은 [SYNC_SETUP.md](SYNC_SETUP.md)를 참고하세요.

확장을 갱신할 때는 기존 설치를 제거하지 말고 파일 교체 후 확장을 새로고침하세요. 웹앱 탭도 새로고침해야 변경된 연결 기능이 반영됩니다. 배포 파일은 [GitHub Releases](https://github.com/koremp/boot-da-good-job/releases)에서 제공합니다. ZIP 파일은 저장소에서 관리하지 않습니다.

회사명을 우클릭해 **잡플래닛에서 찾아 연결**을 선택하면 검색 탭이 열립니다. 원하는 기업 페이지에서 **이 기업 페이지 연결하기**를 눌러 확정합니다.

## 확장 배포

`extension/manifest.json`의 버전을 변경한 뒤, 검증한 소스와 배포 설정을 커밋하고 GitHub에 올립니다. 버전과 일치하는 태그를 푸시하면 GitHub Actions가 확장 ZIP을 생성해 Releases에 게시합니다.

```powershell
git tag extension-v1.7.1
git push origin extension-v1.7.1
```

태그는 반드시 배포할 커밋을 가리켜야 합니다. 작업 폴더의 미커밋 변경은 배포되지 않습니다. 태그 버전과 manifest 버전이 다르면 배포가 실패합니다.

로컬 패키지 확인은 다음 명령으로 실행합니다. 결과는 Git에서 제외되는 `dist/`에 생성되며, ZIP 최상위에 `manifest.json`이 들어갑니다.

```powershell
powershell -File scripts/package-extension.ps1
```

GitHub에서 받은 ZIP은 압축 해제 후 개발자 모드로 설치합니다. Chrome 웹 스토어를 통한 설치 및 자동 업데이트를 제공하려면 개발자 계정 등록, 스토어 소개·이미지·개인정보 관련 정보 준비, ZIP 업로드와 심사가 필요합니다. 현재 스토어 등록과 공개 설치 링크는 준비되지 않았습니다. [공식 등록 안내](https://developer.chrome.com/docs/webstore/publish)를 참고하세요.

## 데이터와 수집 범위

- 지원 ID가 있으면 출처와 지원 ID로 중복을 비교합니다. ID가 없으면 출처·회사·직무·지원일 조합을 사용합니다.
- 같은 회사의 여러 지원은 별도 기록으로 유지합니다. 회사명 묶음은 법인 식별을 보장하지 않습니다.
- 가져오기에서는 기존 편집 값과 메모를 보존합니다. 확장 수집은 사용자가 웹앱에서 직접 수정한 상태도 보존합니다.
- CSV는 `source,applicationId,company,position,appliedAt,status,url,notes` 열을 사용합니다. 기업 정보와 변경 이력은 포함하지 않습니다.
- CSV·JSON 가져오기는 최대 2MB, 5,000행입니다. CSV 내보내기에는 수식 실행 방어 처리가 적용됩니다.
- 사람인은 제공된 HTML 구조를 기준으로 지원합니다. 지원내역의 페이지 이동 수집과 구직활동 확인서의 현재 페이지 수집을 지원하며, 실제 로그인된 Chrome에서의 전체 동작은 별도 확인이 필요합니다.
- 원티드는 로컬 샘플 전용입니다.
- 잡플래닛은 연결한 기업의 공개 페이지에서 평점·리뷰 수를 조회합니다. 로그인·유료 리뷰 본문은 수집하지 않습니다. 기존 실요청은 HTTP 403으로 차단되어 실데이터 수집 성공은 확인되지 않았습니다. 수동 입력도 지원합니다.
- 회원 탈퇴와 별개로 확장의 로컬 기록 및 내려받은 CSV·JSON 파일은 직접 삭제해야 합니다.

## 검증

```powershell
pnpm test
pnpm test:unit
pnpm test:ui
pnpm typecheck
pnpm build
```

브라우저 통합 검증:

```powershell
pnpm exec playwright install chromium
pnpm test:e2e
```

E2E는 `tests/e2e-app`의 격리된 앱에서 제품 컴포넌트를 실행하고 API 응답을 모의합니다. 실제 사용자 계정이나 운영 DB를 수정하지 않습니다. 실패 결과는 `test-results/`, HTML 보고서는 `playwright-report/`에 생성됩니다.

운영 빌드의 인증 및 API HTTP 검증은 `node tests/smoke.mjs`로 실행합니다. 위 명령은 검증 방법이며 현재 작업본의 통과 결과를 의미하지 않습니다.

## 현재 진행 상태

2026-11-03 기준, 로그인·가입 동의 및 공개 정책 페이지 작업은 미완성 상태입니다. 아래 항목을 완료하고 검증하기 전에는 해당 변경을 배포하지 않습니다.

- 공통 푸터에 `/terms`, `/privacy` 링크가 있으나 대상 페이지는 아직 없습니다.
- `lib/signup.ts`의 가입 상태 확인·접근 제한 도우미는 화면과 API에 연결되지 않았으며, 필요한 DB 함수도 아직 없습니다.
- `lib/legal.ts`에는 운영자·문의처·인프라 정보 준비 여부를 확인하는 기초 코드가 있습니다. 환경변수 설정 안내는 아직 반영되지 않았습니다.
- 가입 동의용 마이그레이션 파일은 생성만 되어 있으며 SQL 작성과 원격 적용은 하지 않은 것으로 인계되어 있습니다.
- 2026-11-03 회귀 테스트 48개, 단위 테스트 38개, 화면 통합 검증, 타입 검사와 운영 빌드가 통과했습니다. 가입 동의 흐름은 여전히 미완성이며 웹앱 배포와 원격 DB 적용은 하지 않았습니다.

남은 작업은 운영자명, 개인정보 문의 이메일, 실제 처리위탁·국외 이전·로그 및 백업 보유기간을 확인한 뒤 정책 문서와 가입 동의 흐름을 완성하는 것입니다. 미확정 정보는 임의로 작성하지 않습니다.

Google 신규 가입과 탈퇴 후 재가입은 명시적인 서비스 가입 동의를 요구하도록 구현해야 합니다. 인증 성공과 가입 완료를 구분하고, 동의 전에는 페이지와 API 모두에서 기록 접근을 제한해야 합니다. 기존 회원을 새 약관에 동의한 것으로 기록하지 않으며, 탈퇴 시 동의 이력 삭제도 처리해야 합니다. 정보가 확정되기 전 정책 문서는 초안으로 취급합니다.

## 유지보수 참고

- 인증 설정: [AUTH_SETUP.md](AUTH_SETUP.md)
- 확장 및 DB 동기화: [SYNC_SETUP.md](SYNC_SETUP.md)
- 새 DB 환경용 스키마: `supabase/schema.sql`
- 기존 DB 변경 파일: `supabase/migrations/`
- 공통 기록 처리 로직: `shared/core.mjs`

공통 기록 처리 로직을 수정하면 확장 사본도 갱신해야 합니다. 테스트에서 두 파일의 일치 여부를 확인합니다.

```powershell
Copy-Item shared/core.mjs extension/core.mjs
```

Next.js 코드를 수정하기 전에는 [AGENTS.md](AGENTS.md)의 안내에 따라 설치된 `node_modules/next/dist/docs/`에서 관련 문서를 확인하세요.
