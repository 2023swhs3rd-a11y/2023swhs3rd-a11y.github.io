/**
 * 2027 진로진학 길찾기 상담 신청 → 구글 시트에 모으는 Apps Script (gilchatgi/index.html 과 짝)
 *
 * 쓰는 법(자세한 것은 gilchatgi/README.md)
 * 1. 새 구글 시트를 만들고 확장 프로그램 › Apps Script 를 열어 이 파일 내용을 모두 붙여 넣고 저장(Ctrl+S)한다.
 * 2. 실행할 함수 목록에서 setup 을 골라 ▶실행 → 권한 허용. 탭(설정·학생명단·신청)이 생긴다.
 * 3. [설정] 탭에서 신청 시작·마감을 확인하고, [학생명단] 탭에 1·2학년 학번·이름을 붙여 넣는다(권장).
 * 4. 배포 › 새 배포 › 유형: 웹 앱, 실행: 나, 액세스: 모든 사용자 → 배포.
 * 5. 나온 웹 앱 주소(https://script.google.com/macros/s/…/exec)를 gilchatgi/index.html 의
 *    <main id="app" data-endpoint="…"> 에 넣는다.
 *
 * 지키는 규칙
 * - 1·2학년만 받는다(학번 첫 자리 1 또는 2).
 * - 학번 하나에 신청서 1장. 같은 학번이 다시 내면, 학생 연락처까지 같을 때만 새 내용으로 덮어쓴다(신청 기간 안에서만).
 * - 자료 제공(상담신청서·성적·학교생활기록부를 상담교사에게 일시 제공, 상담 후 파기)에 동의해야 받는다.
 * - 상담 참여는 "학생만" 또는 "학생+학부모"만 받는다(학부모만 참여는 받지 않는다).
 * - 내신은 5등급제(1.00~5.00)만, 모의고사는 3·6·9·10월만 받고 빈 칸을 허용한다.
 * - [설정] 탭의 "결과 공개"를 Y로 바꾸면, 학생이 "내 신청 확인"에서 [신청] 탭의 선발·상담 시각·장소를 볼 수 있다.
 */

const SHEET = { CONFIG: '설정', ROSTER: '학생명단', APPLY: '신청' };
const MONTHS = ['3월', '6월', '9월', '10월'];
const SUBJECT_GROUPS = ['2-1 사회', '2-1 과학', '2-2 사회', '2-2 과학', '3-1 사회', '3-1 과학', '기타'];
const HEADER = [
  '제출 시각', '수정 시각', '학번', '학년', '이름', '학생 연락처', '학부모 연락처', '상담 참여',
  '희망 직업·계열', '특별전형(농어촌 등)',
  '희망1 (대학/학과/전형)', '희망2 (대학/학과/전형)', '희망3 (대학/학과/전형)',
  '내신 주요교과(5등급제)', '내신 전교과(5등급제)',
  ...SUBJECT_GROUPS.map(g => '선택과목 ' + g),
  ...MONTHS.map(m => '모의고사 ' + m),
  '강점', '보완', '질문', '자료 제공 동의', '작성 칸 수', '질문 글자 수',
  '선발', '상담 시각', '상담 장소', '상담 교사', '비고',
];
// 학생이 덮어써도 지우지 않는 선생님 칸(선발~비고)
const TEACHER_COLS = 5;
const COL = Object.fromEntries(HEADER.map((h, i) => [h, i + 1]));

