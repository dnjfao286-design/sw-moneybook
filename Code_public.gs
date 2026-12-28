/**
 * 승우의 가계부 v2 — Apps Script 웹앱 JSON API (구글시트 '승우의 가계부' 바운드 스크립트)
 * 탭: 내역 / 설정 / 월별요약 / 문자수신로그 / 분류규칙 / 고정지출
 * 배포: 웹앱 · 실행 계정: 나 · 액세스: 모든 사용자
 * 보안: 데이터 요청은 PIN 검증, 카드사 문자 Webhook(smsWebhook)은 전용 WEBHOOK_KEY 검증.
 * v2.0.0 (2026-12-29): 카드사 SMS Webhook 파서·자동분류·중복방지·수신로그·고정지출·분류규칙·PIN변경 추가
 */
var MB_SHEET_ID = '12TXhE-Vp_C8-dQY2l_aQjWPhao1WGcTsvppGuF56rOk';
var MB_ENTRIES = '내역';
var MB_SETTINGS = '설정';
var MB_SUMMARY = '월별요약';
var MB_LOGS = '문자수신로그';
var MB_RULES = '분류규칙';
var MB_FIXED = '고정지출';
var MB_ENTRY_HEADERS = ['ID', '날짜', '구분', '카테고리', '내용', '금액', '결제수단', '메모', '등록일시'];
var MB_SUMMARY_HEADERS = ['연월', '수입합계', '지출합계', '잔액', '건수'];
var MB_LOG_HEADERS = ['ID', '수신시각', '원문해시', '원문', '결과', '카드사', '금액', '가맹점', '구분', '거래날짜', '거래ID', '사유'];
var MB_RULE_HEADERS = ['ID', '키워드', '카테고리', '활성', '등록일시'];
var MB_FIXED_HEADERS = ['ID', '이름', '금액', '카테고리', '결제수단', '결제일', '메모', '활성', '마지막반영', '등록일시'];
var MB_TZ = 'Asia/Seoul';
var MB_DEFAULT_BUDGET = 2000000;
var MB_DEFAULT_PIN = '000000';
var MB_APP_VERSION = '2.0.0';
var MB_DEFAULT_EXPENSE_CATS = ['식비', '카페/음료', '배달', '편의점/마트', '주유/오토바이', '교통/주차', '통신/구독', '의료/건강', '쇼핑', '보험/금융', '경조사', '생활/고정비', '모임/여가', '배달사업', '기타'];
var MB_DEFAULT_INCOME_CATS = ['정산/급여', '사업수입', '부수입', '이체입금', '기타'];
var MB_DEFAULT_METHODS = ['카드', '현금', '계좌이체', '신한카드', 'KB국민카드', '삼성카드', '현대카드', '롯데카드', '하나카드', '우리카드', 'NH농협카드', 'IBK기업카드', 'BC카드', '카카오뱅크', '카카오페이', '토스뱅크', '토스페이', '케이뱅크', '네이버페이'];
/* 기본 분류 규칙 — 위에서부터 먼저 매칭된다 (우선순위 순서) */
var MB_DEFAULT_RULES = [
  ['카페/음료', '스타벅스,투썸,메가커피,컴포즈,빽다방,이디야,커피,카페,배스킨,던킨,크리스피,베이커리,빵집,제과,파리바게뜨,뚜레쥬르,공차,쥬씨,설빙,탕후루,음료,주스'],
  ['배달', '배달,배민,배달의민족,요기요,쿠팡이츠,또봇,바로고,생각대로,만나,치킨,피자,족발,보쌈,픽업'],
  ['주유/오토바이', '주유,주유소,GS칼텍스,S-OIL,에쓰오일,SK에너지,현대오일뱅크,알뜰주유,정비,카센터,모터스,오토바이,바이크,타이어,세차,주유기'],
  ['편의점/마트', 'GS25,CU,세븐일레븐,이마트24,미니스톱,편의점,이마트,홈플러스,롯데마트,코스트코,하나로마트,하나로,마트,슈퍼,마켓컬리,컬리'],
  ['교통/주차', '주차,파킹,택시,카카오T,버스,지하철,KTX,SRT,코레일,고속버스,티머니,하이패스,톨게이트'],
  ['통신/구독', 'SKT,KT,LGU+,유플러스,통신,휴대폰,인터넷,넷플릭스,유튜브,유튜브프리미엄,디즈니,왓챠,티빙,웨이브,멜론,지니뮤직,스포티파이,쿠팡플레이,클라우드,구글,애플,챗GPT,OpenAI,넷플,정기결제'],
  ['의료/건강', '약국,병원,의원,치과,한의원,클리닉,건강검진,피트니스,헬스,요가,필라테스,안경,약'],
  ['쇼핑', '쿠팡,네이버쇼핑,지마켓,G마켓,11번가,옥션,SSG,무신사,올리브영,다이소,이케아,유니클로,자라,백화점,아울렛,패션,문구,네이버'],
  ['보험/금융', '보험,삼성생명,한화생명,교보생명,KB손보,현대해상,DB손해,메리츠,삼성화재,이자,대출,카드대금,결제대금,연금,펀드,증권,저축'],
  ['경조사', '축의금,조의금,부의금,화환,결혼식,장례식,청첩장,축하'],
  ['식비', '김밥,식당,백반,국밥,분식,한식,중식,일식,양식,고기,삼겹,갈비,찌개,칼국수,우동,라면,돈까스,초밥,뷔페,구내식당,급식,매점,호프,포차,이자카야,술집,떡볶이,토스트,샌드위치']
];
/* 카드사/간편결제 감지 — 앞부분(발신자)에서 먼저 찾는다 */
var MB_ISSUERS = [
  ['카카오뱅크', /카카오\s*뱅크/],
  ['토스뱅크', /토스\s*뱅크/],
  ['케이뱅크', /케이\s*뱅크/],
  ['네이버페이', /네이버\s*페이/],
  ['카카오페이', /카카오\s*페이/],
  ['토스페이', /토스\s*페이/],
  ['페이코', /페이코|PAYCO/i],
  ['신한은행', /신한\s*은행/],
  ['신한카드', /신한\s*(카드|체크)/],
  ['KB국민은행', /(KB\s*)?국민\s*은행|KB\s*은행/i],
  ['KB국민카드', /(KB\s*)?국민\s*카드|KB\s*카드/i],
  ['삼성카드', /삼성\s*카드/],
  ['삼성페이', /삼성\s*페이/],
  ['현대카드', /현대\s*카드/],
  ['롯데카드', /롯데\s*카드/],
  ['하나카드', /하나\s*카드/],
  ['우리카드', /우리\s*카드/],
  ['NH농협은행', /(NH\s*)?농협\s*은행/i],
  ['NH농협카드', /(NH\s*)?농협\s*카드/i],
  ['IBK기업은행', /IBK\s*기업\s*은행|기업\s*은행/i],
  ['IBK기업카드', /IBK\s*기업\s*카드|IBK\s*카드/i],
  ['BC카드', /BC\s*(바로)?\s*카드|비씨\s*(바로)?\s*카드/i],
  ['신한카드', /^\[?\s*신한[\s\(\[]/],
  ['KB국민카드', /^\[?\s*(KB|국민)[\s\(\[]/i],
  ['삼성카드', /^\[?\s*삼성[\s\(\[]/],
  ['현대카드', /^\[?\s*현대[\s\(\[]/],
  ['롯데카드', /^\[?\s*롯데[\s\(\[]/],
  ['하나카드', /^\[?\s*하나[\s\(\[]/],
  ['우리카드', /^\[?\s*우리[\s\(\[]/],
  ['NH농협카드', /^\[?\s*(NH|농협)[\s\(\[]/i],
  ['IBK기업카드', /^\[?\s*IBK[\s\(\[]/i],
  ['BC카드', /^\[?\s*(BC|비씨)[\s\(\[]/i]
];

function mbSs_() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(MB_SHEET_ID);
}

function mbJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function mbStr_(v) {
  return String(v === undefined || v === null ? '' : v);
}

/* 시트에 수식으로 해석될 수 있는 문자열 보호 */
function mbGuard_(s) {
  var t = mbStr_(s);
  if (/^[=+\-@]/.test(t)) return "'" + t;
  return t;
}

function mbFmtToday_() {
  return Utilities.formatDate(new Date(), MB_TZ, 'yyyy-MM-dd');
}

function mbFmtNow_() {
  return Utilities.formatDate(new Date(), MB_TZ, 'yyyy-MM-dd HH:mm');
}

function mbFmtDateCol_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]' || typeof v.getTime === 'function') {
    try { return Utilities.formatDate(v, MB_TZ, 'yyyy-MM-dd'); } catch (e) {}
  }
  var s = mbStr_(v).trim();
  if (!s) return '';
  var m = /^(\d{4})[.\-\/] ?(\d{1,2})[.\-\/] ?(\d{1,2})/.exec(s);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  return s.slice(0, 10);
}

function mbFmtStamp_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]' || typeof v.getTime === 'function') {
    try { return Utilities.formatDate(v, MB_TZ, 'yyyy-MM-dd HH:mm'); } catch (e) {}
  }
  return mbStr_(v).trim();
}

function mbSplitList_(s) {
  return mbStr_(s).split(',').map(function (x) { return x.trim(); }).filter(String);
}

function mbPad2_(n) { return ('0' + n).slice(-2); }

function mbNewKey_() {
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
}

/* ── 시트 구조 보장 ── */
function mbEnsure_() {
  var ss = mbSs_();
  var sh = ss.getSheetByName(MB_ENTRIES);
  if (!sh) {
    var def = null;
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      var nm = all[i].getName();
      if ((nm === '시트1' || nm === 'Sheet1') && all[i].getLastRow() <= 1 && all[i].getRange(1, 1, 1, 9).getValues()[0].join('').trim() === '') {
        def = all[i]; break;
      }
    }
    if (def) { def.setName(MB_ENTRIES); sh = def; }
    else sh = ss.insertSheet(MB_ENTRIES);
    sh.getRange(2, 2, 2000, 1).setNumberFormat('@');
    sh.getRange(2, 9, 2000, 1).setNumberFormat('@');
    sh.getRange(1, 1, 1, 9).setValues([MB_ENTRY_HEADERS]);
    sh.getRange(1, 1, 1, 9).setFontWeight('bold');
    try { sh.setFrozenRows(1); } catch (e) {}
  } else if (String(sh.getRange(1, 1).getValue()).trim() !== 'ID') {
    sh.getRange(1, 1, 1, 9).setValues([MB_ENTRY_HEADERS]);
  }

  var st = ss.getSheetByName(MB_SETTINGS);
  if (!st) {
    st = ss.insertSheet(MB_SETTINGS);
    st.getRange(1, 1, 1, 2).setValues([['KEY', 'VALUE']]);
    st.getRange(1, 1, 1, 2).setFontWeight('bold');
    var rows = [
      ['월예산', MB_DEFAULT_BUDGET],
      ['앱PIN', MB_DEFAULT_PIN],
      ['지출카테고리', MB_DEFAULT_EXPENSE_CATS.join(',')],
      ['수입카테고리', MB_DEFAULT_INCOME_CATS.join(',')],
      ['결제수단', MB_DEFAULT_METHODS.join(',')],
      ['앱이름', '승우의 가계부']
    ];
    st.getRange(2, 2, rows.length, 1).setNumberFormat('@');
    st.getRange(2, 1, rows.length, 2).setValues(rows);
  }

  var sm = ss.getSheetByName(MB_SUMMARY);
  if (!sm) {
    sm = ss.insertSheet(MB_SUMMARY);
    sm.getRange(1, 1, 1, 5).setValues([MB_SUMMARY_HEADERS]);
    sm.getRange(1, 1, 1, 5).setFontWeight('bold');
    try { sm.setFrozenRows(1); } catch (e) {}
  }

  var lg = ss.getSheetByName(MB_LOGS);
  if (!lg) {
    lg = ss.insertSheet(MB_LOGS);
    lg.getRange(1, 1, 1, 12).setValues([MB_LOG_HEADERS]);
    lg.getRange(1, 1, 1, 12).setFontWeight('bold');
    lg.getRange(2, 4, 3000, 1).setNumberFormat('@');
    lg.getRange(2, 10, 3000, 1).setNumberFormat('@');
    try { lg.setFrozenRows(1); } catch (e) {}
  }

  var ru = ss.getSheetByName(MB_RULES);
  if (!ru) {
    ru = ss.insertSheet(MB_RULES);
    ru.getRange(1, 1, 1, 5).setValues([MB_RULE_HEADERS]);
    ru.getRange(1, 1, 1, 5).setFontWeight('bold');
    try { ru.setFrozenRows(1); } catch (e) {}
  }

  var fx = ss.getSheetByName(MB_FIXED);
  if (!fx) {
    fx = ss.insertSheet(MB_FIXED);
    fx.getRange(1, 1, 1, 10).setValues([MB_FIXED_HEADERS]);
    fx.getRange(1, 1, 1, 10).setFontWeight('bold');
    try { fx.setFrozenRows(1); } catch (e) {}
  }

  mbEnsureV2_(st, ru);
  return { ss: ss, sh: sh, st: st, sm: sm, log: lg, rules: ru, fixed: fx };
}

/* v2 최초 1회 이전 작업: WEBHOOK_KEY 생성 · 카테고리/결제수단 확장 · 기본 분류 규칙 시드 */
function mbEnsureV2_(st, ru) {
  var last = st.getLastRow();
  var rows = last >= 2 ? st.getRange(2, 1, last - 1, 2).getValues() : [];
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var k = mbStr_(rows[i][0]).trim();
    if (k) map[k] = { row: i + 2, value: rows[i][1] };
  }
  if (!map['WEBHOOK_KEY'] || !mbStr_(map['WEBHOOK_KEY'].value).trim()) {
    st.appendRow(['WEBHOOK_KEY', mbNewKey_()]);
  }
  var lists = [
    ['지출카테고리', MB_DEFAULT_EXPENSE_CATS],
    ['수입카테고리', MB_DEFAULT_INCOME_CATS],
    ['결제수단', MB_DEFAULT_METHODS]
  ];
  for (var j = 0; j < lists.length; j++) {
    var key = lists[j][0], defaults = lists[j][1];
    var cell = map[key];
    if (!cell) {
      st.appendRow([key, defaults.join(',')]);
      continue;
    }
    var cur = mbSplitList_(cell.value);
    var changed = false;
    for (var d = 0; d < defaults.length; d++) {
      if (cur.indexOf(defaults[d]) < 0) { cur.push(defaults[d]); changed = true; }
    }
    if (changed) st.getRange(cell.row, 2).setValue(cur.join(','));
  }
  if (!map['V2_INIT']) {
    if (ru.getLastRow() < 2) {
      var now = mbFmtNow_();
      var out = [];
      for (var r = 0; r < MB_DEFAULT_RULES.length; r++) {
        out.push(['R' + ('000' + (r + 1)).slice(-4), MB_DEFAULT_RULES[r][1], MB_DEFAULT_RULES[r][0], 'Y', now]);
      }
      ru.getRange(2, 1, out.length, 5).setValues(out);
    }
    st.appendRow(['V2_INIT', mbFmtNow_()]);
  }
}

function mbSettings_(st) {
  var out = {
    pin: MB_DEFAULT_PIN,
    appName: '승우의 가계부',
    monthlyBudget: MB_DEFAULT_BUDGET,
    expenseCats: MB_DEFAULT_EXPENSE_CATS.slice(),
    incomeCats: MB_DEFAULT_INCOME_CATS.slice(),
    methods: MB_DEFAULT_METHODS.slice(),
    webhookKey: ''
  };
  var last = st.getLastRow();
  if (last >= 2) {
    var rows = st.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < rows.length; i++) {
      var k = mbStr_(rows[i][0]).trim();
      var v = rows[i][1];
      if (k === 'PIN' || k === '앱PIN') { if (mbStr_(v).trim()) out.pin = mbStr_(v).trim(); }
      else if (k === 'APP_NAME' || k === '앱이름') { if (mbStr_(v).trim()) out.appName = mbStr_(v).trim(); }
      else if (k === '월예산' || k === 'MONTHLY_BUDGET') { var b = Number(v); if (!isNaN(b) && b > 0) out.monthlyBudget = b; }
      else if (k === '지출카테고리') { var ec = mbSplitList_(v); if (ec.length) out.expenseCats = ec; }
      else if (k === '수입카테고리') { var ic = mbSplitList_(v); if (ic.length) out.incomeCats = ic; }
      else if (k === '결제수단') { var pm = mbSplitList_(v); if (pm.length) out.methods = pm; }
      else if (k === 'WEBHOOK_KEY' || k === 'webhookKey') { out.webhookKey = mbStr_(v).trim(); }
    }
  }
  return out;
}

/* ── 내역 읽기/쓰기 ── */
function mbReadEntries_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, 9).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var id = mbStr_(r[0]).trim();
    var date = mbFmtDateCol_(r[1]);
    var type = mbStr_(r[2]).trim();
    var cat = mbStr_(r[3]).trim();
    var title = mbStr_(r[4]).trim();
    var amount = Number(r[5] || 0);
    if (!id && !date && !title && !amount) continue;
    if (type !== '수입' && type !== '취소') type = '지출';
    out.push({
      id: id,
      date: date,
      type: type,
      cat: cat,
      title: title,
      amount: amount,
      method: mbStr_(r[6]).trim(),
      memo: mbStr_(r[7]).trim(),
      createdAt: mbFmtStamp_(r[8]),
      order: i
    });
  }
  return out;
}

function mbNextId_(entries) {
  var max = 0;
  for (var i = 0; i < entries.length; i++) {
    var m = /^E(\d+)$/.exec(entries[i].id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return 'E' + ('0000' + (max + 1)).slice(-4);
}

function mbFindRow_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2) return -1;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  var want = mbStr_(id).trim();
  for (var i = 0; i < ids.length; i++) {
    if (mbStr_(ids[i][0]).trim() === want) return i + 2;
  }
  return -1;
}

function mbSummarize_(entries) {
  var map = {};
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    var ym = e.date.slice(0, 7);
    if (!map[ym]) map[ym] = { ym: ym, income: 0, expense: 0, count: 0 };
    if (e.type === '수입') map[ym].income += e.amount;
    else if (e.type === '취소') map[ym].expense -= e.amount;
    else map[ym].expense += e.amount;
    map[ym].count++;
  }
  return Object.keys(map).sort().reverse().map(function (k) {
    var m = map[k];
    m.balance = m.income - m.expense;
    return m;
  });
}

function mbRebuildSummary_(ctx, entries) {
  var rows = mbSummarize_(entries);
  var sm = ctx.sm;
  var last = sm.getLastRow();
  if (last > 1) sm.getRange(2, 1, last - 1, 5).clearContent();
  if (rows.length) {
    sm.getRange(2, 1, rows.length, 5).setValues(rows.map(function (m) {
      return [m.ym, m.income, m.expense, m.balance, m.count];
    }));
  }
}

/* ── 분류규칙 ── */
function mbReadRules_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, 5).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var id = mbStr_(r[0]).trim();
    var kw = mbStr_(r[1]).trim();
    var cat = mbStr_(r[2]).trim();
    if (!id && !kw) continue;
    out.push({
      id: id, keyword: kw, category: cat,
      active: String(mbStr_(r[3]).trim().toUpperCase() || 'Y') !== 'N',
      createdAt: mbFmtStamp_(r[4]), row: i + 2
    });
  }
  return out;
}

function mbNextRuleId_(rules) {
  var max = 0;
  for (var i = 0; i < rules.length; i++) {
    var m = /^R(\d+)$/.exec(rules[i].id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return 'R' + ('000' + (max + 1)).slice(-4);
}

function mbClassify_(merchant, rules) {
  var low = mbStr_(merchant).toLowerCase();
  if (!low) return '기타';
  for (var i = 0; i < rules.length; i++) {
    var r = rules[i];
    if (!r.active) continue;
    var kws = mbStr_(r.keyword).split(',');
    for (var j = 0; j < kws.length; j++) {
      var kw = kws[j].trim().toLowerCase();
      if (!kw) continue;
      if (/^[a-z0-9+#.\-]+$/.test(kw) && kw.length <= 3) {
        var esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        var re = new RegExp('(^|[^a-z0-9])' + esc + '([^a-z0-9]|$)', 'i');
        if (re.test(low)) return r.category;
      } else if (low.indexOf(kw) >= 0) {
        return r.category;
      }
    }
  }
  return '기타';
}

function mbUpsertRule_(ctx, keyword, category) {
  var kw = mbStr_(keyword).trim();
  var cat = mbStr_(category).trim();
  if (!kw || !cat) return null;
  var rules = mbReadRules_(ctx.rules);
  for (var i = 0; i < rules.length; i++) {
    if (rules[i].keyword.toLowerCase() === kw.toLowerCase()) {
      ctx.rules.getRange(rules[i].row, 3).setValue(cat);
      if (!rules[i].active) ctx.rules.getRange(rules[i].row, 4).setValue('Y');
      return rules[i].id;
    }
  }
  var id = mbNextRuleId_(rules);
  ctx.rules.appendRow([id, kw, cat, 'Y', mbFmtNow_()]);
  return id;
}

/* ── 고정지출 ── */
function mbReadFixed_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, 10).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var id = mbStr_(r[0]).trim();
    var name = mbStr_(r[1]).trim();
    if (!id && !name) continue;
    out.push({
      id: id,
      name: name,
      amount: Number(r[2] || 0),
      cat: mbStr_(r[3]).trim() || '기타',
      method: mbStr_(r[4]).trim() || '카드',
      day: Math.min(31, Math.max(1, Number(r[5] || 1))),
      memo: mbStr_(r[6]).trim(),
      active: String(mbStr_(r[7]).trim().toUpperCase() || 'Y') !== 'N',
      lastApplied: mbStr_(r[8]).trim(),
      createdAt: mbFmtStamp_(r[9]),
      row: i + 2
    });
  }
  return out;
}

function mbNextFixedId_(items) {
  var max = 0;
  for (var i = 0; i < items.length; i++) {
    var m = /^F(\d+)$/.exec(items[i].id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return 'F' + ('000' + (max + 1)).slice(-4);
}

/* ── 문자수신로그 ── */
function mbReadLogs_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, 12).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var id = mbStr_(r[0]).trim();
    if (!id && !mbStr_(r[3]).trim()) continue;
    out.push({
      id: id,
      at: mbFmtStamp_(r[1]),
      hash: mbStr_(r[2]).trim(),
      text: mbStr_(r[3]),
      result: mbStr_(r[4]).trim(),
      card: mbStr_(r[5]).trim(),
      amount: Number(r[6] || 0),
      merchant: mbStr_(r[7]).trim(),
      kind: mbStr_(r[8]).trim(),
      date: mbFmtDateCol_(r[9]),
      entryId: mbStr_(r[10]).trim(),
      reason: mbStr_(r[11]).trim(),
      row: i + 2
    });
  }
  return out;
}

function mbNextLogId_(logs) {
  var max = 0;
  for (var i = 0; i < logs.length; i++) {
    var m = /^S(\d+)$/.exec(logs[i].id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return 'S' + ('00000' + (max + 1)).slice(-5);
}

/* ── SMS 파서 ── */
function mbHash_(s) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, mbStr_(s), Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < b.length; i++) {
    var v = b[i] < 0 ? b[i] + 256 : b[i];
    hex += ('0' + v.toString(16)).slice(-2);
  }
  return hex.slice(0, 24);
}

function mbDetectIssuer_(work) {
  var head = work.slice(0, 28);
  for (var i = 0; i < MB_ISSUERS.length; i++) {
    if (MB_ISSUERS[i][1].test(head)) return MB_ISSUERS[i][0];
  }
  for (var j = 0; j < MB_ISSUERS.length; j++) {
    if (MB_ISSUERS[j][1].test(work)) return MB_ISSUERS[j][0];
  }
  return '';
}

function mbExtractAmount_(text) {
  var re = /(-?)\s*(\d[\d,]{1,12})\s*원/g;
  var m;
  while ((m = re.exec(text)) !== null) {
    var before = text.slice(Math.max(0, m.index - 10), m.index);
    if (/(잔액|잔여|누적|한도|포인트|가용|예상|결제예정|합계|총|사용가능)\s*[:]?\s*$/.test(before)) continue;
    var n = Number(m[2].replace(/[^\d]/g, ''));
    if (!n || n < 10) continue;
    return { amount: n, neg: m[1] === '-' };
  }
  var m2 = /(?:금액|승인금액|출금금액|이체금액|결제금액)\s*[:]?\s*(\d[\d,]{1,12})\s*원?/.exec(text);
  if (m2) {
    var n2 = Number(m2[1].replace(/[^\d]/g, ''));
    if (n2 >= 10) return { amount: n2, neg: false };
  }
  return null;
}

function mbYmd_(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  return y + '-' + mbPad2_(m) + '-' + mbPad2_(d);
}

function mbHm_(h, mi) {
  if (h < 0 || h > 23 || mi < 0 || mi > 59) return '';
  return mbPad2_(h) + ':' + mbPad2_(mi);
}

function mbResolveMonthDay_(mo, d, todayStr) {
  var today = new Date(todayStr + 'T00:00:00+09:00');
  var ty = Number(todayStr.slice(0, 4));
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  var cand = new Date(Date.UTC(ty, mo - 1, d));
  if (isNaN(cand.getTime())) return '';
  if (cand.getTime() > today.getTime() + 3 * 86400000) cand = new Date(Date.UTC(ty - 1, mo - 1, d));
  return cand.getUTCFullYear() + '-' + mbPad2_(mo) + '-' + mbPad2_(d);
}

function mbExtractDateTime_(text) {
  var todayStr = mbFmtToday_();
  var x;
  x = /(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})[\sT]+(\d{1,2}):(\d{2})/.exec(text);
  if (x) {
    var d1 = mbYmd_(Number(x[1]), Number(x[2]), Number(x[3]));
    if (d1) return { date: d1, time: mbHm_(Number(x[4]), Number(x[5])) };
  }
  x = /(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(text);
  if (x) {
    var d2 = mbResolveMonthDay_(Number(x[1]), Number(x[2]), todayStr);
    if (d2) return { date: d2, time: mbHm_(Number(x[3]), Number(x[4])) };
  }
  x = /(\d{1,2})월\s*(\d{1,2})일\s*(\d{1,2}):(\d{2})/.exec(text);
  if (x) {
    var d3 = mbResolveMonthDay_(Number(x[1]), Number(x[2]), todayStr);
    if (d3) return { date: d3, time: mbHm_(Number(x[3]), Number(x[4])) };
  }
  x = /(\d{1,2})\s*[\/.]\s*(\d{1,2})(?!\d)/.exec(text);
  if (x) {
    var d4 = mbResolveMonthDay_(Number(x[1]), Number(x[2]), todayStr);
    if (d4) {
      var t4 = /(\d{1,2}):(\d{2})/.exec(text);
      return { date: d4, time: t4 ? mbHm_(Number(t4[1]), Number(t4[2])) : '' };
    }
  }
  x = /(\d{1,2}):(\d{2})/.exec(text);
  if (x) return { date: todayStr, time: mbHm_(Number(x[1]), Number(x[2])) };
  return { date: todayStr, time: '' };
}

function mbIsNoiseToken_(t) {
  if (!t) return true;
  if (t === '/' || t === '|' || t === '-' || t === '·' || t === ':') return true;
  if (/(신한|KB|국민|삼성|현대|롯데|하나|우리|NH|농협|IBK|기업|BC|비씨|카카오|토스|케이|네이버|페이코)/i.test(t) && /(카드|은행|뱅크|페이)/.test(t)) return true;
  if (/[*＊]/.test(t)) return true;
  if (/님$/.test(t)) return true;
  if (/^\d{4}[.\-\/]\d{1,2}[.\-\/]\d{1,2}/.test(t)) return true;
  if (/^\d{1,2}[.\-\/]\d{1,2}$/.test(t)) return true;
  if (/^\d{1,2}월(\d{1,2}일)?$/.test(t) || /^\d{1,2}일$/.test(t)) return true;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) return true;
  if (/^[\-]?[\d,]+\s*원/.test(t)) return true;
  if (/^[\d\-]{6,}$/.test(t)) return true;
  if (/^(금액|승인금액|출금금액|이체금액|결제금액)[:]?[\d,]+원?$/.test(t)) return true;
  if (/^(잔액|누적|한도|포인트|잔여|가용)[:]?[\d,]+원?$/.test(t)) return true;
  if (/^(승인|승인완료|취소|취소승인|승인취소|매입|매입취소|부분취소|결제취소|결제|결제승인|일시불|할부|체크|신용|출금|입금|이체|송금|자동이체|자동납부|간편결제|누적|포인트|잔액|사용|사용완료|완료|카드|대금|고객님|감사합니다|안내|알림|적립|예정|금액|잔여|한도)$/.test(t)) return true;
  return false;
}

function mbLooksLikeDateOrAmount_(t) {
  return /^\d{1,4}[\/.\-]\d{1,2}/.test(t) || /^\d{1,2}:\d{2}/.test(t) || /^[\-]?[\d,]+\s*원/.test(t) || /^\d{1,2}월$/.test(t);
}

function mbExtractMerchant_(text) {
  var rawTokens = mbStr_(text).split(' ');
  var tokens = [];
  for (var i = 0; i < rawTokens.length; i++) {
    var tk = rawTokens[i];
    if (!tk) continue;
    var clean = tk.replace(/^[\[\(]+/, '').replace(/[\]\)\.,;:]+$/, '');
    if (!clean) continue;
    tokens.push({ raw: tk, clean: clean, noise: mbIsNoiseToken_(clean) });
  }
  // "승인 홍길동 12/29 ..." 처럼 승인 뒤에 낀 2~4글자 한글 이름(카드 소유자)은 가맹점에서 제외
  for (var j = 0; j < tokens.length; j++) {
    if (tokens[j].noise) continue;
    if (!/^[가-힣]{2,4}$/.test(tokens[j].clean)) continue;
    var prev = -1, next = -1;
    for (var a = j - 1; a >= 0; a--) { if (!tokens[a].noise) { prev = a; break; } }
    for (var b = j + 1; b < tokens.length; b++) { if (!tokens[b].noise) { next = b; break; } }
    if (prev < 0 || next < 0) continue;
    var pv = tokens[prev].clean;
    var nx = tokens[next].clean;
    if (/^(승인|취소|승인완료|결제|결제승인|취소승인)$/.test(pv) && mbLooksLikeDateOrAmount_(nx)) {
      tokens[j].noise = true;
    }
  }
  var out = [];
  for (var k = 0; k < tokens.length; k++) {
    if (!tokens[k].noise) out.push(tokens[k].clean);
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

function mbParseSms_(raw) {
  var original = mbStr_(raw);
  var res = { ok: false, ignore: false, reason: '', kind: '', amount: 0, date: '', time: '', card: '', merchant: '', text: '' };
  var text = original.replace(/\r/g, ' ').replace(/\n+/g, ' ').replace(/\t/g, ' ').replace(/\s+/g, ' ').trim();
  res.text = text;
  if (!text) { res.reason = '빈 문자'; return res; }
  var work = text.replace(/^\[?\s*web\s*발신\s*\]?\s*/i, '').replace(/\[\s*(web|국제|모바일)\s*발신\s*\]/ig, ' ').replace(/\s+/g, ' ').trim();
  if (!work) { res.reason = '빈 문자'; return res; }
  res.card = mbDetectIssuer_(work);
  var finWord = /(승인|취소|매입|출금|입금|이체|결제|결제승인|자동이체|자동납부|사용완료|사용금액|승인금액)/.test(work);
  if (!res.card && !finWord) {
    res.ignore = true;
    res.reason = '카드/은행 결제 문자 아님';
    return res;
  }
  var amt = mbExtractAmount_(work);
  if (!amt) {
    res.reason = '금액을 찾지 못했어요';
    if (!res.card && !finWord) res.ignore = true;
    return res;
  }
  var isCancel = /(취소|승인취소|매입취소|부분취소)/.test(work) || /\-\s*[\d,]+\s*원/.test(work);
  var isIncome = !isCancel && /입금/.test(work) && !/(출금|승인|결제)/.test(work);
  if (isCancel) res.kind = '취소';
  else if (isIncome) res.kind = '수입';
  else res.kind = '지출';
  res.amount = amt.amount;
  var dt = mbExtractDateTime_(work);
  res.date = dt.date;
  res.time = dt.time;
  res.merchant = mbExtractMerchant_(work);
  res.ok = true;
  return res;
}

/* ── 상태 ── */
function mbState_(ctx, ym) {
  var settings = mbSettings_(ctx.st);
  var entries = mbReadEntries_(ctx.sh);
  var wantYm = mbStr_(ym).trim();
  if (!/^\d{4}-\d{2}$/.test(wantYm)) wantYm = mbFmtToday_().slice(0, 7);
  var list = entries.filter(function (e) { return e.date.slice(0, 7) === wantYm; });
  list.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.order !== b.order) return b.order - a.order;
    return 0;
  });
  var income = 0, expense = 0, catMap = {};
  for (var i = 0; i < list.length; i++) {
    var e = list[i];
    if (e.type === '수입') income += e.amount;
    else if (e.type === '취소') {
      expense -= e.amount;
      catMap[e.cat || '기타'] = (catMap[e.cat || '기타'] || 0) - e.amount;
    } else {
      expense += e.amount;
      catMap[e.cat || '기타'] = (catMap[e.cat || '기타'] || 0) + e.amount;
    }
  }
  var cats = Object.keys(catMap).map(function (k) { return { name: k, amount: catMap[k] }; })
    .filter(function (c) { return c.amount !== 0; })
    .sort(function (a, b) { return b.amount - a.amount; });
  var summary = mbSummarize_(entries);
  var months = summary.map(function (m) { return m.ym; });
  if (months.indexOf(wantYm) < 0) months.push(wantYm);
  months.sort().reverse();

  var allSorted = entries.slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.order !== b.order) return b.order - a.order;
    return 0;
  });
  var rules = mbReadRules_(ctx.rules).map(function (r) {
    return { id: r.id, keyword: r.keyword, category: r.category, active: r.active, createdAt: r.createdAt };
  });
  var fixed = mbReadFixed_(ctx.fixed).map(function (f) {
    return { id: f.id, name: f.name, amount: f.amount, cat: f.cat, method: f.method, day: f.day, memo: f.memo, active: f.active, lastApplied: f.lastApplied, createdAt: f.createdAt };
  });
  var logsAll = mbReadLogs_(ctx.log);
  var logs = logsAll.slice(Math.max(0, logsAll.length - 80)).reverse().map(function (l) {
    return { id: l.id, at: l.at, text: l.text, result: l.result, card: l.card, amount: l.amount, merchant: l.merchant, kind: l.kind, date: l.date, entryId: l.entryId, reason: l.reason };
  });
  var pendingSms = 0;
  for (var q = 0; q < logsAll.length; q++) {
    if (logsAll[q].result === '실패' || logsAll[q].result === '무시') pendingSms++;
  }

  return {
    v: 2,
    version: MB_APP_VERSION,
    ym: wantYm,
    today: mbFmtToday_(),
    appName: settings.appName,
    budget: settings.monthlyBudget,
    expenseCats: settings.expenseCats,
    incomeCats: settings.incomeCats,
    methods: settings.methods,
    webhookKey: settings.webhookKey,
    month: {
      income: income,
      expense: expense,
      balance: income - expense,
      count: list.length,
      remaining: settings.monthlyBudget - expense
    },
    categories: cats,
    entries: list,
    allEntries: allSorted,
    months: months,
    summary: summary,
    rules: rules,
    fixed: fixed,
    smsLogs: logs,
    pendingSms: pendingSms,
    updatedAt: new Date().toISOString()
  };
}

/* ── 요청 처리 ── */
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'ping';
  try {
    if (action === 'ping') {
      return mbJson_({ ok: true, app: '승우의 가계부 API', api: 2, version: MB_APP_VERSION, time: new Date().toISOString() });
    }
    if (action === 'smsWebhook' || (e && e.parameter && (e.parameter.key || e.parameter.webhookKey) && e.parameter.text)) {
      var lockG = LockService.getScriptLock();
      lockG.waitLock(10000);
      try {
        var pg = (e && e.parameter) || {};
        return mbJson_(mbSmsWebhook_(mbStr_(pg.text || pg.body || pg.message || pg.msg), {
          key: mbStr_(pg.key || pg.webhookKey || pg.k),
          test: String(pg.test || '') === 'true' || String(pg.test || '') === '1',
          dryRun: String(pg.dryRun || '') === 'true' || String(pg.dryRun || '') === '1'
        }));
      } finally {
        lockG.releaseLock();
      }
    }
  } catch (err) {
    return mbJson_({ ok: false, reason: 'ERROR', message: String((err && err.message) || err) });
  }
  return mbJson_({ ok: false, reason: 'UNKNOWN_ACTION' });
}

function mbParseRequestBody_(e) {
  var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '';
  var params = (e && e.parameter) || {};
  var out = { json: null, key: '', text: '', test: false, dryRun: false, action: '' };
  out.key = mbStr_(params.key || params.webhookKey || params.k || '');
  out.text = mbStr_(params.text || params.body || params.message || params.msg || '');
  out.test = String(params.test || '') === 'true' || String(params.test || '') === '1';
  out.dryRun = String(params.dryRun || '') === 'true' || String(params.dryRun || '') === '1';
  var body = mbStr_(raw);
  var trimmed = body.trim();
  if (trimmed.charAt(0) === '{') {
    try {
      var j = JSON.parse(trimmed);
      if (j && typeof j === 'object') {
        out.json = j;
        out.action = mbStr_(j.action);
        out.key = mbStr_(j.key || j.webhookKey || j.k || out.key);
        out.text = mbStr_(j.text || j.body || j.message || j.msg || j.sms || j.content || out.text);
        out.test = out.test || j.test === true || j.test === 'true' || j.test === 1;
        out.dryRun = out.dryRun || j.dryRun === true || j.dryRun === 'true' || j.dryRun === 1;
        return out;
      }
    } catch (err) {
      // 매크로가 [sms_body]를 그대로 넣어 줄바꿈·따옴표가 깨진 JSON도 최대한 살린다
      var km = /"key"\s*:\s*"([^"]*)"/.exec(trimmed);
      if (km) out.key = km[1];
      var tm = /"(?:text|body|message|msg|sms)"\s*:\s*"([\s\S]*)"/.exec(trimmed);
      if (tm) {
        var t = tm[1];
        t = t.replace(/"\s*\}\s*$/, '');
        t = t.replace(/\\n/g, '\n').replace(/\\r/g, '').replace(/\\t/g, ' ').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
        out.text = t;
      }
      var am = /"action"\s*:\s*"([^"]*)"/.exec(trimmed);
      if (am) out.action = am[1];
      return out;
    }
  }
  if (trimmed && trimmed.indexOf('=') < 0 && !out.text) {
    out.text = body; // text/plain 원문
  } else if (trimmed && trimmed.indexOf('=') >= 0 && !out.text) {
    // form-urlencoded (e.parameter로 못 받은 경우 대비)
    var parts = trimmed.split('&');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=');
      var k = decodeURIComponent(kv[0] || '').replace(/\+/g, ' ');
      var v = decodeURIComponent((kv.slice(1).join('=') || '').replace(/\+/g, ' '));
      if (k === 'key' || k === 'webhookKey' || k === 'k') out.key = out.key || v;
      else if (k === 'text' || k === 'body' || k === 'message' || k === 'msg') out.text = out.text || v;
    }
  }
  return out;
}

function doPost(e) {
  var req = mbParseRequestBody_(e);
  var action = String(req.action || '');
  if (!action && (req.key || req.text)) action = 'smsWebhook';
  try {
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (action === 'smsWebhook') {
        return mbJson_(mbSmsWebhook_(req.text, { key: req.key, test: req.test, dryRun: req.dryRun }));
      }
      return mbJson_(mbDispatch_(action, req.json || {}));
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return mbJson_({ ok: false, reason: 'ERROR', message: String((err && err.message) || err) });
  }
}

function mbDispatch_(action, p) {
  var ctx = mbEnsure_();
  var settings = mbSettings_(ctx.st);
  var pin = mbStr_(p.pin).trim();

  if (action === 'checkPin') {
    if (pin === settings.pin) return { ok: true };
    return { ok: false, reason: 'WRONG_PIN', message: '비밀번호가 일치하지 않아요.' };
  }

  if (['getState', 'addEntry', 'updateEntry', 'deleteEntry', 'updateBudget', 'changePin', 'deleteTestEntries'].indexOf(action) < 0) {
    return { ok: false, reason: 'UNKNOWN_ACTION', message: '알 수 없는 요청입니다.' };
  }
  if (pin !== settings.pin) {
    return { ok: false, reason: 'WRONG_PIN', message: '비밀번호가 일치하지 않아요.' };
  }

  if (action === 'getState') return { ok: true, state: mbState_(ctx, p.ym) };
  if (action === 'addEntry') return mbAdd_(ctx, p);
  if (action === 'updateEntry') return mbUpdate_(ctx, p);
  if (action === 'deleteEntry') return mbDelete_(ctx, p);
  if (action === 'updateBudget') return mbUpdateBudget_(ctx, p);
  if (action === 'changePin') return mbChangePin_(ctx, p, settings);
  if (action === 'deleteTestEntries') return mbDeleteTestEntries_(ctx, p);

  var ruleActions = ['addRule', 'updateRule', 'deleteRule', 'addFixed', 'updateFixed', 'deleteFixed', 'applyFixed', 'deleteSmsLog'];
  if (ruleActions.indexOf(action) >= 0) return mbDispatchAux_(ctx, action, p);

  return { ok: false, reason: 'UNKNOWN_ACTION' };
}

function mbDispatchAux_(ctx, action, p) {
  if (action === 'addRule') return mbRuleAdd_(ctx, p);
  if (action === 'updateRule') return mbRuleUpdate_(ctx, p);
  if (action === 'deleteRule') return mbRuleDelete_(ctx, p);
  if (action === 'addFixed') return mbFixedAdd_(ctx, p);
  if (action === 'updateFixed') return mbFixedUpdate_(ctx, p);
  if (action === 'deleteFixed') return mbFixedDelete_(ctx, p);
  if (action === 'applyFixed') return mbFixedApply_(ctx, p);
  if (action === 'deleteSmsLog') return mbLogDelete_(ctx, p);
  return { ok: false, reason: 'UNKNOWN_ACTION' };
}

/* ── 내역 CRUD ── */
function mbValidEntry_(p) {
  var date = mbStr_(p.date).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { err: '날짜를 YYYY-MM-DD 형식으로 입력해 주세요.' };
  var t = mbStr_(p.type).trim();
  var type = (t === '수입' || t === '취소') ? t : '지출';
  var amount = Number(String(p.amount === undefined || p.amount === null ? '' : p.amount).replace(/[^0-9.\-]/g, ''));
  if (!amount) return { err: '금액을 0보다 크게 입력해 주세요.' };
  amount = Math.abs(Math.round(amount));
  if (amount <= 0) return { err: '금액을 0보다 크게 입력해 주세요.' };
  return {
    date: date,
    type: type,
    cat: mbStr_(p.cat).trim() || '기타',
    title: mbStr_(p.title).trim(),
    amount: amount,
    method: mbStr_(p.method).trim(),
    memo: mbStr_(p.memo).trim()
  };
}

function mbAdd_(ctx, p) {
  var v = mbValidEntry_(p);
  if (v.err) return { ok: false, reason: 'INVALID', message: v.err };
  var entries = mbReadEntries_(ctx.sh);
  var id = mbNextId_(entries);
  ctx.sh.appendRow([id, v.date, v.type, v.cat, v.title, v.amount, v.method, mbGuard_(v.memo), mbFmtNow_()]);
  mbRebuildSummary_(ctx, entries.concat([{ id: id, date: v.date, type: v.type, amount: v.amount }]));
  if (mbStr_(p.logId).trim()) {
    var lrow = mbFindRow_(ctx.log, p.logId);
    if (lrow > 0) {
      ctx.log.getRange(lrow, 5).setValue('수동등록');
      ctx.log.getRange(lrow, 11).setValue(id);
    }
  }
  if (p.saveRule === true || p.saveRule === 'true') {
    if (v.title) mbUpsertRule_(ctx, v.title, v.cat);
  }
  return { ok: true, id: id, state: mbState_(ctx, p.ym) };
}

function mbUpdate_(ctx, p) {
  var row = mbFindRow_(ctx.sh, p.id);
  if (row < 0) return { ok: false, reason: 'NOT_FOUND', message: '내역을 찾을 수 없어요.' };
  var v = mbValidEntry_(p);
  if (v.err) return { ok: false, reason: 'INVALID', message: v.err };
  var cur = ctx.sh.getRange(row, 1, 1, 9).getValues()[0];
  ctx.sh.getRange(row, 1, 1, 9).setValues([[
    mbStr_(cur[0]).trim() || mbStr_(p.id),
    v.date, v.type, v.cat, v.title, v.amount, v.method, mbGuard_(v.memo),
    mbStr_(cur[8]).trim() || mbFmtNow_()
  ]]);
  var entries = mbReadEntries_(ctx.sh);
  mbRebuildSummary_(ctx, entries);
  if (p.saveRule === true || p.saveRule === 'true') {
    if (v.title) mbUpsertRule_(ctx, v.title, v.cat);
  }
  return { ok: true, id: mbStr_(p.id), state: mbState_(ctx, p.ym) };
}

function mbDelete_(ctx, p) {
  var row = mbFindRow_(ctx.sh, p.id);
  if (row < 0) return { ok: false, reason: 'NOT_FOUND', message: '내역을 찾을 수 없어요.' };
  ctx.sh.deleteRow(row);
  var entries = mbReadEntries_(ctx.sh);
  mbRebuildSummary_(ctx, entries);
  return { ok: true, state: mbState_(ctx, p.ym) };
}

function mbUpdateBudget_(ctx, p) {
  var b = Number(String(p.budget === undefined || p.budget === null ? '' : p.budget).replace(/[^0-9\-]/g, ''));
  if (!b || b <= 0) return { ok: false, reason: 'INVALID', message: '예산을 0보다 크게 입력해 주세요.' };
  var st = ctx.st;
  var last = st.getLastRow();
  var found = false;
  if (last >= 2) {
    var rows = st.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < rows.length; i++) {
      var k = mbStr_(rows[i][0]).trim();
      if (k === '월예산' || k === 'MONTHLY_BUDGET') {
        st.getRange(i + 2, 2).setValue(b);
        found = true;
        break;
      }
    }
  }
  if (!found) st.appendRow(['월예산', b]);
  return { ok: true, budget: b, state: mbState_(ctx, p.ym) };
}

function mbChangePin_(ctx, p, settings) {
  var np = mbStr_(p.newPin).trim();
  if (!/^\d{4,12}$/.test(np)) return { ok: false, reason: 'INVALID', message: '새 비밀번호는 숫자 4~12자리로 정해 주세요.' };
  if (np === settings.pin) return { ok: false, reason: 'INVALID', message: '지금 비밀번호와 같아요.' };
  var st = ctx.st;
  var last = st.getLastRow();
  var found = false;
  if (last >= 2) {
    var rows = st.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < rows.length; i++) {
      var k = mbStr_(rows[i][0]).trim();
      if (k === 'PIN' || k === '앱PIN') {
        st.getRange(i + 2, 2).setNumberFormat('@');
        st.getRange(i + 2, 2).setValue(np);
        found = true;
        break;
      }
    }
  }
  if (!found) st.appendRow(['앱PIN', np]);
  return { ok: true, state: mbState_(ctx, p.ym) };
}

