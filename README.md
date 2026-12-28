# 승우의 가계부 v2

개인 가계부 PWA — 카드사 문자 자동 인식(SMS Webhook)·달력·고정지출·자동분류.

- 앱 주소: https://dnjfao286-design.github.io/sw-moneybook/
- 데이터: Google Sheets(승우의 가계부, `내역`·`설정`·`월별요약`·`문자수신로그`·`분류규칙`·`고정지출`) + Apps Script JSON API (PIN 서버 검증)
- PIN: 시트 `설정` 탭 `앱PIN` (기본 `041716`)
- 카드사 문자 자동 수신: 설정 탭 → `📡 카드사 문자 자동 수신` → Webhook URL 복사 → Android MacroDroid(문자 수신 → HTTP POST `{"key":"…","text":"[sms_body]"}`)
- 탭: 홈(예산 진행률·카테고리 도넛·결제수단별·6개월 추이) / 달력 / 내역(검색·필터·CSV·문자 수신 로그) / 고정(고정지출·D-day·이번 달 반영) / 설정(예산·분류 규칙·문자 Webhook·PIN 변경·테마·설치)
- PWA: `manifest.json`, `sw.js`(`sw-moneybook-v2`, no-store), `version.json`(`2.0.0`, 자동 새로고침)
