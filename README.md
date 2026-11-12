# 붙다 · BootDa

원티드·잡코리아·사람인에 흩어진 지원 이력을 Chrome 확장으로 수집하고 웹앱에서 한곳에 관리합니다. 붙다 웹앱에서 수집·업로드를 시작하면 연결한 계정에 자동 저장하며, 확장 팝업에서는 미리보고 선택한 기록을 저장할 수 있습니다. CSV·JSON 가져오기와 직접 입력도 지원합니다.

운영 주소: https://bootda.my

## 주요 기능

- 지원 기록 검색, 정렬, 직접 추가·편집, 개별·선택·전체 삭제
- 지원 상태를 관리하는 칸반 보드(`/kanban`)
- 회사별 묶음 및 지원일별 기록 보기
- CSV·JSON 가져오기 미리보기와 CSV 내보내기
- 회사별 잡플래닛 URL 연결, 평점·리뷰 수·개인 메모 관리
- Google 및 이메일/비밀번호 로그인, 로그아웃, 회원 탈퇴
- Chrome 확장을 통한 사람인·잡코리아·원티드 지원내역 수집과 승인 후 계정 동기화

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

### 문의하기 Google Forms 설정

문의 버튼은 `NEXT_PUBLIC_CONTACT_FORM_URL`에 지정한 Google Forms 응답자 링크를 새 탭으로 엽니다 (`rel="noopener noreferrer"`). `.env.example`에 실제 응답자 URL이 들어 있습니다. 로컬에서는 `.env.local`에, 운영에서는 Vercel 프로젝트 환경 변수에 같은 값을 설정하세요. 편집용 `/edit` 링크 대신 `/viewform` 응답자 링크를 사용하세요.

`NEXT_PUBLIC_` 값은 빌드 시 고정되므로 변경 후 다시 빌드하고 배포해야 합니다. 값이 없으면 `/contact`에서 문의 폼 미설정 안내와 운영팀 이메일을 표시합니다. 기존 `/contact` 방문자도 설정된 Google Forms 링크를 열 수 있습니다. 기존 이메일 발송 API와 양식 코드는 보존하지만 문의 화면에서는 사용하지 않습니다.

## Chrome 확장

현재 확장 소스 버전은 **1.11.34**입니다. 웹앱 배포 및 [인증 URL 설정](AUTH_SETUP.md)이 필요합니다.

1. Chrome의 `chrome://extensions`에서 개발자 모드를 켭니다.
2. **압축해제된 확장 프로그램 로드**로 이 저장소의 `extension` 폴더를 선택합니다.
3. 확장 팝업의 **처음 사용하시나요? 사용 순서 보기**를 따라 수집합니다. 계정이 연결되지 않은 경우 로컬 저장 후 JSON 내보내기로 웹앱에 가져올 수 있습니다. 최초 계정 연결이 필요하면 Chrome의 이 확장 **확장 프로그램 옵션**에서 웹앱 계정을 확인해 연결하세요.
4. 수집할 채용 사이트에 로그인한 뒤 확장 팝업 상단에서 **원티드·사람인·잡코리아** 중 원하는 사이트를 체크하고 **선택한 사이트 수집하기**를 누릅니다. 사이트를 순서대로 수집하고 현재 수집 건수와 프로그레스바를 표시합니다. 사이트에서 전체 건수를 확인할 수 있는 경우 현재/전체 건수도 표시합니다. 팝업을 닫아도 계속되며, 완료 후 다시 열어 저장할 항목을 확인하고 **선택 항목 저장 및 동기화**를 누릅니다.

승인한 기록은 확장 로컬 저장소에 보관하고 연결 계정에 동기화합니다. 확장에서 로그인하면 웹앱 탭을 열어둘 필요가 없습니다. 전송에 실패하면 해당 계정의 대기 목록에 보관합니다. 연결 및 재전송 방법은 [SYNC_SETUP.md](SYNC_SETUP.md)를 참고하세요.

팝업 상단의 사이트별 수집은 기존 지원이력을 만나면 자동으로 마치고 그 전에 찾은 새 기록만 남깁니다. 연결 계정이 있으면 웹앱 기록도 비교하며, 연결하지 않았으면 확장에 저장한 기록만 비교합니다. 최신 지원순 목록을 기준으로 사용하세요. 기존 기록의 상태 변경도 가져오려면 지원내역 탭에서 **현재 열린 페이지에서 수집하기**의 수집 버튼을 사용하세요.