/* ── 규칙 관리 ── */
function mbRuleAdd_(ctx, p) {
  var kw = mbStr_(p.keyword).trim();
  var cat = mbStr_(p.category).trim();
  if (!kw) return { ok: false, reason: 'INVALID', message: '키워드를 입력해 주세요.' };
  if (!cat) return { ok: false, reason: 'INVALID', message: '카테고리를 선택해 주세요.' };
  var rules = mbReadRules_(ctx.rules);
  var id = mbNextRuleId_(rules);
  ctx.rules.appendRow([id, kw, cat, 'Y', mbFmtNow_()]);
  return { ok: true, id: id, state: mbState_(ctx, p.ym) };
}

function mbRuleUpdate_(ctx, p) {
  var rules = mbReadRules_(ctx.rules);
  var row = -1;
  for (var i = 0; i < rules.length; i++) { if (rules[i].id === mbStr_(p.id).trim()) { row = rules[i].row; break; } }
  if (row < 0) return { ok: false, reason: 'NOT_FOUND', message: '규칙을 찾을 수 없어요.' };
  var kw = mbStr_(p.keyword).trim();
  var cat = mbStr_(p.category).trim();
  if (!kw) return { ok: false, reason: 'INVALID', message: '키워드를 입력해 주세요.' };
  if (!cat) return { ok: false, reason: 'INVALID', message: '카테고리를 선택해 주세요.' };
  ctx.rules.getRange(row, 2).setValue(kw);
  ctx.rules.getRange(row, 3).setValue(cat);
  if (p.active !== undefined) ctx.rules.getRange(row, 4).setValue((p.active === true || p.active === 'true' || p.active === 'Y') ? 'Y' : 'N');
  return { ok: true, state: mbState_(ctx, p.ym) };
}

