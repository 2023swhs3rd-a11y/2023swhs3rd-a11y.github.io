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
 *   모의고사는 국어·수학·통합사회·통합과학은 백분위/등급, 영어는 등급만 받는다(원점수 받지 않음).
 * - 상담카드: 시트 메뉴 [길찾기 상담 › 상담카드 열기]가 열쇠 붙은 cards.html 주소를 열어 준다.
 *   카드 자료는 열쇠가 맞을 때만 내보내며, 연락처는 카드에 넣지 않는다.
 *   코드를 고친 뒤에는 배포 › 배포 관리 › 수정 › 버전: 새 버전 으로 다시 배포해야 반영된다.
 * - [설정] 탭의 "결과 공개"를 Y로 바꾸면, 학생이 "내 신청 확인"에서 [신청] 탭의 선발·상담 시각·장소를 볼 수 있다.
 * - 희망 타임(1~6타임 중 가능한 것 모두 + 1순위 1개)을 받는다.
 * - [신청불가] 탭에 적힌 학번은 신청을 받지 않는다(예: 지난 행사 무단 불참).
 *
 * 자동 배정(시트 메뉴 [길찾기 상담 › 자동 배정 만들기])
 * - [교사명단] 탭: 첫 줄의 칸 이름으로 읽는다(순서 상관없음). 강사명(또는 상담 교사)·학교명·시작시간·상담 장소,
 *   전문 계열(선택)·참여(N이면 빼기). 시작 17:00 이면 1~6타임, 18:00/18:10 이면 3~6타임.
 *   시작시간이 비어 있으면 아직 확정되지 않은 강사로 보고 배정에서 뺀다.
 * - [1학기] 탭: 1학기 신청 학생의 학번·결과(선발/미선발)·1학기 상담 교사.
 * - 우선순위: ① 성실 작성(상·중·하) ② 학부모 동행 ③ 1학기 미선발 ④ 2학년
 *            → 같으면 1학기 상담을 안 받은 학생 → 성실 점수 → 먼저 낸 학생.
 * - 1학기에 만난 교사와는 다시 짝짓지 않는다. 희망 타임 안에서만, 1순위 타임을 먼저 찾는다.
 * - 결과는 [배정]·[배정표] 탭에만 만든다. 확인·수정 뒤 메뉴의 "배정 결과를 신청 탭에 반영"을 눌러야
 *   [신청] 탭의 선발·상담 시각·장소·교사가 채워진다.
 *   (코드를 붙여 넣은 뒤 setup 을 한 번 더 실행하면 새 탭과 새 칸이 생긴다. 이미 있는 자료는 그대로 둔다.)
 */

const SHEET = { CONFIG: '설정', ROSTER: '학생명단', APPLY: '신청', BLOCK: '신청불가', PREV: '1학기', TEACHER: '교사명단', ASSIGN: '배정', GRID: '배정표' };
// 상담 타임(30분, 5분 쉬고 다음 타임)
const SLOTS = [[1, '17:00', '17:30'], [2, '17:35', '18:05'], [3, '18:10', '18:40'], [4, '18:45', '19:15'], [5, '19:20', '19:50'], [6, '19:55', '20:25']];
const slotLabel_ = n => `${n}타임 ${SLOTS[n - 1][1]}~${SLOTS[n - 1][2]}`;
const MONTHS = ['3월', '6월', '9월', '10월'];
const SUBJECT_GROUPS = ['2-1 사회', '2-1 과학', '2-2 사회', '2-2 과학', '3-1 사회', '3-1 과학', '기타'];
const HEADER = [
  '제출 시각', '수정 시각', '학번', '학년', '이름', '학생 연락처', '학부모 연락처', '상담 참여',
  '희망 타임', '1순위 타임',
  '희망 직업·계열', '특별전형(농어촌 등)',
  '희망1 (대학/학과/전형)', '희망2 (대학/학과/전형)', '희망3 (대학/학과/전형)',
  '내신 주요교과(5등급제)', '내신 전교과(5등급제)',
  ...SUBJECT_GROUPS.map(g => '선택과목 ' + g),
  ...MONTHS.map(m => '모의고사 ' + m),
  '강점', '보완', '질문', '자료 제공 동의', '작성 칸 수', '질문 글자 수',
  '성실(직접)', '선발', '상담 시각', '상담 장소', '상담 교사', '비고',
];
// 학생이 덮어써도 지우지 않는 선생님 칸(성실(직접)~비고). 성실(직접)에 상/중/하를 적으면 자동 판단 대신 쓴다
const COL = Object.fromEntries(HEADER.map((h, i) => [h, i + 1]));
const CARDS_URL = 'https://2023swhs3rd-a11y.github.io/gilchatgi/cards.html';
// 모의고사 칸 이름(카드·시트 공통). 영어는 등급만
const MOCK_KEYS = [['국', 'kor_p', 'kor_g'], ['수', 'math_p', 'math_g'], ['영', null, 'eng_g'], ['통사', 't1_p', 't1_g'], ['통과', 't2_p', 't2_g']];

