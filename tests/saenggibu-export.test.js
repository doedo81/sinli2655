// 의존성 없는 테스트. 실행: node tests/saenggibu-export.test.js
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extractFn(name) {
  const start = SRC.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('함수를 찾을 수 없음: ' + name);
  let depth = 0, began = false;
  for (let j = SRC.indexOf('{', start); j < SRC.length; j++) {
    if (SRC[j] === '{') { depth++; began = true; }
    else if (SRC[j] === '}') { depth--; if (began && depth === 0) return SRC.slice(start, j + 1); }
  }
  throw new Error('닫는 중괄호를 못 찾음: ' + name);
}

eval([extractFn('sgbMaskNames'), extractFn('sgbBuildExport')].join('\n'));

let pass = 0, fail = 0;
function eq(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { pass++; console.log('  ok   ' + label); }
  else { fail++; console.log('  FAIL ' + label + '\n       기대: ' + e + '\n       실제: ' + a); }
}

console.log('sgbMaskNames — 학생 글 속 친구 이름 가리기');
eq('성 뺀 이름도 가림', sgbMaskNames('민수랑 서연이가 놀았다', ['김민수', '이서연']), '○○랑 ○○이가 놀았다');
eq('전체 이름 가림', sgbMaskNames('김민수가 도와줌', ['김민수']), '○○가 도와줌');
eq('뒤 1글자 이름은 안 가림', sgbMaskNames('수학', ['김수']), '수학');
eq('빈 값', sgbMaskNames('', ['김민수']), '');

console.log('sgbBuildExport — 번호 전용 자료 + 이름 대응표');
const at = new Date(2026, 9, 5, 10).getTime(); // 2026-10-05
const src = {
  exportedAt: at,
  roster: [{ id: 1, name: '김민수' }, { id: 2, name: '이서연' }],
  diary: {
    topics: { t1: { title: '내가 바꾸고 싶은 규칙', date: '2026-10-05' } },
    entries: { 1: { t1: { text: '서연이와 함께 규칙을 생각했다.', rev: 1, createdAt: at } } },
    feedback: { 1: { t1: { ai: { score: 88, good: ['까닭이 분명함'], tip: ['예시 추가'] }, comment: '김민수 잘 썼어요', best: true } } }
  },
  reading: { students: { 1: {
    books: { b1: { title: '어린 왕자', author: '생텍쥐페리', status: 'done' }, b2: { title: '홍길동전', status: 'reading' } },
    entries: { e1: { date: '2026-10-01', bookTitle: '어린 왕자', quote: '가장 중요한 건 눈에 보이지 않아', thought: '민수 생각', createdAt: at } }
  } } },
  rpgLog: {
    k1: { at: at, action: 'present', label: '발표', sign: 1, per: { 1: { x: 10, s: 1, w: 0 } } },
    k2: { at: at, action: 'present', label: '발표', sign: 1, per: { 1: { x: 10, s: 1, w: 0 }, 2: { x: 10, s: 1, w: 0 } } },
    k3: { at: at, action: 'group-bonus', label: '1모둠 보너스', sign: 1, per: { 1: { x: 5, s: 0, w: 0 } } },
    k4: { at: at, action: 'present', label: '빼기 · 발표', sign: -1, per: { 1: { x: -10, s: -1, w: 0 } } }
  }
};
const out = sgbBuildExport(src);
const json = JSON.stringify(out.data);
eq('이름(전체)이 자료에 없음', ['김민수', '이서연'].filter(function (n) { return json.indexOf(n) >= 0; }), []);
eq('이름(성 뺀)이 자료에 없음', ['민수', '서연'].filter(function (n) { return json.indexOf(n) >= 0; }), []);
eq('대응표', out.names, { '1': '김민수', '2': '이서연' });
eq('버전', out.data.version, 1);
eq('발표 2회(그룹보너스·빼기 제외)', out.data.students['1'].growth.counts, { '발표': 2 });
eq('2번 발표 1회', out.data.students['2'].growth.counts, { '발표': 1 });
eq('성장 이벤트 날짜', out.data.students['1'].growth.events[0], { date: '2026-10-05', label: '발표' });
const d = out.data.students['1'].diary[0];
eq('일기 항목', [d.title, d.date, d.score, d.best, d.rev], ['내가 바꾸고 싶은 규칙', '2026-10-05', 88, true, 1]);
eq('일기 본문 이름 가림', d.text, '○○이와 함께 규칙을 생각했다.');
eq('선생님 한마디 이름 가림', d.teacherComment, '○○ 잘 썼어요');
eq('잘한 점·발전할 점', [d.good, d.tip], [['까닭이 분명함'], ['예시 추가']]);
eq('완독 책', out.data.students['1'].reading.done, [{ title: '어린 왕자', author: '생텍쥐페리' }]);
eq('독서 기록', out.data.students['1'].reading.entries, [{ date: '2026-10-01', book: '어린 왕자', quote: '가장 중요한 건 눈에 보이지 않아', thought: '○○ 생각' }]);
eq('자료 없는 학생도 있음', [out.data.students['2'].diary, out.data.students['2'].reading.done], [[], []]);

console.log('내보내기 버튼 — 독서 탭과 주제일기 탭 둘 다');
const tabHtml = function (id) { const s = SRC.indexOf('id="' + id + '"'); const e = SRC.indexOf('class="content-section"', s + 60); return SRC.slice(s, e < 0 ? s + 4000 : e); };
eq('주제일기 탭에 내보내기 버튼', /onclick="sgbExportDownload\(this\)"/.test(tabHtml('diary-tab')), true);
eq('독서 탭 버튼도 그대로', /id="sgb-export-btn"[^>]*sgbExportDownload\(this\)/.test(SRC), true);
eq('누른 버튼을 받아서 잠금', /async function sgbExportDownload\(btnEl\)/.test(SRC), true);

console.log('\n' + pass + ' ok, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