function mbRuleDelete_(ctx, p) {
  var rules = mbReadRules_(ctx.rules);
  var row = -1;
  for (var i = 0; i < rules.length; i++) { if (rules[i].id === mbStr_(p.id).trim()) { row = rules[i].row; break; } }
  if (row < 0) return { ok: false, reason: 'NOT_FOUND', message: '규칙을 찾을 수 없어요.' };
  ctx.rules.deleteRow(row);
  return { ok: true, state: mbState_(ctx, p.ym) };
}

/* ── 고정지출 관리 ── */
function mbValidFixed_(p) {
  var name = mbStr_(p.name).trim();
  if (!name) return { err: '이름을 입력해 주세요.' };
  var amount = Number(String(p.amount === undefined || p.amount === null ? '' : p.amount).replace(/[^0-9\-]/g, ''));
  amount = Math.abs(Math.round(amount));
  if (!amount) return { err: '금액을 0보다 크게 입력해 주세요.' };
  var day = Number(p.day || 1);
  if (isNaN(day) || day < 1 || day > 31) return { err: '결제일은 1~31 사이로 입력해 주세요.' };
  return {
    name: name,
    amount: amount,
    cat: mbStr_(p.cat).trim() || '기타',
    method: mbStr_(p.method).trim() || '카드',
    day: Math.round(day),
    memo: mbStr_(p.memo).trim(),
    active: !(p.active === false || p.active === 'false' || p.active === 'N')
  };
}