/* ───────── 시트 메뉴 ───────── */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('길찾기 상담')
    .addItem('상담카드 열기(미리보기·인쇄·PDF)', 'openCards')
    .addSeparator()
    .addItem('자동 배정 만들기([배정]·[배정표] 탭)', 'makeAssign')
    .addItem('배정 결과를 신청 탭에 반영', 'applyAssign')
    .addSeparator()
    .addItem('상담카드 열쇠 새로 만들기', 'resetCardKey')
    .addToUi();
}

function openCards() {
  const url = CARDS_URL + '#k=' + cardKey_();
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:sans-serif;font-size:14px;line-height:1.6">' +
    '<p>아래 단추를 누르면 새 탭에서 상담카드가 열립니다. [신청] 탭의 <b>선발</b>에 체크한 학생과 상담 시각·장소·교사가 카드에 들어갑니다.</p>' +
    '<p><a href="' + url + '" target="_blank" rel="noopener" style="display:inline-block;padding:10px 16px;background:#4338ca;color:#fff;border-radius:8px;text-decoration:none;font-weight:700">상담카드 열기</a></p>' +
    '<p style="color:#6b7280;font-size:12px">이 주소에는 열쇠가 들어 있습니다. 다른 사람에게 보내지 마세요. 새어 나갔다면 메뉴의 "열쇠 새로 만들기"를 누르세요.</p></div>'
  ).setWidth(420).setHeight(230);
  SpreadsheetApp.getUi().showModalDialog(html, '상담카드');
}

function resetCardKey() {
  PropertiesService.getScriptProperties().deleteProperty('CARD_KEY');
  cardKey_();
  SpreadsheetApp.getUi().alert('새 열쇠를 만들었습니다. 이전 주소로는 더 이상 카드를 볼 수 없습니다.');
}

