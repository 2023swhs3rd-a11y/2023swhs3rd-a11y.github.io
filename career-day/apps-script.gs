/**
 * 진로체험활동 신청 → 구글 시트에 모으는 Apps Script (career-day/index.html 과 짝)
 *
 * 쓰는 법(자세한 것은 career-day/README.md)
 * 1. 새 구글 시트를 만들고 확장 프로그램 › Apps Script 를 열어 이 파일 내용을 모두 붙여 넣고 저장한다.
 * 2. 위쪽 함수 목록에서 setup 을 골라 ▶실행 → 권한 허용. 시트 탭(설정·학생명단·신청·현황·프로그램별 명단)이 생긴다.
 * 3. [설정] 탭에서 정원, 신청 시작·마감 시각을 고치고, [학생명단] 탭에 학번·이름을 붙여 넣는다(권장).
 * 4. 배포 › 새 배포 › 유형: 웹 앱, 실행: 나, 액세스: 모든 사용자 → 배포.
 * 5. 나온 웹 앱 주소(https://script.google.com/macros/s/…/exec)를 career-day/index.html 의
 *    <main id="app" data-endpoint="…"> 에 넣는다.
 *
 * 지키는 규칙
 * - 학생 1명은 프로그램 1개만(학번으로 확인). 한 번 낸 신청은 학생이 바꾸거나 취소할 수 없다(담당 교사가 시트에서 고친다).
 * - 정원이 차면 더 받지 않는다. 동시에 눌러도 LockService로 한 건씩 처리하므로 정원을 넘지 않는다.
 * - 반려견 지도사는 "개를 무서워하지 않음"과 "개 알레르기 없음"을 모두 확인한 학생만 받는다.
 * - [학생명단] 탭에 한 명이라도 있으면 학번·이름이 명단과 맞아야 받는다(남의 학번이나 가짜 학번으로 자리를 채우는 것을 막는다).
 */

const SHEET = { CONFIG: '설정', ROSTER: '학생명단', APPLY: '신청', SUMMARY: '현황' };
const APPLY_HEADER = ['신청 시각', '학번', '이름', '프로그램', '시간', '장소', '강아지 확인', '안내 동의', '출석', '비고'];
const DEFAULT_PROGRAMS = [
  // id, 프로그램, 시간, 장소, 정원, 강아지 수업
  ['crew', '항공승무원', '1·2교시 (09:05~10:35)', '화학실', 30, 'N'],
  ['dog', '반려견 지도사', '1·2교시 (09:05~10:35)', '지구과학실', 30, 'Y'],
  ['fashion', '패션디자이너', '1·2교시 (09:05~10:35)', '물리실', 30, 'N'],
  ['color', '퍼스널컬러', '3·4교시 (10:45~12:15)', '화학실', 30, 'N'],
  ['bake', '베이킹&바리스타', '6·7교시 (14:00~15:30)', '기술가사실', 30, 'N'],
];

