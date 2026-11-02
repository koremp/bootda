# 실행 검증

2026-11-02 / Windows / Node 24.18.0 / npm 11.16.0

- npm install: 성공, 감사 결과 취약점 0개 (설치 시점).
- npm test: 8개 통과. 실제 브라우저가 아닌 Node/jsdom에서 수행.
- npm run typecheck: 통과.
- npm run build: 통과. Next.js 16.4.3 / 정적 App Router 페이지 생성.
- npm start: 127.0.0.1:3000에서 Ready.
- HTTP smoke: 웹앱 / 사람인 형식 샘플 / 원티드 형식 샘플 각각 HTTP 200 확인 (`node tests/smoke.mjs`, 임시 포트 3107).

실제 사람인/원티드 DOM·약관·로그인 페이지는 확인하지 않았습니다. 실제 Chrome 확장 설치, 권한 팝업, 다운로드와 화면 레이아웃은 자동 검증하지 않았습니다. README의 수동 데모로 확인하세요.

## 1.1.0 추가 검증

- 사용자 제공 HTML 기반 사람인 어댑터 추가. npm test 10개 통과, npm run typecheck 통과.
- 익명 축약 fixture: 날짜 변환, 상태 변경, 숨김 필드 fallback, 필수 필드 누락 제외, 유사 도메인 차단 검증.
- 실제 Chrome의 새 버전 설치/수집 실행은 미검증. 원티드 실제 사이트는 여전히 차단.

## 1.1.1 검증

- 테스트 14개 및 타입 검사 통과.
- null/빈/잘못된 InjectionResult, 함수 직렬화 후 목록 오류 전달, null/손상 저장 데이터, 탭 부재 회귀 검사 포함.
- Chrome 실제 수집 재실행은 미확인.