/* ───────── 처음 한 번: 시트 만들기 ───────── */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Seoul');

  const cfg = sheet_(SHEET.CONFIG);
  if (cfg.getLastRow() === 0) {
    cfg.getRange('A1:B1').setValues([['항목', '값']]).setFontWeight('bold');
    cfg.getRange('A2:A5').setValues([['신청 시작'], ['신청 마감(비우면 마감 시각 없음)'], ['결과 공개(Y/N)'], ['결과 안내 문구(선택)']]);
    cfg.getRange('B2').setValue(new Date(2026, 11, 28, 17, 0)); // 2026.12.28.(월) 17:00
    cfg.getRange('B3').setValue('');
    cfg.getRange('B4').setValue('N');
    cfg.getRange('B5').setValue('');
    cfg.getRange('B2:B3').setNumberFormat('yyyy-mm-dd hh:mm');
    cfg.getRange('A7').setValue('· 결과 공개를 Y로 바꾸면 학생이 "내 신청 확인"에서 [신청] 탭의 선발(체크)·상담 시각·상담 장소를 볼 수 있습니다.');
    cfg.getRange('A8').setValue('· [학생명단] 탭에 학번·이름을 넣으면 명단에 있는 학생만 신청할 수 있습니다(비워 두면 1·2학년 누구나).');
    cfg.setColumnWidth(1, 260);
    cfg.setColumnWidth(2, 220);
  }

  const roster = sheet_(SHEET.ROSTER);
  if (roster.getLastRow() === 0) {
    roster.getRange('A1:B1').setValues([['학번', '이름']]).setFontWeight('bold');
    roster.getRange('A:A').setNumberFormat('@');
    roster.setFrozenRows(1);
  }

  const ap = sheet_(SHEET.APPLY);
  if (ap.getLastRow() === 0) {
    ap.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold').setWrap(true);
    ap.getRange('A:B').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    ap.getRange(1, COL['학번'], ap.getMaxRows(), 1).setNumberFormat('@');
    ap.getRange(1, COL['학생 연락처'], ap.getMaxRows(), 2).setNumberFormat('@');
    ap.getRange(2, COL['선발'], ap.getMaxRows() - 1, 1).insertCheckboxes();
    ap.setFrozenRows(1);
    ap.setFrozenColumns(COL['이름']);
  }
  SpreadsheetApp.flush();
}

/* ───────── 화면이 부르는 곳 ───────── */
function doGet() {
  try {
    const c = config_();
    return json_({ ok: true, now: Date.now(), start: c.start ? c.start.getTime() : null, end: c.end ? c.end.getTime() : null, roster: c.roster.size > 0 });
  } catch (err) {
    return json_({ ok: false, code: 'error' });
  }
}