/* ───────── 처음 한 번: 시트 만들기 ───────── */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Seoul');

  const cfg = sheet_(SHEET.CONFIG);
  if (cfg.getLastRow() === 0) {
    cfg.getRange(1, 1, 1, 6).setValues([['id(고치지 마세요)', '프로그램', '시간', '장소', '정원', '강아지 수업(Y/N)']]);
    cfg.getRange(2, 1, DEFAULT_PROGRAMS.length, 6).setValues(DEFAULT_PROGRAMS);
    cfg.getRange('H1:I1').setValues([['항목', '값']]);
    cfg.getRange('H2:H4').setValues([['신청 시작'], ['신청 마감'], ['행사 날짜(화면 표시용)']]);
    const now = new Date();
    cfg.getRange('I2').setValue(now);
    cfg.getRange('I3').setValue(new Date(now.getTime() + 7 * 24 * 3600 * 1000));
    cfg.getRange('I4').setValue('');
    cfg.getRange('I2:I3').setNumberFormat('yyyy-mm-dd hh:mm');
    cfg.getRange('H6').setValue('· 정원·시간·장소·날짜는 여기서 고치면 신청 화면에 바로 반영됩니다. 신청 시작·마감은 날짜와 시각을 함께 적으세요.');
    cfg.getRange('H7').setValue('· [학생명단] 탭에 학번·이름을 넣으면 명단에 있는 학생만 신청할 수 있습니다(비워 두면 누구나 신청 가능).');
    cfg.getRange('1:1').setFontWeight('bold');
    cfg.setFrozenRows(1);
    cfg.autoResizeColumns(1, 9);
  }

  const roster = sheet_(SHEET.ROSTER);
  if (roster.getLastRow() === 0) {
    roster.getRange('A1:B1').setValues([['학번', '이름']]).setFontWeight('bold');
    roster.getRange('A:A').setNumberFormat('@'); // 학번을 글자로(앞자리 0이 사라지지 않게)
    roster.setFrozenRows(1);
  }

  const ap = sheet_(SHEET.APPLY);
  if (ap.getLastRow() === 0) {
    ap.appendRow(APPLY_HEADER);
    ap.getRange('1:1').setFontWeight('bold');
    ap.getRange('B:B').setNumberFormat('@');
    ap.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    ap.getRange('I2:I').insertCheckboxes();
    ap.setFrozenRows(1);
  }

  // 현황: 프로그램별 신청 인원과 남은 자리(수식이라 신청이 들어오면 저절로 바뀐다)
  const sm = sheet_(SHEET.SUMMARY);
  sm.clear();
  sm.getRange('A1:G1').setValues([['프로그램', '시간', '장소', '정원', '신청', '남은 자리', '출석']]).setFontWeight('bold');
  const n = cfg.getLastRow() - 1;
  for (let i = 0; i < n; i++) {
    const r = i + 2;
    sm.getRange(r, 1, 1, 7).setFormulas([[
      `='${SHEET.CONFIG}'!B${r}`, `='${SHEET.CONFIG}'!C${r}`, `='${SHEET.CONFIG}'!D${r}`, `='${SHEET.CONFIG}'!E${r}`,
      `=COUNTIF('${SHEET.APPLY}'!D:D, A${r})`, `=D${r}-E${r}`,
      `=COUNTIFS('${SHEET.APPLY}'!D:D, A${r}, '${SHEET.APPLY}'!I:I, TRUE)`,
    ]]);
  }
  sm.getRange(n + 2, 1, 1, 7).setFormulas([[
    '="합계"', '=""', '=""', `=SUM(D2:D${n + 1})`, `=SUM(E2:E${n + 1})`, `=SUM(F2:F${n + 1})`, `=SUM(G2:G${n + 1})`,
  ]]);
  sm.getRange(n + 2, 1, 1, 7).setFontWeight('bold');
  sm.getRange(n + 4, 1).setValue('· 학생 명단에 있는데 아직 신청하지 않은 학생은 [미신청] 탭에서 봅니다.');
  sm.setFrozenRows(1);

  // 프로그램별 명단: 출석부로 그대로 인쇄할 수 있게 학번 순으로 정렬
  const programs = cfg.getRange(2, 2, n, 1).getValues().map(r => String(r[0]));
  programs.forEach(name => {
    const sh = sheet_('명단_' + name.replace(/[&\/\\?*\[\]:]/g, ''));
    sh.clear();
    sh.getRange('A1').setFormula(
      `=QUERY('${SHEET.APPLY}'!A:F, "select B, C, E, F where D = '${name.replace(/'/g, "''")}' order by B label B '학번', C '이름', E '시간', F '장소'", 1)`
    );
    sh.getRange('E1:F1').setValues([['출석 확인', '서명']]).setFontWeight('bold');
    sh.getRange('1:1').setFontWeight('bold');
    sh.setFrozenRows(1);
  });

  // 미신청: 학생명단에 있는데 신청 탭에 없는 학생(담임 안내용)
  const un = sheet_('미신청');
  un.clear();
  un.getRange('A1').setFormula(
    `=IFERROR(FILTER('${SHEET.ROSTER}'!A2:B, '${SHEET.ROSTER}'!A2:A<>"", ISNA(MATCH('${SHEET.ROSTER}'!A2:A&"", '${SHEET.APPLY}'!B2:B&"", 0))), "명단이 비어 있거나 모두 신청했습니다")`
  );
  SpreadsheetApp.flush();
}

/* ───────── 화면이 부르는 곳 ───────── */
// GET ?action=status : 프로그램별 남은 자리와 신청 기간
function doGet(e) {
  try {
    return json_(status_());
  } catch (err) {
    return json_({ ok: false, code: 'error' });
  }
}