function cardKey_() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('CARD_KEY');
  if (!k) {
    k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    p.setProperty('CARD_KEY', k);
  }
  return k;
}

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
  if (!cfg.getRange('A9').getValue()) {
    cfg.getRange('A9:B11').setValues([
      ['성실 "상" 기준 점수', 18], ['성실 "중" 기준 점수', 10],
      ['· 성실 점수 = 작성 칸 수(0~21) + 질문 글자 수 50자마다 1점(최대 6). [신청] 탭 "성실(직접)"에 상/중/하를 적으면 그 값을 씁니다.', ''],
    ]);
  }

  const bl = sheet_(SHEET.BLOCK);
  if (bl.getLastRow() === 0) {
    bl.getRange('A1:C1').setValues([['학번', '이름', '사유(학생에게는 보이지 않음)']]).setFontWeight('bold');
    bl.getRange('A:A').setNumberFormat('@');
    bl.setFrozenRows(1);
  }
  const pv = sheet_(SHEET.PREV);
  if (pv.getLastRow() === 0) {
    pv.getRange('A1:D1').setValues([['학번', '이름', '1학기 결과(선발/미선발)', '1학기 상담 교사']]).setFontWeight('bold');
    pv.getRange('A:A').setNumberFormat('@');
    pv.setFrozenRows(1);
  }
  const te = sheet_(SHEET.TEACHER);
  if (te.getLastRow() === 0) {
    te.getRange('A1:F1').setValues([['강사명', '학교명', '시작시간', '상담 장소', '전문 계열(선택, 쉼표로)', '참여(N이면 빼기)']]).setFontWeight('bold');
    te.getRange('C:C').setNumberFormat('@');
    te.setFrozenRows(1);
  } else {
    // 이미 있는 교사명단에 "상담 장소" 칸이 없으면 첫 줄의 빈 칸에 이름만 붙여 준다(있는 자료는 그대로)
    const head = te.getRange(1, 1, 1, Math.max(te.getLastColumn(), 1)).getValues()[0].map(String);
    if (!head.some(h => /장소|교실/.test(h))) {
      const empty = head.findIndex((h, i) => i > 0 && !h.trim());
      te.getRange(1, (empty >= 0 ? empty : head.length) + 1).setValue('상담 장소').setFontWeight('bold');
    }
  }

  const roster = sheet_(SHEET.ROSTER);
  if (roster.getLastRow() === 0) {
    roster.getRange('A1:B1').setValues([['학번', '이름']]).setFontWeight('bold');
    roster.getRange('A:A').setNumberFormat('@');
    roster.setFrozenRows(1);
  }

  const ap = sheet_(SHEET.APPLY);
  if (ap.getLastRow() > 0) ensureHeader_(ap);
  if (ap.getLastRow() === 0) {
    ap.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold').setWrap(true);
    ap.getRange('A:B').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    ap.getRange(1, COL['학번'], ap.getMaxRows(), 1).setNumberFormat('@');
    ap.getRange(1, COL['학생 연락처'], ap.getMaxRows(), 2).setNumberFormat('@');
    ap.getRange(2, COL['선발'], ap.getMaxRows() - 1, 1).insertCheckboxes();
    ap.setFrozenRows(1);
    ap.setFrozenColumns(COL['이름']);
  }
  cardKey_();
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
  if (d.action === 'cards') return json_(cards_(String(d.k || '')));

  const sid = String(d.sid || '').trim();
  const name = String(d.name || '').replace(/\s+/g, '');
  if (!/^[12]\d{4}$/.test(sid) || Number(sid.slice(1, 3)) < 1 || Number(sid.slice(3)) < 1) return json_({ ok: false, code: 'sid' });
  if (!/^[가-힣A-Za-z]{2,20}$/.test(name)) return json_({ ok: false, code: 'name' });
  const sphone = phone_(d.sphone);
  if (!sphone) return json_({ ok: false, code: 'sphone' });

  // 같은 학번으로 연락처를 마구 넣어 보는 것을 막는다(10분에 10번 틀리면 잠시 멈춤)
  if (tooMany_(sid)) return json_({ ok: false, code: 'busy' });
  if (d.action === 'check') {
    const res = check_(sid, name, sphone);
    if (!res.found) miss_(sid);
    return json_(res);
  }
  if (d.action !== 'apply') return json_({ ok: false, code: 'bad' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, code: 'busy' });
  try {
    const cfg = config_();
    const now = new Date();
    if (cfg.start && now < cfg.start) return json_({ ok: false, code: 'notyet' });
    if (cfg.end && now > cfg.end) return json_({ ok: false, code: 'closed' });
    if (cfg.roster.size > 0 && cfg.roster.get(sid) !== name) return json_({ ok: false, code: 'roster' });
    if (cfg.blocked.has(sid)) return json_({ ok: false, code: 'blocked' });

    const v = validate_(d);
    if (v.code) return json_({ ok: false, code: v.code, field: v.field });

    const ap = sheet_(SHEET.APPLY);
    ensureHeader_(ap);
    const n = ap.getLastRow() - 1;
    const ids = n > 0 ? ap.getRange(2, COL['학번'], n, 1).getValues().map(r => String(r[0])) : [];
    const idx = ids.indexOf(sid);

    const pphone = phone_(d.pphone) || '';
    const row = [
      now, '', sid, Number(sid[0]), clean_(name, 20), sphone, pphone, v.attend,
      v.slots.join(', '), v.first,
      clean_(d.job, 100), clean_(d.special, 60),
      ...[0, 1, 2].map(i => univ_(d.univ && d.univ[i])),
      v.gpaMain, v.gpaAll,
      ...SUBJECT_GROUPS.map(g => (v.subjects[g] || []).join(', ')),
      ...MONTHS.map(m => mock_(d.mock && d.mock[m])),
      clean_(d.strong, 1000), clean_(d.weak, 1000), clean_(d.question, 2000), '동의함',
    ];
    const filled = row.slice(COL['희망 직업·계열'] - 1, row.length - 1).filter(x => x !== '' && x !== null).length;
    row.push(filled, String(d.question || '').trim().length);

    if (idx >= 0) {
      const r = idx + 2;
      const old = ap.getRange(r, 1, 1, COL['학생 연락처']).getValues()[0];
      if (String(old[COL['학생 연락처'] - 1]) !== sphone) { miss_(sid); return json_({ ok: false, code: 'dup' }); }
      row[0] = old[0];        // 처음 제출 시각은 그대로(선착 순서 보존)
      row[1] = now;           // 수정 시각
      ap.getRange(r, 1, 1, row.length).setValues([row]); // 선생님 칸(성실(직접)~비고)은 건드리지 않는다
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
  const slots = Array.isArray(d.slots) ? [...new Set(d.slots.map(Number))].filter(n => Number.isInteger(n) && n >= 1 && n <= SLOTS.length).sort((a, b) => a - b) : [];
  if (!slots.length) return { code: 'slots' };
  const first = Number(d.first);
  if (!slots.includes(first)) return { code: 'first' };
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
      if (!MOCK_KEYS.some(([, p, g]) => k === p || k === g)) continue; // 영어 원점수 등 받지 않는 칸은 버린다
      const val = o[k];
      if (val === '' || val === null || val === undefined) continue;
      const n = Number(val);
      const isGrade = /_g$/.test(k);
      if (!Number.isInteger(n) || n < (isGrade ? 1 : 0) || n > (isGrade ? 9 : 100)) return { code: 'mock', field: m };
    }
  }
  return { attend, slots, first, gpaMain: g1.v, gpaAll: g2.v, subjects };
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