function mbFixedAdd_(ctx, p) {
  var v = mbValidFixed_(p);
  if (v.err) return { ok: false, reason: 'INVALID', message: v.err };
  var items = mbReadFixed_(ctx.fixed);
  var id = mbNextFixedId_(items);
  ctx.fixed.appendRow([id, v.name, v.amount, v.cat, v.method, v.day, mbGuard_(v.memo), v.active ? 'Y' : 'N', '', mbFmtNow_()]);
  return { ok: true, id: id, state: mbState_(ctx, p.ym) };
}

function mbFixedUpdate_(ctx, p) {
  var items = mbReadFixed_(ctx.fixed);
  var row = -1;
  for (var i = 0; i < items.length; i++) { if (items[i].id === mbStr_(p.id).trim()) { row = items[i].row; break; } }
  if (row < 0) return { ok: false, reason: 'NOT_FOUND', message: '고정지출을 찾을 수 없어요.' };
  var v = mbValidFixed_(p);
  if (v.err) return { ok: false, reason: 'INVALID', message: v.err };
  var cur = ctx.fixed.getRange(row, 1, 1, 10).getValues()[0];
  ctx.fixed.getRange(row, 1, 1, 10).setValues([[
    mbStr_(cur[0]).trim() || mbStr_(p.id), v.name, v.amount, v.cat, v.method, v.day, mbGuard_(v.memo),
    v.active ? 'Y' : 'N', mbStr_(cur[8]).trim(), mbStr_(cur[9]).trim() || mbFmtNow_()
  ]]);
  return { ok: true, state: mbState_(ctx, p.ym) };
}

