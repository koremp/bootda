# 실행 검증

2026-11-02 / Windows / Node 24.18.0 / npm 11.16.0

- npm install: 성공, 감사 결과 취약점 0개 (설치 시점).
- npm test: 8개 통과. 실제 브라우저가 아닌 Node/jsdom에서 수행.
- npm run typecheck: 통과.
- npm run build: 통과. Next.js 16.4.3 / 정적 App Router 페이지 생성.
- npm start: 127.0.0.1:3000에서 Ready.
- HTTP smoke: 웹앱 / 사람인 형식 샘플 / 원티드 형식 샘플 각각 HTTP 200 확인 (`node tests/smoke.mjs`, 임시 포트 3107).

실제 사람인/원티드 DOM·약관·로그인 페이지는 확인하지 않았습니다. 실제 Chrome 확장 설치, 권한 팝업, 다운로드와 화면 레이아웃은 자동 검증하지 않았습니다. README의 수동 데모로 확인하세요.