function doPost(e) {
  let d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, code: 'bad' }); }
  if (d.website) return json_({ ok: false, code: 'bad' }); // 사람 눈에 안 보이는 칸을 채운 것은 스팸 봇

  const sid = String(d.sid || '').trim();
  const name = String(d.name || '').replace(/\s+/g, '');
  if (!/^[12]\d{4}$/.test(sid) || Number(sid.slice(1, 3)) < 1 || Number(sid.slice(3)) < 1) return json_({ ok: false, code: 'sid' });
  if (!/^[가-힣A-Za-z]{2,20}$/.test(name)) return json_({ ok: false, code: 'name' });
  const sphone = phone_(d.sphone);
  if (!sphone) return json_({ ok: false, code: 'sphone' });

  if (d.action === 'check') return json_(check_(sid, name, sphone));
  if (d.action !== 'apply') return json_({ ok: false, code: 'bad' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, code: 'busy' });
  try {
    const cfg = config_();
    const now = new Date();
    if (cfg.start && now < cfg.start) return json_({ ok: false, code: 'notyet' });
    if (cfg.end && now > cfg.end) return json_({ ok: false, code: 'closed' });
    if (cfg.roster.size > 0 && cfg.roster.get(sid) !== name) return json_({ ok: false, code: 'roster' });

    const v = validate_(d);
    if (v.code) return json_({ ok: false, code: v.code, field: v.field });

    const ap = sheet_(SHEET.APPLY);
    const n = ap.getLastRow() - 1;
    const ids = n > 0 ? ap.getRange(2, COL['학번'], n, 1).getValues().map(r => String(r[0])) : [];
    const idx = ids.indexOf(sid);

    const pphone = phone_(d.pphone) || '';
    const row = [
      now, '', sid, Number(sid[0]), clean_(name, 20), sphone, pphone, v.attend,
      clean_(d.job, 100), clean_(d.special, 60),
      ...[0, 1, 2].map(i => univ_(d.univ && d.univ[i])),
      v.gpaMain, v.gpaAll,
      ...SUBJECT_GROUPS.map(g => (v.subjects[g] || []).join(', ')),
      ...MONTHS.map(m => mock_(d.mock && d.mock[m], d.t1name, d.t2name)),
      clean_(d.strong, 1000), clean_(d.weak, 1000), clean_(d.question, 2000), '동의함',
    ];
    const filled = row.slice(8, row.length - 1).filter(x => x !== '' && x !== null).length;
    row.push(filled, String(d.question || '').trim().length);

    if (idx >= 0) {
      const r = idx + 2;
      const old = ap.getRange(r, 1, 1, COL['학생 연락처']).getValues()[0];
      if (String(old[COL['학생 연락처'] - 1]) !== sphone) return json_({ ok: false, code: 'dup' });
      row[0] = old[0];        // 처음 제출 시각은 그대로(선착 순서 보존)
      row[1] = now;           // 수정 시각
      ap.getRange(r, 1, 1, row.length).setValues([row]); // 선생님 칸(선발~비고)은 건드리지 않는다
      SpreadsheetApp.flush();
      return json_({ ok: true, updated: true, at: fmt_(now) });
    }
    const r = ap.getLastRow() + 1;
    ap.getRange(r, 1, 1, row.length).setValues([row]);
    ap.getRange(r, COL['선발']).insertCheckboxes();
    SpreadsheetApp.flush();
    return json_({ ok: true, updated: false, at: fmt_(now) });
  } catch (err) {
    return json_({ ok: false, code: 'error' });
  } finally {
    lock.releaseLock();
  }
}

/* ───────── 검사 ───────── */
function validate_(d) {
  if (d.agree !== true) return { code: 'agree' };
  const attend = d.attend === 'student' ? '학생만' : d.attend === 'both' ? '학생+학부모' : '';
  if (!attend) return { code: 'attend' };
  if (d.attend === 'both' && !phone_(d.pphone)) return { code: 'pphone' };
  if (d.pphone && !phone_(d.pphone)) return { code: 'pphone' };
  if (String(d.question || '').trim().length < 10) return { code: 'question' };

  const gpa = (x, f) => {
    if (x === '' || x === null || x === undefined) return { v: '' };
    const n = Number(x);
    if (!(n >= 1 && n <= 5)) return { code: 'gpa', field: f };
    return { v: Math.round(n * 100) / 100 };
  };
  const g1 = gpa(d.gpaMain, 'gpaMain'); if (g1.code) return g1;
  const g2 = gpa(d.gpaAll, 'gpaAll'); if (g2.code) return g2;

  const subjects = {};
  const src = d.subjects || {};
  for (const g of SUBJECT_GROUPS) {
    const list = Array.isArray(src[g]) ? src[g].map(s => clean_(s, 30)).filter(Boolean).slice(0, 10) : [];
    subjects[g] = list;
  }

  const mock = d.mock || {};
  for (const m of MONTHS) {
    const o = mock[m] || {};
    for (const k of Object.keys(o)) {
      const val = o[k];
      if (val === '' || val === null || val === undefined) continue;
      const n = Number(val);
      const isGrade = /_g$/.test(k);
      if (!Number.isInteger(n) || n < (isGrade ? 1 : 0) || n > (isGrade ? 9 : 100)) return { code: 'mock', field: m };
    }
  }
  return { attend, gpaMain: g1.v, gpaAll: g2.v, subjects };
}