// POST {action:'apply', sid, name, program, agree, dogOk} 또는 {action:'check', sid, name}
function doPost(e) {
  let d;
  try {
    d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, code: 'bad' });
  }
  if (d.website) return json_({ ok: false, code: 'bad' }); // 사람 눈에 안 보이는 칸을 채운 것은 스팸 봇

  const sid = String(d.sid || '').trim();
  const name = String(d.name || '').replace(/\s+/g, '');
  if (!/^[1-3]\d{4}$/.test(sid) || Number(sid.slice(1, 3)) < 1 || Number(sid.slice(3)) < 1) return json_({ ok: false, code: 'sid' });
  if (!/^[가-힣A-Za-z]{2,20}$/.test(name)) return json_({ ok: false, code: 'name' });

  if (d.action === 'check') return json_(check_(sid, name));
  if (d.action !== 'apply') return json_({ ok: false, code: 'bad' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, code: 'busy' });
  try {
    const cfg = config_();
    const now = new Date();
    if (cfg.start && now < cfg.start) return json_({ ok: false, code: 'notyet' });
    if (cfg.end && now > cfg.end) return json_({ ok: false, code: 'closed' });

    if (cfg.roster.size > 0) {
      const rn = cfg.roster.get(sid);
      if (!rn || rn !== name) return json_({ ok: false, code: 'roster' });
    }

    const p = cfg.programs.find(x => x.id === d.program);
    if (!p) return json_({ ok: false, code: 'bad' });
    if (d.agree !== true) return json_({ ok: false, code: 'agree' });
    if (p.dog && d.dogOk !== true) return json_({ ok: false, code: 'dog' });

    const ap = sheet_(SHEET.APPLY);
    const rows = ap.getLastRow() > 1 ? ap.getRange(2, 1, ap.getLastRow() - 1, 6).getValues() : [];
    const mine = rows.find(r => String(r[1]) === sid);
    if (mine) { const t = now_(cfg, mine); return json_({ ok: false, code: 'dup', program: String(mine[3]), time: t.time, room: t.room }); }

    const count = rows.filter(r => String(r[3]) === p.name).length;
    if (count >= p.cap) return json_({ ok: false, code: 'full' });

    ap.appendRow([now, sid, clean_(name), p.name, p.time, p.room, p.dog ? '확인함' : '', '동의함', false, '']);
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove('status');
    return json_({ ok: true, program: p.name, time: p.time, room: p.room, date: cfg.date, at: Utilities.formatDate(now, 'Asia/Seoul', 'M월 d일 HH:mm:ss') });
  } catch (err) {
    return json_({ ok: false, code: 'error' });
  } finally {
    lock.releaseLock();
  }
}

/* ───────── 안쪽 함수 ───────── */
function status_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('status');
  if (hit) return JSON.parse(hit);
  const cfg = config_();
  const ap = sheet_(SHEET.APPLY);
  const names = ap.getLastRow() > 1 ? ap.getRange(2, 4, ap.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
  const now = new Date();
  const out = {
    ok: true,
    now: now.getTime(),
    start: cfg.start ? cfg.start.getTime() : null,
    end: cfg.end ? cfg.end.getTime() : null,
    date: cfg.date,
    roster: cfg.roster.size > 0,
    programs: cfg.programs.map(p => ({
      id: p.id, name: p.name, time: p.time, room: p.room, cap: p.cap, dog: p.dog,
      count: names.filter(n => n === p.name).length,
    })),
  };
  cache.put('status', JSON.stringify(out), 5); // 많은 학생이 한꺼번에 열어도 시트를 5초에 한 번만 읽는다
  return out;
}

function check_(sid, name) {
  const ap = sheet_(SHEET.APPLY);
  const rows = ap.getLastRow() > 1 ? ap.getRange(2, 1, ap.getLastRow() - 1, 6).getValues() : [];
  const r = rows.find(x => String(x[1]) === sid && String(x[2]).replace(/\s+/g, '') === name);
  if (!r) return { ok: true, found: false };
  const cfg = config_();
  const t = now_(cfg, r);
  return { ok: true, found: true, program: String(r[3]), time: t.time, room: t.room, date: cfg.date };
}

// 신청한 뒤 [설정]에서 시간·장소를 바꿨어도 학생에게는 지금 값을 보여 준다(프로그램 이름으로 찾고, 없으면 신청 때 값)
function now_(cfg, row) {
  const p = cfg.programs.find(x => x.name === String(row[3]));
  return { time: p ? p.time : String(row[4]), room: p ? p.room : String(row[5]) };
}

function config_() {
  const cfg = sheet_(SHEET.CONFIG);
  const last = cfg.getLastRow();
  const programs = cfg.getRange(2, 1, Math.max(last - 1, 1), 6).getValues()
    .filter(r => r[0] && r[1])
    .map(r => ({
      id: String(r[0]).trim(), name: String(r[1]).trim(), time: String(r[2]).trim(), room: String(r[3]).trim(),
      cap: Number(r[4]) || 0, dog: String(r[5]).trim().toUpperCase() === 'Y',
    }));
  const kv = cfg.getRange('I2:I4').getValues().map(r => r[0]);
  const toDate = v => (v instanceof Date && !isNaN(v)) ? v : null;
  const date = kv[2] instanceof Date ? Utilities.formatDate(kv[2], 'Asia/Seoul', 'M월 d일') : String(kv[2] || '');

  const roster = new Map();
  const rs = sheet_(SHEET.ROSTER);
  if (rs.getLastRow() > 1) {
    rs.getRange(2, 1, rs.getLastRow() - 1, 2).getValues().forEach(r => {
      const s = String(r[0]).trim();
      if (s) roster.set(s, String(r[1]).replace(/\s+/g, ''));
    });
  }
  return { programs, start: toDate(kv[0]), end: toDate(kv[1]), date, roster };
}

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

// =·+·-·@ 로 시작하는 글은 수식으로 읽히지 않게 앞에 ' 를 붙인다
function clean_(v) {
  const s = String(v || '').trim().slice(0, 20);
  return /^[=+\-@\t\r\n]/.test(s) ? "'" + s : s;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