/* ───────── 자동 배정 ───────── */
// 우선순위와 배정 규칙은 맨 위 설명 참고. 시트를 읽고 → plan_ 으로 배정 → [배정]·[배정표] 탭에 쓴다(신청 탭은 건드리지 않음)
function makeAssign() {
  const ui = SpreadsheetApp.getUi();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return ui.alert('다른 작업이 진행 중입니다. 잠시 뒤 다시 해 주세요.');
  try {
    const cfg = config_();
    const tr = readTeachers_();
    const teachers = tr.list;
    if (!teachers.length) return ui.alert('[교사명단] 탭에 시작시간이 적힌 강사가 없습니다. 강사명·시작시간(17:00/18:00)을 먼저 적어 주세요.');
    const res = plan_(readApps_(), teachers, readPrev_(), cfg);
    writeAssign_(res);
    const noRoom = teachers.filter(t => !t.room).length;
    ui.alert(`신청 ${res.list.length}명 중 배정 ${res.placed}명, 대기 ${res.waiting}명, 제외 ${res.excluded}명입니다.\n` +
      `자리 ${res.capacity}개(배정한 강사 ${teachers.length}명: 17시 시작 ${teachers.filter(t => t.slots.includes(1)).length}명).\n` +
      (tr.skipped.length ? `배정에서 뺀 강사 ${tr.skipped.length}명: ${tr.skipped.map(x => x[0] + '(' + x[1] + ')').join(', ')}\n` : '') +
      (noRoom ? `상담 장소가 빈 강사 ${noRoom}명: [교사명단] "상담 장소" 칸을 채우면 다음 배정부터 들어갑니다.\n` : '') + `\n[배정]·[배정표] 탭을 확인하고, 필요하면 [배정] 탭의 타임·상담 교사를 고친 뒤\n` +
      `메뉴의 "배정 결과를 신청 탭에 반영"을 누르세요.`);
  } finally { lock.releaseLock(); }
}

// 순수 계산(시트를 모름). apps: readApps_(), teachers: readTeachers_(), prev: Map(학번 → {selected, teacher})
function plan_(apps, teachers, prev, cfg) {
  const norm = s => String(s || '').replace(/\s+/g, '');
  const TIER = { 상: 2, 중: 1, 하: 0 };
  const list = apps.map(a => {
    const p = prev.get(a.sid);
    const score = a.filled + Math.min(Math.floor(a.qlen / 50), 6);
    const tier = a.override in TIER ? TIER[a.override] : score >= cfg.hi ? 2 : score >= cfg.mid ? 1 : 0;
    const slots = a.slots.length ? a.slots : SLOTS.map(x => x[0]);
    return Object.assign({}, a, {
      score, tier, slots, first: slots.includes(a.first) ? a.first : slots[0],
      prevUnsel: !!(p && !p.selected), prevMet: !!(p && p.selected), prevTeacher: p ? norm(p.teacher) : '',
      excluded: cfg.blocked.has(a.sid) ? '신청불가 명단' : '',
    });
  });
  const key = a => [a.tier, a.both ? 1 : 0, a.prevUnsel ? 1 : 0, a.grade === 2 ? 1 : 0, a.prevMet ? 0 : 1, a.score, -a.at];
  list.sort((x, y) => { const a = key(x), b = key(y); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i]; return 0; });
  list.forEach((a, i) => { a.rank = i + 1; });

  const owner = new Map(); // "교사번호:타임" → list 번호
  const load = teachers.map(() => 0);
  const fieldHit = (t, a) => t.fields.some(f => f && a.text.includes(f));
  // 학생 a가 앉을 수 있는 자리를 좋은 순서로: 1순위 타임 → 나머지 희망 타임, 같은 타임 안에서는 계열 맞는 교사 → 덜 바쁜 교사
  const options = a => {
    const out = [];
    [a.first, ...a.slots.filter(s => s !== a.first)].forEach(s => {
      teachers.map((t, ti) => ({ t, ti }))
        .filter(({ t }) => t.slots.includes(s) && norm(t.name) !== a.prevTeacher)
        .sort((p, q) => (fieldHit(q.t, a) - fieldHit(p.t, a)) || (load[p.ti] - load[q.ti]))
        .forEach(({ ti }) => out.push(ti + ':' + s));
    });
    return out;
  };
  const place = (i, seen) => {
    const opts = options(list[i]);
    for (const o of opts) if (!owner.has(o)) return take(i, o); // 빈 자리가 있으면 바로
    for (const o of opts) {                                      // 없으면 앞 학생을 다른 희망 자리로 옮겨 본다(앞 학생은 계속 배정됨)
      if (seen.has(o)) continue;
      seen.add(o);
      if (place(owner.get(o), seen)) return take(i, o);
    }
    return false;
  };
  const take = (i, o) => {
    const a = list[i];
    if (a.seat) load[+a.seat.split(':')[0]]--;
    owner.set(o, i); a.seat = o; load[+o.split(':')[0]]++;
    return true;
  };
  list.forEach((a, i) => {
    if (a.excluded) return;
    if (a.seat) return;
    place(i, new Set());
  });
  // place() 안에서 옮겨진 학생은 owner 가 이미 새 자리로 바뀌어 있다. 옛 자리를 정리한다
  const seatOf = new Map();
  owner.forEach((i, o) => seatOf.set(i, o));
  list.forEach((a, i) => {
    const o = seatOf.get(i);
    if (a.excluded) { a.result = '제외'; a.memo = a.excluded; return; }
    if (!o) { a.result = '대기'; a.memo = '희망 타임에 빈 자리 없음'; return; }
    const [ti, s] = o.split(':').map(Number);
    const t = teachers[ti];
    a.result = '배정'; a.slot = s; a.teacher = t.name; a.room = t.room;
    a.memo = [s === a.first ? '1순위 타임' : '희망 타임', a.prevTeacher ? '1학기 교사 피함' : '', fieldHit(t, a) ? '계열 맞음' : ''].filter(Boolean).join(', ');
  });
  const capacity = teachers.reduce((n, t) => n + t.slots.length, 0);
  return {
    list, teachers, capacity,
    placed: list.filter(a => a.result === '배정').length,
    waiting: list.filter(a => a.result === '대기').length,
    excluded: list.filter(a => a.result === '제외').length,
  };
}