function mbFixedDelete_(ctx, p) {
  var items = mbReadFixed_(ctx.fixed);
  var row = -1;
  for (var i = 0; i < items.length; i++) { if (items[i].id === mbStr_(p.id).trim()) { row = items[i].row; break; } }
  if (row < 0) return { ok: false, reason: 'NOT_FOUND', message: '고정지출을 찾을 수 없어요.' };
  ctx.fixed.deleteRow(row);
  return { ok: true, state: mbState_(ctx, p.ym) };
}

function mbFixedApply_(ctx, p) {
  var ym = mbStr_(p.applyYm).trim();
  if (!/^\d{4}-\d{2}$/.test(ym)) ym = mbFmtToday_().slice(0, 7);
  var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
  var lastDay = new Date(y, m, 0).getDate();
  var items = mbReadFixed_(ctx.fixed);
  var entries = mbReadEntries_(ctx.sh);
  var created = [];
  for (var i = 0; i < items.length; i++) {
    var f = items[i];
    if (!f.active) continue;
    if (f.lastApplied === ym) continue;
    var day = Math.min(f.day, lastDay);
    var date = ym + '-' + mbPad2_(day);
    var id = mbNextId_(entries);
    var memo = '[고정] ' + (f.name + (f.memo ? ' · ' + f.memo : ''));
    ctx.sh.appendRow([id, date, '지출', f.cat, f.name, f.amount, f.method, mbGuard_(memo), mbFmtNow_()]);
    entries.push({ id: id, date: date, type: '지출', amount: f.amount });
    ctx.fixed.getRange(f.row, 9).setValue(ym);
    created.push(id);
  }
  if (created.length) mbRebuildSummary_(ctx, entries);
  return { ok: true, created: created.length, ids: created, state: mbState_(ctx, p.ym) };
}