/* ───────── 내 신청 확인(학번·이름·학생 연락처가 모두 맞아야) ───────── */
function check_(sid, name, sphone) {
  const ap = sheet_(SHEET.APPLY);
  const n = ap.getLastRow() - 1;
  if (n < 1) return { ok: true, found: false };
  const rows = ap.getRange(2, 1, n, HEADER.length).getValues();
  const r = rows.find(x => String(x[COL['학번'] - 1]) === sid && String(x[COL['이름'] - 1]).replace(/\s+/g, '') === name && String(x[COL['학생 연락처'] - 1]) === sphone);
  if (!r) return { ok: true, found: false };
  const cfg = config_();
  const out = { ok: true, found: true, at: fmt_(r[0]), edited: r[1] ? fmt_(r[1]) : '', attend: String(r[COL['상담 참여'] - 1]) };
  if (cfg.publish) {
    out.result = {
      selected: r[COL['선발'] - 1] === true,
      time: String(r[COL['상담 시각'] - 1] instanceof Date ? fmt_(r[COL['상담 시각'] - 1]) : r[COL['상담 시각'] - 1] || ''),
      room: String(r[COL['상담 장소'] - 1] || ''),
      note: cfg.note,
    };
  }
  return out;
}

/* ───────── 안쪽 함수 ───────── */
function config_() {
  const cfg = sheet_(SHEET.CONFIG);
  const kv = cfg.getRange('B2:B5').getValues().map(r => r[0]);
  const toDate = v => (v instanceof Date && !isNaN(v)) ? v : null;
  const roster = new Map();
  const rs = sheet_(SHEET.ROSTER);
  if (rs.getLastRow() > 1) {
    rs.getRange(2, 1, rs.getLastRow() - 1, 2).getValues().forEach(r => {
      const s = String(r[0]).trim();
      if (s) roster.set(s, String(r[1]).replace(/\s+/g, ''));
    });
  }
  return { start: toDate(kv[0]), end: toDate(kv[1]), publish: String(kv[2]).trim().toUpperCase() === 'Y', note: String(kv[3] || ''), roster };
}

// 010-1234-5678 꼴로 맞춘다. 잘못된 번호면 ''
function phone_(v) {
  const s = String(v || '').replace(/\D/g, '');
  if (!/^01[016789]\d{7,8}$/.test(s)) return '';
  return s.length === 11 ? `${s.slice(0, 3)}-${s.slice(3, 7)}-${s.slice(7)}` : `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`;
}

function univ_(u) {
  if (!u) return '';
  const a = [clean_(u.u, 40), clean_(u.m, 40), clean_(u.t, 40)];
  return a.some(Boolean) ? a.map(x => x || '-').join(' / ') : '';
}

// "국 85/2 · 수 70/4 · 영 88점/2 · 통합사회 90/1 · 통합과학 -/3" 꼴. 모두 비었으면 ''
function mock_(o, t1, t2) {
  if (!o) return '';
  const v = k => (o[k] === '' || o[k] === null || o[k] === undefined) ? '' : String(Number(o[k]));
  const part = (label, a, b, unit) => {
    const x = v(a), y = v(b);
    return (x || y) ? `${label} ${x ? x + (unit || '') : '-'}/${y || '-'}` : '';
  };
  const list = [
    part('국', 'kor_p', 'kor_g'), part('수', 'math_p', 'math_g'), part('영', 'eng_raw', 'eng_g', '점'),
    part(clean_(t1, 15) || '탐1', 't1_p', 't1_g'), part(clean_(t2, 15) || '탐2', 't2_p', 't2_g'),
  ].filter(Boolean);
  return list.join(' · ');
}

function fmt_(d) {
  return d instanceof Date ? Utilities.formatDate(d, 'Asia/Seoul', 'yyyy.MM.dd. HH:mm') : '';
}

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

// 너무 긴 글은 자르고, =·+·-·@ 로 시작하는 글은 수식으로 읽히지 않게 앞에 ' 를 붙인다
function clean_(v, n) {
  const s = String(v === undefined || v === null ? '' : v).trim().slice(0, n);
  return /^[=+\-@\t\r\n]/.test(s) ? "'" + s : s;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
