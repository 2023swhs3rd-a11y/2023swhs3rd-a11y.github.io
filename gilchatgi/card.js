/*
  길찾기 상담카드 그리기 (신청서의 "제출 전 미리보기"와 선생님용 cards.html 이 함께 쓴다)

  window.GilCard.render(d, opt) → 카드 한 장의 HTML 문자열
    d: { sid, name, attend('student'|'both'|'학생만'|'학생+학부모'), job, special,
         univ: [{u, m, t}] ×3, gpaMain, gpaAll, subjects: { '2-1 사회': [...] , ... },
         mock: { '3월': { kor_p, kor_g, math_p, math_g, eng_g, t1_p, t1_g, t2_p, t2_g }, ... },
         strong, weak, question,
         at, time, room, teacher }          ← 아래 넷은 선생님용 카드에만 있다
    opt: { memo: true }  상담 메모 칸을 붙인다(선생님용)
  window.GilCard.wrap(html) / fit(box) → 좁은 화면에서 카드를 종이 모양 그대로 줄여 보여 준다
  window.GilCard.fitPage(box) → 인쇄 직전에 불러, 카드마다 A4 한 쪽에 들어가게 맞춘다
  window.GilCard.gradeOf(백분위) → 9등급제 기준 대략의 등급(1~9)
  window.GilCard.gradeFits(백분위, 등급) → 성적표에서 나올 수 있는 조합이면 true
*/
(() => {
  const SUBJECT_GROUPS = ['2-1 사회', '2-1 과학', '2-2 사회', '2-2 과학', '3-1 사회', '3-1 과학', '기타'];
  const MONTHS = ['3월', '6월', '9월', '10월'];
  const MOCK_COLS = [['국어', 'kor_p', 'kor_g'], ['수학', 'math_p', 'math_g'], ['영어', null, 'eng_g'], ['통합사회', 't1_p', 't1_g'], ['통합과학', 't2_p', 't2_g']];

  // 9등급제 등급 비율(누적 4·11·23·40·60·77·89·96%)을 백분위로 옮긴 경계.
  // 실제 등급은 표준점수로 끊고 동점자가 있어 경계 근처에서 1 차이가 날 수 있다.
  const CUTS = [96, 89, 77, 60, 40, 23, 11, 4];
  const gradeOf = p => { p = Number(p); for (let i = 0; i < CUTS.length; i++) if (p >= CUTS[i]) return i + 1; return 9; };
  const gradeFits = (p, g) => {
    p = Number(p); g = Number(g);
    if (gradeOf(p) === g) return true;
    // 경계에서 2 이내면 옆 등급도 인정
    return CUTS.some((c, i) => Math.abs(p - c) <= 2 && (g === i + 1 || g === i + 2));
  };

  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const val = s => (s === undefined || s === null || String(s).trim() === '') ? '<span class="gc-empty">-</span>' : esc(s);
  const para = s => (s && String(s).trim()) ? esc(s).replace(/\n/g, '<br>') : '<span class="gc-empty">(작성하지 않음)</span>';
  const attendText = a => (a === 'both' || a === '학생+학부모') ? '학생 + 학부모' : (a === 'student' || a === '학생만') ? '학생만' : '';

  function render(d, opt = {}) {
    const grade = d.sid ? String(d.sid)[0] + '학년' : '';
    const univ = (d.univ || []).slice(0, 3);
    while (univ.length < 3) univ.push({});
    const subj = SUBJECT_GROUPS.map(g => [g, ((d.subjects || {})[g] || [])]).filter(([, l]) => l.length);
    const mock = d.mock || {};
    const cell = (o, p, g) => {
      const pv = p ? o[p] : '', gv = o[g];
      if ((pv === '' || pv === undefined) && (gv === '' || gv === undefined)) return '<td></td>';
      const warn = p && pv !== '' && pv !== undefined && gv !== '' && gv !== undefined && !gradeFits(pv, gv);
      return `<td${warn ? ' class="gc-warn" title="백분위와 등급이 맞지 않을 수 있음"' : ''}>${p ? `${val(pv)} / ` : ''}${val(gv)}${warn ? ' ⚠' : ''}</td>`;
    };
    const mockRows = MONTHS.map(m => {
      const o = mock[m] || {};
      return `<tr><th scope="row">${m}</th>${MOCK_COLS.map(([, p, g]) => cell(o, p, g)).join('')}</tr>`;
    }).join('');

    return `<article class="gc-card">
  <header class="gc-head">
    <div><p class="gc-kicker">봉일천고등학교 진로진학부 · 상담일 2027.01.06.(수)</p><h2>2027 진로진학 길찾기 상담카드</h2></div>
    <dl class="gc-slot">
      <div><dt>상담 시각</dt><dd>${val(d.time)}</dd></div>
      <div><dt>장소</dt><dd>${val(d.room)}</dd></div>
      <div><dt>상담 교사</dt><dd>${val(d.teacher)}</dd></div>
    </dl>
  </header>
  <table class="gc-t">
    <tr><th>학번</th><td>${val(d.sid)}</td><th>이름</th><td class="gc-strong">${val(d.name)}</td><th>학년</th><td>${val(grade)}</td><th>상담 참여</th><td>${val(attendText(d.attend))}</td></tr>
    <tr><th>희망 직업·계열</th><td colspan="5">${val(d.job)}</td><th>특별전형</th><td>${val(d.special)}</td></tr>
  </table>
  <table class="gc-t">
    <thead><tr><th class="gc-n">희망</th><th>대학명</th><th>학과명</th><th>전형명</th></tr></thead>
    <tbody>${univ.map((u, i) => `<tr><th class="gc-n">${i + 1}</th><td>${val(u.u)}</td><td>${val(u.m)}</td><td>${val(u.t)}</td></tr>`).join('')}</tbody>
  </table>
  <table class="gc-t">
    <tr><th>내신 (5등급제)</th><td>주요교과 <b>${val(d.gpaMain)}</b></td><td>전교과 <b>${val(d.gpaAll)}</b></td></tr>
    <tr><th>선택(예정) 과목</th><td colspan="2">${subj.length ? subj.map(([g, l]) => `<span class="gc-sg"><b>${esc(g)}</b> ${l.map(esc).join(', ')}</span>`).join('') : '<span class="gc-empty">(고르지 않음)</span>'}</td></tr>
  </table>
  <table class="gc-t gc-mock">
    <thead><tr><th>모의고사</th>${MOCK_COLS.map(([n, p]) => `<th>${n}<small>${p ? '백분위 / 등급' : '등급'}</small></th>`).join('')}</tr></thead>
    <tbody>${mockRows}</tbody>
  </table>
  <table class="gc-t gc-text">
    <tr><th>강점</th><td>${para(d.strong)}</td></tr>
    <tr><th>보완하고 싶은 부분</th><td>${para(d.weak)}</td></tr>
    <tr><th>질문하고 싶은 내용</th><td class="gc-q">${para(d.question)}</td></tr>
    ${opt.memo ? '<tr class="gc-memo"><th>상담 메모</th><td></td></tr>' : ''}
  </table>
  <p class="gc-foot">이 카드는 길찾기 상담에만 쓰며 상담 후 파기합니다.${d.at ? ` · 신청 ${esc(d.at)}` : ''}</p>
</article>`;
  }

  // box 안의 카드들을 box 폭에 맞춰 줄인다(넓으면 그대로). 화면 크기가 바뀌면 다시 부른다
  function fit(box) {
    box.querySelectorAll('.gc-fit').forEach(w => {
      const c = w.firstElementChild;
      const k = Math.min(1, w.clientWidth / 760);
      c.style.transform = k < 1 ? `scale(${k})` : '';
      w.style.height = k < 1 ? `${c.offsetHeight * k}px` : '';
    });
  }
  // 인쇄용: 긴 글을 쓴 학생도 카드 한 장이 A4 한 쪽(여백 12mm)에 들어가게, 넘치는 카드만 조금 줄인다
  function fitPage(box) {
    const W = 186 / 25.4 * 96, H = 270 / 25.4 * 96;
    box.querySelectorAll('.gc-fit').forEach(w => {
      const c = w.firstElementChild;
      const t = document.createElement('div');
      t.className = 'gc-measure';
      const m = c.cloneNode(true);
      m.style.cssText = '';
      t.appendChild(m); document.body.appendChild(t);
      let k = 1;
      for (; k > 0.45; k -= 0.02) { t.style.width = `${W / k}px`; if (m.offsetHeight * k <= H) break; }
      t.remove();
      c.style.zoom = ''; c.style.setProperty('--gc-zoom', k.toFixed(2));
    });
  }
  const wrap = html => `<div class="gc-fit">${html}</div>`;

  window.GilCard = { render, fit, fitPage, wrap, gradeOf, gradeFits, MONTHS, SUBJECT_GROUPS };
})();