function readApps_() {
  const ap = sheet_(SHEET.APPLY);
  ensureHeader_(ap);
  const n = ap.getLastRow() - 1;
  if (n < 1) return [];
  const C = h => COL[h] - 1;
  return ap.getRange(2, 1, n, HEADER.length).getValues().filter(r => String(r[C('학번')]).trim()).map(r => ({
    sid: String(r[C('학번')]).trim(), name: String(r[C('이름')]), grade: Number(r[C('학년')]) || Number(String(r[C('학번')])[0]),
    both: String(r[C('상담 참여')]) === '학생+학부모',
    slots: String(r[C('희망 타임')] || '').split(/[,\s]+/).map(Number).filter(x => x >= 1 && x <= SLOTS.length),
    first: Number(r[C('1순위 타임')]) || 0,
    filled: Number(r[C('작성 칸 수')]) || 0, qlen: Number(r[C('질문 글자 수')]) || 0,
    override: String(r[C('성실(직접)')] || '').trim(),
    at: r[0] instanceof Date ? r[0].getTime() : 0,
    text: [r[C('희망 직업·계열')], r[C('희망1 (대학/학과/전형)')], r[C('희망2 (대학/학과/전형)')], r[C('희망3 (대학/학과/전형)')]].join(' ').replace(/\s+/g, ''),
  }));
}

// [교사명단] 탭을 첫 줄 칸 이름으로 읽는다. { list: 배정할 교사, skipped: [이름, 까닭] }
function readTeachers_() {
  const te = sheet_(SHEET.TEACHER);
  const out = { list: [], skipped: [] };
  if (te.getLastRow() < 2) return out;
  const w = Math.max(te.getLastColumn(), 1);
  const all = te.getRange(1, 1, te.getLastRow(), w).getValues();
  const head = all[0].map(h => String(h).replace(/\s+/g, ''));
  const col = re => head.findIndex(h => re.test(h));
  const c = {
    name: col(/^(강사명|상담교사|교사명|교사|이름|성명)$/), school: col(/학교/), start: col(/시작/),
    room: col(/장소|교실/), fields: col(/계열/), join: col(/참여/),
  };
  if (c.name < 0) throw new Error('[교사명단] 첫 줄에 "강사명" 칸이 없습니다.');
  const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  const toMin = hm => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
  const get = (r, i) => (i < 0 ? '' : r[i]);
  all.slice(1).forEach(r => {
    const name = String(get(r, c.name) || '').trim();
    if (!name) return;
    if (String(get(r, c.join)).trim().toUpperCase() === 'N') { out.skipped.push([name, '참여 N']); return; }
    const sv = get(r, c.start);
    const startAt = sv instanceof Date ? Utilities.formatDate(sv, tz, 'HH:mm') : String(sv || '').trim();
    const m = startAt.match(/(\d{1,2})\s*[:시]\s*(\d{0,2})/);
    if (!m) { out.skipped.push([name, '시작시간 없음(미확정)']); return; }
    const from = Number(m[1]) * 60 + Number(m[2] || 0);
    const slots = SLOTS.filter(([, a]) => toMin(a) >= from).map(x => x[0]);
    if (!slots.length) { out.skipped.push([name, `시작시간 ${startAt}에 맞는 타임 없음`]); return; }
    out.list.push({
      name, school: String(get(r, c.school) || '').trim(), start: startAt, room: String(get(r, c.room) || '').trim(),
      fields: String(get(r, c.fields) || '').split(/[,·/]/).map(x => x.replace(/\s+/g, '')).filter(Boolean), slots,
    });
  });
  return out;
}