체크박스로 시작한 수집의 완료 결과와 중지 전까지 처리한 기록은 확장에 계정별로 자동 보관합니다. 별도의 저장 버튼을 누르기 전에도 다음 수집에서 이미 읽은 항목을 건너뜁니다. 중단된 수집은 미처 읽지 않은 페이지까지 진행할 수 있도록 완료된 수집과 구분합니다. 보관 결과는 팝업에서 다시 확인할 수 있으며, 확인 후 저장·동기화한 기록만 웹앱으로 전송합니다. JSON 내보내기와 확장 기록 삭제는 자동 보관 결과도 포함합니다.

확장을 갱신할 때는 기존 설치를 제거하지 말고 파일 교체 후 확장을 새로고침하세요. 웹앱 탭도 새로고침해야 변경된 연결 기능이 반영됩니다. 배포 파일은 [GitHub Releases](https://github.com/koremp/boot-da-good-job/releases)에서 제공합니다. ZIP 파일은 저장소에서 관리하지 않습니다.

회사명을 우클릭해 **잡플래닛에서 찾아 연결**을 선택하면 검색 탭이 열립니다. 원하는 기업 페이지에서 **이 기업 페이지 연결하기**를 눌러 확정합니다.

## 확장 배포

`extension/manifest.json`의 버전과 [릴리스 노트](docs/extension-release-notes.md)를 갱신하고 PR을 올립니다. 머지된 커밋에 버전과 일치하는 `extension-v<버전>` 태그를 푸시하면 GitHub Actions가 검증 후 확장 ZIP을 GitHub Releases에 게시합니다. 스토어 자동 게시를 활성화하면 같은 ZIP을 Chrome 웹 스토어 심사에도 제출합니다.

```powershell
git tag extension-vX.Y.Z COMMIT_SHA
git push origin extension-vX.Y.Z
```

`X.Y.Z`를 manifest 버전으로, `COMMIT_SHA`를 `main`에 머지된 배포 커밋의 SHA로 바꿉니다. 작업 폴더의 미커밋 변경은 배포되지 않습니다. 태그 버전과 manifest 버전이 다르면 배포가 실패합니다.

로컬 패키지 확인은 다음 명령으로 실행합니다. 결과는 Git에서 제외되는 `dist/`에 생성되며, ZIP 최상위에 `manifest.json`이 들어갑니다.

```powershell
powershell -File scripts/package-extension.ps1
```

사용자는 [Chrome 웹 스토어의 붙다 · BootDa](https://chromewebstore.google.com/detail/dohejenhfphmhngnlcjbjigbgfpodglj)에서 설치할 수 있습니다. GitHub에서 받은 ZIP은 압축을 풀어 개발자 모드에서 로드할 수 있습니다.

### Chrome 웹 스토어 자동 게시 설정

1. Google Cloud에서 Chrome Web Store API를 활성화하고, 서비스 계정을 Chrome 웹 스토어 개발자 대시보드의 게시자 계정에 연결합니다. 대시보드의 **게시자 → 설정**에서 게시자 ID를 확인합니다. [서비스 계정 설정](https://developer.chrome.com/docs/webstore/service-accounts) · [게시자 ID 확인](https://developer.chrome.com/docs/webstore/using-api/#obtain-your-publisher-id)
2. GitHub Actions용 Workload Identity Federation 공급자를 만들고, 해당 저장소의 워크플로가 서비스 계정을 가장할 수 있도록 `roles/iam.workloadIdentityUser`를 부여합니다. 공급자 조건에서 `koremp/bootda`의 `repository_id`와 `refs/tags/extension-v`로 시작하는 `ref`, `.github/workflows/extension-release.yml`의 `workflow_ref`로 대상을 제한합니다. GitHub 태그 규칙에서 `extension-v*` 태그의 생성·변경 권한을 릴리스 담당자로 제한합니다. [Workload Identity Federation 설정](https://github.com/google-github-actions/auth#preferred-workload-identity-federation)
3. GitHub 저장소의 **Settings → Secrets and variables → Actions → Variables**에 아래 값을 설정합니다. 앞의 세 값을 등록한 뒤 `CHROME_WEB_STORE_ENABLED`를 `true`로 설정합니다. 워크플로는 서비스 계정 키 파일 대신 단기 토큰을 사용합니다.

| 변수 | 값 |
| --- | --- |
| `CHROME_WEB_STORE_WIF_PROVIDER` | `projects/.../locations/global/workloadIdentityPools/.../providers/...` 형식의 공급자 이름 |
| `CHROME_WEB_STORE_SERVICE_ACCOUNT` | 개발자 대시보드에 연결한 서비스 계정 이메일 |
| `CHROME_WEB_STORE_PUBLISHER_ID` | 개발자 대시보드의 게시자 ID |
| `CHROME_WEB_STORE_ENABLED` | 스토어 제출을 활성화하려면 `true` |

스토어 심사를 통과하면 새 버전이 자동으로 공개됩니다. GitHub Releases 게시 후 스토어 작업만 실패했다면 Actions에서 **Re-run failed jobs**를 선택합니다. 업로드는 성공했지만 제출에 실패했고 같은 버전의 재업로드가 거절된다면, 개발자 대시보드에서 업로드된 버전을 확인한 뒤 해당 초안을 제출합니다. 이미 다른 버전이 심사 중이거나 게시 대기 중이면 해당 제출을 처리한 뒤 다시 실행합니다.

## 데이터와 수집 범위

- 지원 ID가 있으면 출처와 지원 ID로 중복을 비교합니다. ID가 없으면 출처·회사·직무·지원일 조합을 사용합니다.
- 같은 회사의 여러 지원은 별도 기록으로 유지합니다. 회사명 묶음은 법인 식별을 보장하지 않습니다.
- 가져오기에서는 기존 편집 값과 메모를 보존합니다. 확장 수집은 사용자가 웹앱에서 직접 수정한 상태도 보존합니다.
- CSV는 `source,applicationId,company,position,appliedAt,status,url,notes` 열을 사용합니다. 기업 정보와 변경 이력은 포함하지 않습니다.
- CSV·JSON 가져오기는 최대 2MB, 5,000행입니다. CSV 내보내기에는 수식 실행 방어 처리가 적용됩니다.
- 사람인은 제공된 HTML 구조를 기준으로 지원합니다. 지원내역의 페이지 이동 수집과 구직활동 확인서의 현재 페이지 수집을 지원하며, 실제 로그인된 Chrome에서의 전체 동작은 별도 확인이 필요합니다.
- 원티드는 제공된 HTML 구조를 기준으로 지원 현황의 여러 페이지를 이동하며 수집합니다.
- 잡플래닛은 Chrome 확장으로 로그인된 브라우저에서 기업을 검색하고, 사용자가 확인한 기업의 별점·리뷰 수·회사 로고를 가져옵니다. 리뷰 본문은 수집하지 않으며 수동 입력도 지원합니다. 실제 로그인 계정의 전체 저장 흐름은 별도 검증이 필요합니다.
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

## 후속 작업: 가입 동의와 공개 정책

가입 동의 및 정책 문서는 별도 후속 작업으로 남아 있습니다. 이번 배포 변경에는 미완성 정책 푸터·가입 확인 도우미·빈 마이그레이션을 포함하지 않습니다. 현재 로그인 흐름은 유지됩니다.

- 운영자명, 개인정보 문의 이메일, 실제 처리위탁·국외 이전·로그 및 백업 보유기간을 확인해야 합니다. 미확정 정보는 임의로 작성하지 않습니다.
- 이용약관과 개인정보처리방침을 로그인 전에도 읽을 수 있는 공개 페이지로 만들고, 푸터와 가입 동의 화면에 연결해야 합니다.
- Google 신규 가입과 탈퇴 후 재가입은 명시적인 서비스 가입 동의를 요구하도록 구현해야 합니다. 인증 성공과 서비스 가입 완료를 구분하고, 동의 전에는 페이지와 API 모두에서 기록 접근을 제한해야 합니다.
- 기존 회원을 새 약관에 동의한 것으로 기록하지 않으며, 탈퇴 시 동의 이력을 삭제하고 재가입에는 다시 동의를 받아야 합니다.
- 동의 취소·재접속·계정 변경·중복 제출을 처리하고, 정보가 확정되기 전 정책 문서는 초안으로 취급해야 합니다.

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

### 잡코리아 가져오기

로그인 후 `https://www.jobkorea.co.kr/User/ApplyMng`에서 조회 기간을 설정하고 확장의 **지원 기록 미리보기**를 누르세요. 조회 기간·검색어·필터를 유지하면서 페이지 목록을 자동으로 따라가 전체 지원이력을 읽습니다. 미리보기가 실패하면 **페이지 이동하며 전체 수집**을 사용하세요. 이 방식은 팝업을 닫아도 계속됩니다. 최대 100페이지까지 수집하며, 실패하면 불완전한 결과를 저장하지 않고 중단합니다. 회사명, 공고명, 원래 지원일, 지원완료/지원취소 상태, 지원 ID, 공고 링크만 가져옵니다. 취소일과 열람일, 공고 마감 상태, 추천공고, 이력서와 개인 정보는 가져오지 않습니다. 사용자 제공 HTML 구조를 바탕으로 검증했으며 실제 로그인 브라우저에서 최종 확인이 필요합니다.


### 원티드 가져오기

로그인 후 `https://www.wanted.co.kr/status/applications/applied`에서 조회 조건을 설정하고 확장의 **지원 기록 미리보기** 또는 **페이지 이동하며 전체 수집**을 누르세요. 첫 페이지부터 `page`와 `offset`을 함께 변경하며 수집하고, 검색어·기간·페이지 크기는 유지합니다. 팝업을 닫아도 계속되며 마지막 페이지까지 읽은 뒤 선택한 항목만 저장·동기화합니다. 최대 100페이지이며, 불완전한 행·로그인 이동·반복 페이지·실패가 발생하면 결과를 버리고 중단합니다.

회사명, 포지션, 지원일, 진행상태를 수집하고 각 회사명을 클릭해 팝업의 공고 URL(`/wd/번호`)을 가져옵니다. 팝업을 닫은 뒤 다음 행을 처리하며 현재 페이지의 공고 링크를 모두 확보한 후 다음 페이지로 이동합니다. 다음 페이지 버튼이 비활성화되면 종료합니다. 수집 중에는 해당 탭을 조작하지 마세요. 지원 ID가 없어 회사명·포지션·지원일로 기록을 구분합니다. 팝업 링크가 없거나 여러 개이거나 닫기 버튼을 찾지 못하면 오류를 표시하고 중단합니다. 같은 날 같은 회사의 같은 포지션에 여러 번 지원했다면 하나로 합쳐집니다. 사용자 제공 HTML과 모의 페이지 이동으로 검증했으며 실제 로그인 브라우저에서 최종 확인이 필요합니다. 업데이트 후 Chrome 확장 관리에서 새로고침하고 원티드 사이트 접근 권한을 확인하세요.

### 잡플래닛 화면에서 회사 선택하기

사이트에서 **잡플래닛 평점 검색**을 누르면 붙다 확장의 설치·연결 상태를 확인합니다. 확장을 확인할 수 없으면 설치·활성화 안내와 설치 링크를 표시합니다.

연결되어 있으면 잡플래닛의 기업 검색 탭을 엽니다. 로그인한 잡플래닛 계정을 그대로 사용합니다. 검색 화면에서 회사명과 별점을 확인한 뒤 해당 회사 카드를 선택하세요. 상세 기업 페이지에서도 **이 회사가 맞아요 · 별점 저장**으로 확인할 수 있습니다. 연속 검색은 같은 탭에서 다음 회사로 이어집니다. 선택한 별점은 검색을 시작한 사이트의 같은 회사 지원 기록에 저장됩니다. `(주)`, `주식회사` 등으로 다시 검색할 수 있으며, 해당 회사가 없으면 **해당하는 회사가 없어요**를 선택할 수 있습니다.

검색을 시작한 웹앱 탭은 열어두세요. 회사 선택은 20분 안에 완료해야 하며, 웹앱 계정이 변경되면 선택 결과를 전달하지 않습니다. 리뷰 본문은 수집하지 않습니다. 별점과 리뷰 수, 회사 로고를 저장합니다. 확장 소스를 업데이트한 후에는 확장과 웹앱 페이지를 새로고침해야 합니다.

회사 로고가 없는 기존 기록은 지원 내역을 다시 수집하면 보충됩니다. 기존 DB에는 `supabase/migrations/20261104015138_import_company_logos.sql`을 적용해야 합니다. 신규 DB용 스키마에도 반영되어 있습니다.