/* ── 문자 수신 로그 삭제 ── */
function mbLogDelete_(ctx, p) {
  var logs = mbReadLogs_(ctx.log);
  var row = -1;
  for (var i = 0; i < logs.length; i++) { if (logs[i].id === mbStr_(p.id).trim()) { row = logs[i].row; break; } }
  if (row < 0) return { ok: false, reason: 'NOT_FOUND', message: '로그를 찾을 수 없어요.' };
  ctx.log.deleteRow(row);
  return { ok: true, state: mbState_(ctx, p.ym) };
}

/* 테스트 문자로 만든 거래·로그 일괄 삭제 */
function mbDeleteTestEntries_(ctx, p) {
  var removedE = 0, removedL = 0;
  var sh = ctx.sh;
  var last = sh.getLastRow();
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 9).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      var memo = mbStr_(vals[i][7]);
      if (memo.indexOf('[테스트SMS]') >= 0 || memo.indexOf('[테스트 문자]') >= 0) {
        sh.deleteRow(i + 2);
        removedE++;
      }
    }
  }
  var lg = ctx.log;
  var lastL = lg.getLastRow();
  if (lastL >= 2) {
    var lv = lg.getRange(2, 1, lastL - 1, 12).getValues();
    for (var j = lv.length - 1; j >= 0; j--) {
      var reason = mbStr_(lv[j][11]).trim();
      var txt = mbStr_(lv[j][3]);
      if (reason === '테스트' || reason.indexOf('테스트') === 0 || txt.indexOf('[테스트SMS]') >= 0) {
        lg.deleteRow(j + 2);
        removedL++;
      }
    }
  }
  if (removedE || removedL) mbRebuildSummary_(ctx, mbReadEntries_(ctx.sh));
  return { ok: true, removedEntries: removedE, removedLogs: removedL, state: mbState_(ctx, p.ym) };
}