function readPrev_() {
  const pv = sheet_(SHEET.PREV);
  const out = new Map();
  if (pv.getLastRow() < 2) return out;
  pv.getRange(2, 1, pv.getLastRow() - 1, 4).getValues().forEach(r => {
    const sid = String(r[0]).trim();
    if (!sid) return;
    const res = String(r[2] || '').replace(/\s+/g, '');
    const teacher = String(r[3] || '').trim();
    out.set(sid, { selected: res ? !res.includes('미선발') && !res.includes('미배정') : !!teacher, teacher });
  });
  return out;
}

const ASSIGN_HEAD = ['순위', '학번', '이름', '학년', '성실 점수', '성실', '학부모 동행', '1학기', '희망 타임', '1순위', '결과', '타임', '상담 교사', '상담 장소', '메모'];
function writeAssign_(res) {
  const as = sheet_(SHEET.ASSIGN);
  as.clear();
  const T = ['하', '중', '상'];
  const rows = res.list.map(a => [
    a.rank, a.sid, a.name, a.grade, a.score, T[a.tier] + (a.override in { 상: 1, 중: 1, 하: 1 } ? '(직접)' : ''), a.both ? 'O' : '',
    a.prevUnsel ? '미선발' : a.prevMet ? '상담함' : '', a.slots.join(', '), a.first,
    a.result, a.slot || '', a.teacher || '', a.room || '', a.memo || '',
  ]);
  as.getRange(1, 1, 1, ASSIGN_HEAD.length).setValues([ASSIGN_HEAD]).setFontWeight('bold').setBackground('#e0e7ff');
  if (rows.length) {
    as.getRange(2, 2, rows.length, 1).setNumberFormat('@');
    as.getRange(2, 1, rows.length, ASSIGN_HEAD.length).setValues(rows);
    rows.forEach((r, i) => { if (r[10] !== '배정') as.getRange(i + 2, 1, 1, ASSIGN_HEAD.length).setBackground(r[10] === '제외' ? '#f3f4f6' : '#fef3c7'); });
  }
  as.setFrozenRows(1);
  as.getRange(rows.length + 3, 1).setValue('· 타임(1~6)·상담 교사·상담 장소를 고쳐도 됩니다. 결과를 "배정"이 아닌 값으로 바꾸면 선발에서 빠집니다. 고친 뒤 메뉴의 "배정 결과를 신청 탭에 반영"을 누르세요.');

  const gr = sheet_(SHEET.GRID);
  gr.clear();
  const head = ['상담 교사', '학교', '장소', ...SLOTS.map(([n, a, b]) => `${n}타임\n${a}~${b}`)];
  const cell = new Map();
  res.list.filter(a => a.result === '배정').forEach(a => cell.set(a.teacher + ':' + a.slot, `${a.sid} ${a.name}${a.both ? ' (+학부모)' : ''}`));
  const body = res.teachers.map(t => [t.name, t.school, t.room, ...SLOTS.map(([n]) => t.slots.includes(n) ? (cell.get(t.name + ':' + n) || '') : '✕')]);
  const used = SLOTS.map(([n]) => res.list.filter(a => a.result === '배정' && a.slot === n).length);
  const cap = SLOTS.map(([n]) => res.teachers.filter(t => t.slots.includes(n)).length);
  const want = SLOTS.map(([n]) => res.list.filter(a => !a.excluded && a.slots.includes(n)).length);
  const first = SLOTS.map(([n]) => res.list.filter(a => !a.excluded && a.first === n).length);
  gr.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#e0e7ff').setWrap(true);
  if (body.length) gr.getRange(2, 1, body.length, head.length).setValues(body);
  const foot = [['배정 / 자리', '', '', ...used.map((u, i) => `${u} / ${cap[i]}`)], ['가능하다고 한 학생', '', '', ...want], ['1순위로 고른 학생', '', '', ...first]];
  gr.getRange(body.length + 3, 1, foot.length, head.length).setValues(foot).setFontWeight('bold');
  gr.setFrozenRows(1);
  gr.setFrozenColumns(1);
}

// [배정] 탭(고친 내용 포함)을 [신청] 탭의 선발·상담 시각·장소·교사로 옮긴다
function applyAssign() {
  const ui = SpreadsheetApp.getUi();
  const as = sheet_(SHEET.ASSIGN);
  if (as.getLastRow() < 2 || String(as.getRange(1, 2).getValue()) !== '학번') return ui.alert('먼저 "자동 배정 만들기"를 실행하세요.');
  const H = h => ASSIGN_HEAD.indexOf(h);
  const rows = as.getRange(2, 1, as.getLastRow() - 1, ASSIGN_HEAD.length).getValues().filter(r => /^[12]\d{4}$/.test(String(r[H('학번')]).trim()));
  const teachers = readTeachers_().list;
  const tmap = new Map(teachers.map(t => [t.name.replace(/\s+/g, ''), t]));
  const prev = readPrev_();
  const plan = new Map();
  const seen = new Map();
  const warn = [];
  rows.forEach(r => {
    const sid = String(r[H('학번')]).trim();
    if (String(r[H('결과')]).trim() !== '배정') { plan.set(sid, null); return; }
    const slot = Number(r[H('타임')]);
    const tname = String(r[H('상담 교사')]).trim();
    const t = tmap.get(tname.replace(/\s+/g, ''));
    if (!(slot >= 1 && slot <= SLOTS.length)) warn.push(`${sid}: 타임이 1~6이 아님`);
    if (!t) warn.push(`${sid}: [교사명단]에 없거나 시작시간이 빈 교사 "${tname}"`);
    else if (!t.slots.includes(slot)) warn.push(`${sid}: ${tname} 선생님은 ${slot}타임에 상담하지 않음(시작 ${t.start})`);
    const k = tname.replace(/\s+/g, '') + ':' + slot;
    if (seen.has(k)) warn.push(`${sid}: ${tname} ${slot}타임이 ${seen.get(k)} 학생과 겹침`); else seen.set(k, sid);
    const p = prev.get(sid);
    if (p && p.teacher && p.teacher.replace(/\s+/g, '') === tname.replace(/\s+/g, '')) warn.push(`${sid}: 1학기에 만난 ${tname} 선생님과 다시 짝지어짐`);
    plan.set(sid, { time: slot >= 1 && slot <= SLOTS.length ? slotLabel_(slot) : '', teacher: tname, room: String(r[H('상담 장소')]).trim() || (t ? t.room : '') });
  });
  if (warn.length) {
    const go = ui.alert('확인할 곳이 있습니다', warn.slice(0, 15).join('\n') + (warn.length > 15 ? `\n…외 ${warn.length - 15}건` : '') + '\n\n그래도 반영할까요?', ui.ButtonSet.YES_NO);
    if (go !== ui.Button.YES) return;
  }
  const ap = sheet_(SHEET.APPLY);
  ensureHeader_(ap);
  const n = ap.getLastRow() - 1;
  if (n < 1) return;
  const c0 = COL['선발'];
  const ids = ap.getRange(2, COL['학번'], n, 1).getValues().map(r => String(r[0]).trim());
  const cur = ap.getRange(2, c0, n, 4).getValues(); // 선발, 상담 시각, 상담 장소, 상담 교사
  let on = 0;
  const out = cur.map((r, i) => {
    if (!plan.has(ids[i])) return r;
    const p = plan.get(ids[i]);
    if (!p) return [false, '', '', ''];
    on++;
    return [true, p.time, p.room, p.teacher];
  });
  ap.getRange(2, c0, n, 1).insertCheckboxes();
  ap.getRange(2, c0, n, 4).setValues(out);
  ui.alert(`[신청] 탭에 반영했습니다. 선발 ${on}명.\n결과를 학생에게 보이려면 [설정] B4 "결과 공개"를 Y로 바꾸세요(문자 발송 뒤 권장).`);
}

// 예전 차림의 [신청] 탭에 새 칸(희망 타임 등)을 제자리에 끼워 넣는다. 이미 있는 자료는 그대로 옮겨진다
function ensureHeader_(ap) {
  const w = Math.max(ap.getLastColumn(), 1);
  let cur = ap.getRange(1, 1, 1, w).getValues()[0].map(String);
  if (cur.length >= HEADER.length && HEADER.every((h, i) => cur[i] === h)) return;
  if (!cur[0]) return; // 빈 시트는 setup 이 만든다
  HEADER.forEach((h, i) => {
    if (cur[i] === h) return;
    if (cur.includes(h)) return; // 자리가 다르면 손대지 않는다(아래에서 알림)
    if (i < cur.length) ap.insertColumnBefore(i + 1); else if (ap.getMaxColumns() < i + 1) ap.insertColumnAfter(ap.getMaxColumns());
    ap.getRange(1, i + 1).setValue(h).setFontWeight('bold');
    cur.splice(i, 0, h);
  });
  if (!HEADER.every((h, i) => cur[i] === h)) throw new Error('[신청] 탭 첫 줄(칸 이름)이 예상과 다릅니다. 칸 순서를 바꾸지 마세요.');
}