/* ── 카드사 문자 Webhook ── */
function mbSmsWebhook_(rawText, opt) {
  opt = opt || {};
  var ctx = mbEnsure_();
  var settings = mbSettings_(ctx.st);
  var key = mbStr_(opt.key).trim();
  if (!settings.webhookKey || key !== settings.webhookKey) {
    return { ok: false, reason: 'WRONG_KEY', message: '웹훅 키가 올바르지 않아요.' };
  }
  var raw = mbStr_(rawText).trim();
  if (!raw) return { ok: false, reason: 'INVALID', message: '문자 내용이 비어 있어요.' };
  var isTest = !!opt.test;

  var parsed = mbParseSms_(raw);
  if (opt.dryRun) {
    var dryRules = mbReadRules_(ctx.rules);
    var dryCat = parsed.ok ? mbClassify_(parsed.merchant, dryRules) : '';
    return {
      ok: true, result: parsed.ok ? 'dryrun' : (parsed.ignore ? 'ignored' : 'failed'), success: parsed.ok,
      parsed: { ok: parsed.ok, ignore: parsed.ignore, reason: parsed.reason, card: parsed.card, amount: parsed.amount, merchant: parsed.merchant, kind: parsed.kind, date: parsed.date, time: parsed.time, category: dryCat, text: parsed.text }
    };
  }
  var nowStr = mbFmtNow_();
  var hash = mbHash_(parsed.text || raw);
  var logs = mbReadLogs_(ctx.log);
  var lastLogs = logs;

  if (!isTest) {
    var threshold = Utilities.formatDate(new Date(Date.now() - 5 * 60 * 1000), MB_TZ, 'yyyy-MM-dd HH:mm');
    for (var i = lastLogs.length - 1; i >= 0; i--) {
      var l = lastLogs[i];
      if (l.at < threshold) break;
      if (l.hash === hash) {
        mbAppendLog_(ctx, logs, nowStr, hash, raw, '중복', parsed, '', '원문 해시 중복 (5분 내)');
        return { ok: true, result: 'duplicate', reason: 'HASH_DUP', message: '이미 처리된 문자예요 (중복 차단)' };
      }
      if (parsed.ok && l.result === '성공' && l.card === parsed.card && l.amount === parsed.amount && l.merchant === parsed.merchant) {
        mbAppendLog_(ctx, logs, nowStr, hash, raw, '중복', parsed, l.entryId, '카드사+금액+가맹점 중복 (5분 내)');
        return { ok: true, result: 'duplicate', reason: 'SAME_TXN_DUP', message: '같은 결제 문자가 방금 처리됐어요 (중복 차단)' };
      }
    }
  }

  if (!parsed.ok) {
    var res = parsed.ignore ? '무시' : '실패';
    mbAppendLog_(ctx, logs, nowStr, hash, raw, res, parsed, '', parsed.reason || '파싱 실패');
    return { ok: true, result: parsed.ignore ? 'ignored' : 'failed', reason: parsed.reason, message: parsed.reason || '문자를 해석하지 못했어요' };
  }

  var rules = mbReadRules_(ctx.rules);
  var cat = mbClassify_(parsed.merchant, rules);
  var title = parsed.merchant || (parsed.card ? parsed.card + ' 결제' : '문자결제');
  var memo = (isTest ? '[테스트SMS] ' : '[문자] ') + parsed.text;
  if (memo.length > 400) memo = memo.slice(0, 400);
  var entries = mbReadEntries_(ctx.sh);
  var id = mbNextId_(entries);
  ctx.sh.appendRow([id, parsed.date, parsed.kind, cat, mbGuard_(title), parsed.amount, parsed.card || '카드', mbGuard_(memo), nowStr]);
  entries.push({ id: id, date: parsed.date, type: parsed.kind, amount: parsed.amount });
  mbRebuildSummary_(ctx, entries);
  mbAppendLog_(ctx, logs, nowStr, hash, raw, '성공', parsed, id, isTest ? '테스트' : '');

  return {
    ok: true, result: 'success', id: id, category: cat, test: isTest,
    entry: { id: id, date: parsed.date, time: parsed.time, type: parsed.kind, cat: cat, title: title, amount: parsed.amount, method: parsed.card, memo: memo },
    parsed: { card: parsed.card, amount: parsed.amount, merchant: parsed.merchant, kind: parsed.kind, date: parsed.date, time: parsed.time, category: cat },
    message: parsed.kind + ' ' + parsed.amount + '원 · ' + title + ' → ' + cat
  };
}

function mbAppendLog_(ctx, logs, nowStr, hash, raw, result, parsed, entryId, reason) {
  var id = mbNextLogId_(logs);
  var date = parsed && parsed.ok ? parsed.date : '';
  ctx.log.appendRow([
    id, nowStr, hash, mbGuard_(raw), result,
    parsed && parsed.card ? parsed.card : '',
    parsed && parsed.amount ? parsed.amount : '',
    parsed && parsed.merchant ? parsed.merchant : '',
    parsed && parsed.kind ? parsed.kind : '',
    date, entryId || '', reason || ''
  ]);
  logs.push({ id: id, at: nowStr, hash: hash, text: raw, result: result, card: parsed ? parsed.card : '', amount: parsed ? parsed.amount : 0, merchant: parsed ? parsed.merchant : '', kind: parsed ? parsed.kind : '', date: date, entryId: entryId || '', reason: reason || '', row: -1 });
}