/* ───────── 안쪽 함수 ───────── */
function config_() {
  const cfg = sheet_(SHEET.CONFIG);
  const kv = cfg.getRange('B2:B10').getValues().map(r => r[0]);
  const toDate = v => (v instanceof Date && !isNaN(v)) ? v : null;
  const roster = new Map();
  const rs = sheet_(SHEET.ROSTER);
  if (rs.getLastRow() > 1) {
    rs.getRange(2, 1, rs.getLastRow() - 1, 2).getValues().forEach(r => {
      const s = String(r[0]).trim();
      if (s) roster.set(s, String(r[1]).replace(/\s+/g, ''));
    });
  }
  const blocked = new Set();
  const bs = sheet_(SHEET.BLOCK);
  if (bs.getLastRow() > 1) bs.getRange(2, 1, bs.getLastRow() - 1, 1).getValues().forEach(r => { const s = String(r[0]).trim(); if (s) blocked.add(s); });
  const num = (v, dflt) => (v === '' || v === null || isNaN(Number(v))) ? dflt : Number(v);
  return {
    start: toDate(kv[0]), end: toDate(kv[1]), publish: String(kv[2]).trim().toUpperCase() === 'Y', note: String(kv[3] || ''), roster, blocked,
    hi: num(kv[7], 18), mid: num(kv[8], 10),
  };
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

// "국 85/2 · 수 70/4 · 영 2 · 통사 90/1 · 통과 -/3" 꼴(백분위/등급, 영어는 등급만). 모두 비었으면 ''
function mock_(o) {
  if (!o) return '';
  const v = k => (!k || o[k] === '' || o[k] === null || o[k] === undefined) ? '' : String(Number(o[k]));
  return MOCK_KEYS.map(([label, p, g]) => {
    const x = v(p), y = v(g);
    if (!x && !y) return '';
    return p ? `${label} ${x || '-'}/${y || '-'}` : `${label} ${y}`;
  }).filter(Boolean).join(' · ');
}

// 위 꼴을 다시 { kor_p, kor_g, ... } 로(상담카드용)
function unmock_(s) {
  const o = {};
  String(s || '').split(' · ').forEach(part => {
    const m = part.match(/^(\S+) (.+)$/);
    if (!m) return;
    const key = MOCK_KEYS.find(([label]) => label === m[1]);
    if (!key) return;
    const [, p, g] = key;
    if (p) {
      const [x, y] = m[2].split('/');
      if (x && x !== '-') o[p] = x;
      if (y && y !== '-') o[g] = y;
    } else {
      const y = m[2].split('/').pop();
      if (y && y !== '-') o[g] = y;
    }
  });
  return o;
}

/* ───────── 상담카드 자료(열쇠가 맞을 때만, 연락처 빼고) ───────── */
function cards_(k) {
  const cache = CacheService.getScriptCache();
  const bad = Number(cache.get('cardbad') || 0);
  if (bad >= 20) return { ok: false, code: 'busy' }; // 열쇠를 마구 넣어 보는 것을 10분 동안 막는다
  if (!k || k !== PropertiesService.getScriptProperties().getProperty('CARD_KEY')) {
    cache.put('cardbad', String(bad + 1), 600);
    return { ok: false, code: 'key' };
  }
  const ap = sheet_(SHEET.APPLY);
  const n = ap.getLastRow() - 1;
  if (n < 1) return { ok: true, rows: [] };
  const C = h => COL[h] - 1;
  const rows = ap.getRange(2, 1, n, HEADER.length).getValues().filter(r => String(r[C('학번')])).map(r => {
    const t = r[C('상담 시각')];
    const time = t instanceof Date ? Utilities.formatDate(t, 'Asia/Seoul', 'HH:mm') : String(t || '');
    return {
      sid: String(r[C('학번')]), name: String(r[C('이름')]), attend: String(r[C('상담 참여')]),
      job: String(r[C('희망 직업·계열')]), special: String(r[C('특별전형(농어촌 등)')]),
      univ: [1, 2, 3].map(i => {
        const a = String(r[C(`희망${i} (대학/학과/전형)`)] || '').split(' / ').map(x => (x === '-' ? '' : x));
        return { u: a[0] || '', m: a[1] || '', t: a[2] || '' };
      }),
      gpaMain: r[C('내신 주요교과(5등급제)')] === '' ? '' : String(r[C('내신 주요교과(5등급제)')]),
      gpaAll: r[C('내신 전교과(5등급제)')] === '' ? '' : String(r[C('내신 전교과(5등급제)')]),
      subjects: Object.fromEntries(SUBJECT_GROUPS.map(g => [g, String(r[C('선택과목 ' + g)] || '').split(', ').filter(Boolean)])),
      mock: Object.fromEntries(MONTHS.map(m => [m, unmock_(r[C('모의고사 ' + m)])])),
      strong: String(r[C('강점')] || ''), weak: String(r[C('보완')] || ''), question: String(r[C('질문')] || ''),
      at: fmt_(r[0]), atRaw: r[0] instanceof Date ? r[0].getTime() : 0,
      selected: r[C('선발')] === true, time, timeSort: time, room: String(r[C('상담 장소')] || ''), teacher: String(r[C('상담 교사')] || ''),
    };
  });
  return { ok: true, rows };
}

function tooMany_(sid) {
  return Number(CacheService.getScriptCache().get('miss_' + sid) || 0) >= 10;
}
function miss_(sid) {
  const c = CacheService.getScriptCache();
  c.put('miss_' + sid, String(Number(c.get('miss_' + sid) || 0) + 1), 600);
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
