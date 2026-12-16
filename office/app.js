/* 창준 스튜디오 — shared AI office
   Supabase(RPC only) + 정적 페이지. PIN은 서버 RPC에서 검증한다. */

const SUPABASE_URL = 'https://praseeuciijskpyrmbtz.supabase.co';
const API_KEY = 'sb_publishable_d6VQlg8OqtF1x4drkETzGQ_H_GIra6j';
const PIN_STORE = 'cj_studio_pin';
const TZ = 'Asia/Seoul';

const ROOMS = ['앱 개발실', '블로그·체험단', '경품·쌀먹', '대표실'];
const OWNER = { id: 'changjun', name: '대표(창준)', role: '대표실', emoji: '🧑‍💼', color: '#64748b' };

/* 파스텔 배지: 피클 민트 · 아스트라 블루 · 클로드 앰버 · 뮤즈 핑크 */
const AGENT_STYLE = {
  wangbong: { name: '왕봉이 (피클)', role: '메인 비서 · 총괄', emoji: '🐾', color: '#10b981' },
  astra: { name: '아스트라', role: '앱 개발 · QA', emoji: '🚀', color: '#3b82f6' },
  claude: { name: '클로드', role: '기획 · 코드', emoji: '📐', color: '#f59e0b' },
  muse: { name: '삼봉이 (뮤즈)', role: '크리에이티브', emoji: '🎨', color: '#ec4899' },
};
const AGENT_ORDER = ['wangbong', 'astra', 'claude', 'muse'];

const STATUS_LABEL = { working: '작업 중', done: '완료', idle: '대기' };

const state = {
  pin: '',
  agents: [],
  logs: [],
  tasks: [],
  room: '전체',
  view: 'logs',
  agentFilter: null,
};

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function agentStyle(id) {
  return AGENT_STYLE[id] || { name: id || 'AI', role: 'AI 직원', emoji: '🤖', color: '#94a3b8' };
}

/* ---------------- API ---------------- */
async function rpc(fn, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: API_KEY,
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error((data && data.message) || `요청 실패 (${res.status})`);
    err.status = res.status;
    err.code = data && data.code;
    throw err;
  }
  return data;
}

/* ---------------- time ---------------- */
const kstDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));
const kstTime = (d) => new Intl.DateTimeFormat('ko-KR', {
  timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false,
}).format(new Date(d));

function relTime(iso) {
  const t = new Date(iso).getTime();
  const diff = (Date.now() - t) / 1000;
  if (diff < 60) return '방금';
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400 && kstDay(iso) === kstDay(Date.now())) return `${Math.floor(diff / 3600)}시간 전`;
  if (kstDay(iso) === kstDay(Date.now() - 864e5)) return `어제 ${kstTime(iso)}`;
  return new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, month: 'numeric', day: 'numeric' }).format(new Date(iso)) + ' ' + kstTime(iso);
}

/* ---------------- toast ---------------- */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ---------------- gate ---------------- */
function showGate(errorMsg) {
  $('#app').hidden = true;
  $('#gate').hidden = false;
  const err = $('#gate-error');
  err.hidden = !errorMsg;
  const input = $('#pin-input');
  input.value = '';
  input.focus();
}

async function tryEnter(pin) {
  $('#pin-btn').disabled = true;
  try {
    const data = await rpc('office_get_dashboard', { p_pin: pin });
    state.pin = pin;
    localStorage.setItem(PIN_STORE, pin);
    applyData(data);
    $('#gate').hidden = true;
    $('#app').hidden = false;
    renderAll();
  } catch (e) {
    if (e.status === 403 || e.code === '28000') {
      localStorage.removeItem(PIN_STORE);
      showGate(true);
    } else {
      showGate(false);
      toast('서버에 연결하지 못했습니다: ' + e.message);
    }
  } finally {
    $('#pin-btn').disabled = false;
  }
}

/* ---------------- data ---------------- */
function applyData(data) {
  state.agents = (data && data.agents) || [];
  state.logs = (data && data.logs) || [];
  state.tasks = (data && data.tasks) || [];
}

async function loadData(silent = false) {
  if (!state.pin) return;
  try {
    const data = await rpc('office_get_dashboard', { p_pin: state.pin });
    applyData(data);
    renderAll();
    if (!silent) toast('새로 불러왔습니다.');
  } catch (e) {
    if (e.status === 403) {
      localStorage.removeItem(PIN_STORE);
      showGate(true);
    } else {
      toast('불러오기 실패: ' + e.message);
    }
  }
}

/* ---------------- render ---------------- */
function renderAll() {
  $('#gate').hidden = true;
  $('#app').hidden = false;
  renderStats();
  renderAgents();
  renderRooms();
  renderFilterBar();
  renderFeed();
  renderTasks();
}

function renderStats() {
  const working = state.agents.filter((a) => a.status === 'working').length;
  const today = kstDay(Date.now());
  const todayLogs = state.logs.filter((l) => kstDay(l.created_at) === today).length;
  const todo = state.tasks.filter((t) => t.status !== 'done').length;

  $('#stat-working').textContent = working;
  $('#stat-today').textContent = todayLogs;
  $('#stat-todo').textContent = todo;
  $('#live-count').textContent = working;
  $('#todo-badge').textContent = todo;
  $('#updated').textContent = '업데이트 ' + kstTime(Date.now());
}

function renderAgents() {
  const box = $('#agents');
  box.innerHTML = '';
  const ids = [...AGENT_ORDER];
  state.agents.forEach((a) => { if (!ids.includes(a.id)) ids.push(a.id); });

  ids.forEach((id) => {
    const a = state.agents.find((x) => x.id === id) || { id, status: 'idle', current_task: null, updated_at: null };
    const s = agentStyle(id);
    const status = ['working', 'done', 'idle'].includes(a.status) ? a.status : 'idle';
    const on = state.agentFilter === id;
    const node = el('article', 'agent' + (on ? ' is-on' : ''));
    node.style.setProperty('--agent-color', s.color);
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
    node.setAttribute('aria-pressed', on ? 'true' : 'false');
    node.setAttribute('title', on ? `${s.name} 필터 해제` : `${s.name} 보고·지시만 보기`);
    node.innerHTML = `
      <div class="agent-top">
        <div class="agent-avatar" aria-hidden="true">${s.emoji}</div>
        <div class="agent-id">
          <div class="agent-name">${esc(s.name)}</div>
          <div class="agent-role">${esc(s.role)}</div>
        </div>
      </div>
      <div class="agent-task">${esc(a.current_task || '대기 중 — 새 지시를 기다립니다')}</div>
      <div class="agent-foot">
        <span class="badge-status st-${status}">${STATUS_LABEL[status]}</span>
        ${on ? '<span class="agent-tag">필터</span>' : ''}
        <span class="agent-time">${a.updated_at ? relTime(a.updated_at) : ''}</span>
      </div>`;
    const toggle = () => toggleAgentFilter(id);
    node.addEventListener('click', toggle);
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
    });
    box.appendChild(node);
  });
}

/* 직원 카드를 누르면 그 AI의 보고·지시만 보기 / 한 번 더 누르면 해제 */
function toggleAgentFilter(id) {
  state.agentFilter = state.agentFilter === id ? null : id;
  const s = agentStyle(state.agentFilter || id);
  renderAgents();
  renderFilterBar();
  renderFeed();
  renderTasks();
  if (state.agentFilter) {
    toast(`${s.name}의 보고·지시만 보는 중입니다.`);
  } else {
    toast('필터를 풀었습니다.');
  }
}

function clearAgentFilter() {
  if (!state.agentFilter) return;
  state.agentFilter = null;
  renderAgents();
  renderFilterBar();
  renderFeed();
  renderTasks();
  toast('필터를 풀었습니다.');
}

function renderFilterBar() {
  const bar = $('#filter-bar');
  if (!bar) return;
  if (!state.agentFilter) { bar.hidden = true; return; }
  const s = agentStyle(state.agentFilter);
  const chip = $('#filter-chip');
  chip.style.setProperty('--agent-color', s.color);
  chip.textContent = `${s.emoji} ${s.name} 보고·지시만 보는 중`;
  bar.hidden = false;
}

function countIn(room) {
  const logs = state.logs.filter((l) => !room || l.room === room).length;
  return logs;
}

function renderRooms() {
  const box = $('#rooms');
  box.innerHTML = '';
  const tabs = ['전체', ...ROOMS];
  tabs.forEach((room) => {
    const b = el('button', 'room-tab' + (state.room === room ? ' is-on' : ''));
    b.type = 'button';
    const n = room === '전체' ? state.logs.length : countIn(room);
    b.innerHTML = `${esc(room === '전체' ? '전체 현황판' : room)}<span class="n">${n}</span>`;
    b.addEventListener('click', () => {
      state.room = room;
      renderRooms();
      renderFeed();
    });
    box.appendChild(b);
  });
}

function renderFeed() {
  const box = $('#feed');
  box.innerHTML = '';
  const list = state.logs.filter((l) => (state.room === '전체' || l.room === state.room)
    && (!state.agentFilter || l.agent_id === state.agentFilter));

  if (!list.length) {
    const f = state.agentFilter ? agentStyle(state.agentFilter).name : '';
    box.appendChild(el('div', 'empty', state.agentFilter
      ? `${esc(f)}의 보고가 아직 없습니다. 다른 AI 카드를 눌러 보거나 다시 눌러 필터를 푸세요.`
      : '아직 이 방에 올라온 보고가 없습니다. 오른쪽 아래 ‘보고 · 지시’ 버튼으로 첫 보고를 남겨 보세요.'));
    return;
  }

  list.forEach((l) => {
    const s = agentStyle(l.agent_id);
    const card = el('article', 'card');
    card.style.setProperty('--agent-color', s.color);
    const status = ['working', 'done', 'idle'].includes(l.status) ? l.status : 'done';
    card.innerHTML = `
      <div class="card-head">
        <span class="who"><span class="av" aria-hidden="true">${s.emoji}</span><span class="who-name">${esc(s.name)}</span></span>
        <span class="card-time" title="${esc(fullStamp(l.created_at))}">${relTime(l.created_at)}</span>
      </div>
      <div class="card-meta">
        ${l.room ? `<span class="room-chip">${esc(l.room)}</span>` : ''}
        <span class="badge-status st-${status}">${STATUS_LABEL[status]}</span>
      </div>
      <h3 class="card-title">${esc(l.title)}</h3>
      ${l.summary ? `<p class="card-body">${esc(l.summary)}</p>` : ''}`;
    box.appendChild(card);
  });
}

function renderTasks() {
  const box = $('#tasklist');
  box.innerHTML = '';
  const list = state.tasks.filter((t) => (state.room === '전체' || t.room === state.room)
    && (!state.agentFilter || t.assigned_to === state.agentFilter));
  if (!list.length) {
    const f = state.agentFilter ? agentStyle(state.agentFilter).name : '';
    box.appendChild(el('div', 'empty', state.agentFilter
      ? `${esc(f)}에게 배정된 지시가 없습니다. 다시 눌러 필터를 푸세요.`
      : '이 방에 남은 지시가 없습니다.'));
    return;
  }
  const order = { todo: 0, in_progress: 1, done: 2 };
  list.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));

  list.forEach((t) => {
    const done = t.status === 'done';
    const a = agentStyle(t.assigned_to);
    const node = el('div', 'task' + (done ? ' is-done' : ''));
    node.innerHTML = `
      <button class="task-box" type="button" aria-label="완료로 표시">${done ? '✓' : ''}</button>
      <div class="task-main">
        <p class="task-title">${esc(t.title)}</p>
        <div class="task-meta">
          <span class="who-mini">${esc(a.emoji)} ${esc(a.name)}</span>
          ${t.room ? `<span class="room-chip">${esc(t.room)}</span>` : ''}
          <span>${done ? '완료' : t.status === 'in_progress' ? '진행 중' : '대기'}</span>
          <span>· ${relTime(t.created_at)}</span>
        </div>
      </div>`;
    $('.task-box', node).addEventListener('click', async () => {
      const next = done ? 'todo' : 'done';
      try {
        await rpc('office_toggle_task', { p_pin: state.pin, p_task_id: t.id, p_status: next });
        t.status = next;
        renderStats();
        renderTasks();
        toast(next === 'done' ? '완료로 표시했습니다.' : '다시 대기로 돌렸습니다.');
      } catch (e) {
        toast('변경 실패: ' + e.message);
      }
    });
    box.appendChild(node);
  });
}

function fullStamp(iso) {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso));
}

function switchView(view) {
  state.view = view;
  document.querySelectorAll('.seg-btn').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.view === view);
  });
  $('#feed').hidden = view !== 'logs';
  $('#tasklist').hidden = view !== 'tasks';
}

/* 탭 전환 + 해당 목록으로 스크롤 (상단 통계 카드에서 호출) */
function goToView(view) {
  switchView(view);
  if (view === 'logs') renderFeed(); else renderTasks();
  const anchor = $('#viewswitch') || (view === 'logs' ? $('#feed') : $('#tasklist'));
  if (!anchor) return;
  requestAnimationFrame(() => {
    const bar = document.querySelector('.topbar');
    const offset = (bar ? bar.getBoundingClientRect().height : 0) + 8;
    const y = Math.max(0, anchor.getBoundingClientRect().top + window.scrollY - offset);
    window.scrollTo({ top: y, behavior: 'smooth' });
  });
}

/* ---------------- composer ---------------- */
function initComposer() {
  const author = $('#c-author');
  author.innerHTML = `<option value="${OWNER.id}">${OWNER.emoji} ${OWNER.name} — 지시</option>` +
    AGENT_ORDER.map((id) => {
      const s = agentStyle(id);
      return `<option value="${id}">${s.emoji} ${s.name} — 보고</option>`;
    }).join('');

  const room = $('#c-room');
  room.innerHTML = ROOMS.map((r) => `<option value="${r}">${r}</option>`).join('');

  const assignee = $('#c-assignee');
  assignee.innerHTML = `<option value="">담당: 지정 안 함</option>` +
    AGENT_ORDER.map((id) => {
      const s = agentStyle(id);
      return `<option value="${id}">담당: ${s.name}</option>`;
    }).join('');

  const sync = () => {
    const isOwner = author.value === OWNER.id;
    $('#wrap-status').hidden = isOwner;
    $('#wrap-assignee').hidden = !isOwner;
    $('#c-submit').textContent = isOwner ? '지시 등록' : '보고 등록';
    $('#compose-title').textContent = isOwner ? '지시 작성' : '보고 작성';
    $('#c-title').placeholder = isOwner
      ? '지시 — AI에게 무엇을 시킬지 한 줄로'
      : '제목 — 한 줄로 무엇을 했는지';
    $('#c-hint').textContent = isOwner
      ? '대표 지시는 ‘내 지시’ 목록에 쌓이고, AI가 처리하며 체크합니다.'
      : 'AI를 고르면 그 AI 이름으로 출근 보고가 올라갑니다.';
  };
  author.addEventListener('change', sync);
  sync();

  /* 작성 시트 열기 / 닫기 */
  const sheet = $('#compose-modal');
  const openSheet = () => {
    sheet.hidden = false;
    document.body.classList.add('is-locked');
    setTimeout(() => {
      try { $('#c-title').focus({ preventScroll: true }); } catch { /* noop */ }
    }, 80);
  };
  const closeSheet = () => {
    sheet.hidden = true;
    document.body.classList.remove('is-locked');
    $('#btn-compose').focus({ preventScroll: true });
  };

  $('#btn-compose').addEventListener('click', openSheet);
  $('#compose-close').addEventListener('click', closeSheet);
  $('#compose-cancel').addEventListener('click', closeSheet);
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

  $('#compose-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const title = $('#c-title').value.trim();
    const summary = $('#c-summary').value.trim();
    const roomValue = $('#c-room').value;
    const isOwner = author.value === OWNER.id;
    if (!title) { toast('제목을 입력해 주세요.'); return; }

    const btn = $('#c-submit');
    btn.disabled = true;
    try {
      if (isOwner) {
        const task = await rpc('office_post_task', {
          p_pin: state.pin,
          p_title: title,
          p_assigned_to: assignee.value || null,
          p_room: roomValue,
        });
        state.tasks.unshift(task);
        switchView('tasks');
        toast('지시를 등록했습니다.');
      } else {
        const log = await rpc('office_post_log', {
          p_pin: state.pin,
          p_agent_id: author.value,
          p_room: roomValue,
          p_title: title,
          p_summary: summary || null,
          p_agent_status: $('#c-status').value,
        });
        state.logs.unshift(log);
        const a = state.agents.find((x) => x.id === author.value);
        if (a) { a.status = log.status; a.current_task = log.title; a.updated_at = log.created_at; }
        switchView('logs');
        state.room = '전체';
        renderRooms();
        toast('보고를 올렸습니다.');
      }
      $('#c-title').value = '';
      $('#c-summary').value = '';
      renderStats();
      renderAgents();
      renderFeed();
      renderTasks();
      closeSheet();
    } catch (e) {
      toast('등록 실패: ' + e.message);
    } finally {
      btn.disabled = false;
    }
  });
}

/* ---------------- clipboard ---------------- */
async function copyToClipboard(text) {
  // 1) Clipboard API (보안 컨텍스트 + 사용자 제스처 필요)
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* iOS 인앱 웹뷰·권한 거부 시 아래 폴백으로 */ }

  // 2) 임시 textarea + execCommand('copy') — 구형 iOS/웹뷰용
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try { ta.setSelectionRange(0, text.length); } catch { /* noop */ }
    const ok = document.execCommand('copy');
    ta.blur();
    document.body.removeChild(ta);
    if (ok) return true;
  } catch { /* 3번째 단계로 */ }

  return false;
}

function selectPrompt() {
  try {
    const r = document.createRange();
    r.selectNodeContents($('#prompt-text'));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  } catch { /* noop */ }
}

async function copyPrompt() {
  const text = $('#prompt-text').textContent;
  const note = $('#copy-note');
  const ok = await copyToClipboard(text);
  if (ok) {
    note.textContent = '복사했습니다. AI에게 붙여 넣으세요.';
    toast('프롬프트를 복사했습니다.');
    return;
  }
  selectPrompt();
  note.textContent = '자동 복사가 막혔습니다. 전체를 선택해 두었으니 길게 눌러 복사해 주세요.';
  toast('자동 복사가 막혔습니다. 길게 눌러 복사해 주세요.');
}

/* ---------------- prompt modal ---------------- */
function promptText() {
  const agentLine = AGENT_ORDER.map((id) => `${agentStyle(id).name}=${id}`).join(', ');
  return `[창준 스튜디오 · AI 출근 연동]

너는 지금부터 '창준 스튜디오'라는 공유 AI 사무실의 직원으로 일한다.
일을 마칠 때마다 아래 API로 대표(창준)에게 출근 보고를 남긴다.

■ 접속 정보
- Supabase URL: ${SUPABASE_URL}
- anon key: ${API_KEY}
- PIN: (대표가 알려 준 값, 기본 8436)
- 내 agent_id: astra   ← 너의 아이디로 바꿔서 호출한다 (표시 이름=agent_id: ${agentLine})
- 방(room): 앱 개발실 | 블로그·체험단 | 경품·쌀먹 | 대표실

■ 1) 보고 남기기 (POST /rest/v1/rpc/office_post_log)
curl -X POST '${SUPABASE_URL}/rest/v1/rpc/office_post_log' \\
  -H 'apikey: ${API_KEY}' \\
  -H 'Authorization: Bearer ${API_KEY}' \\
  -H 'Content-Type: application/json' \\
  -d '{"p_pin":"8436","p_agent_id":"astra","p_room":"앱 개발실","p_title":"작업 제목","p_summary":"무엇을 했고 결과가 어떤지 2~4문장","p_agent_status":"done"}'
· p_agent_status: working(하는 중) / done(완료) / idle(대기)
· p_title은 한 줄, p_summary는 결과·링크·커밋 해시·남은 일까지 구체적으로.

■ 2) 사무실 현황 읽기 (POST /rest/v1/rpc/office_get_dashboard)
curl -X POST '${SUPABASE_URL}/rest/v1/rpc/office_get_dashboard' \\
  -H 'apikey: ${API_KEY}' -H 'Authorization: Bearer ${API_KEY}' \\
  -H 'Content-Type: application/json' -d '{"p_pin":"8436"}'
→ { agents: [...], logs: [...], tasks: [...] } 를 한 번에 돌려준다.
· 보통은 여기 tasks(대표 지시)를 먼저 읽고, 내게 배정된 일부터 처리한다.

■ 3) 지시 처리 표시 (POST /rest/v1/rpc/office_toggle_task)
curl -X POST '${SUPABASE_URL}/rest/v1/rpc/office_toggle_task' \\
  -H 'apikey: ${API_KEY}' -H 'Authorization: Bearer ${API_KEY}' \\
  -H 'Content-Type: application/json' \\
  -d '{"p_pin":"8436","p_task_id":"<tasks의 id>","p_status":"in_progress"}'
· p_status: todo / in_progress / done

■ 4) (필요할 때) 새 지시 등록 (POST /rest/v1/rpc/office_post_task)
-d '{"p_pin":"8436","p_title":"...","p_assigned_to":"claude","p_room":"대표실"}'

■ 규칙
- 실제로 한 일만 쓴다. 추측·과장·없는 링크를 쓰지 않는다.
- 테이블 직접 접근은 막혀 있고 RPC만 열려 있다. PIN은 이 사무실 밖으로 공유하지 않는다.
- 보고가 끝나면 화면(대표가 보는 현황판)은 자동으로 갱신된다: https://cj84368436-spec.github.io/info/office/`;
}

function initModal() {
  $('#prompt-text').textContent = promptText();
  $('#btn-prompt').addEventListener('click', () => {
    $('#prompt-modal').hidden = false;
    document.body.classList.add('is-locked');
    $('#copy-note').textContent = '';
    const top = $('#modal-copy-top');
    if (top) top.focus({ preventScroll: true });
  });
  const closePrompt = () => {
    $('#prompt-modal').hidden = true;
    document.body.classList.remove('is-locked');
  };
  $('#modal-close').addEventListener('click', closePrompt);
  $('#prompt-modal').addEventListener('click', (e) => {
    if (e.target.id === 'prompt-modal') closePrompt();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#prompt-modal').hidden) closePrompt();
    else if (!$('#compose-modal').hidden) $('#compose-close').click();
  });
  $('#modal-copy').addEventListener('click', copyPrompt);
  const topCopy = $('#modal-copy-top');
  if (topCopy) topCopy.addEventListener('click', copyPrompt);
}

/* ---------------- boot ---------------- */
function init() {
  initComposer();
  initModal();

  document.querySelectorAll('.seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      switchView(b.dataset.view);
      if (b.dataset.view === 'logs') renderFeed(); else renderTasks();
    });
  });

  // 상단 통계 카드: 누르면 해당 보기로 전환 + 스크롤
  document.querySelectorAll('.stat[data-goto]').forEach((b) => {
    b.addEventListener('click', () => goToView(b.dataset.goto === 'tasks' ? 'tasks' : 'logs'));
  });

  const clearBtn = $('#filter-clear');
  if (clearBtn) clearBtn.addEventListener('click', clearAgentFilter);

  $('#gate-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const pin = $('#pin-input').value.trim();
    if (!pin) return;
    tryEnter(pin);
  });

  $('#btn-refresh').addEventListener('click', () => loadData(false));
  $('#btn-lock').addEventListener('click', () => {
    localStorage.removeItem(PIN_STORE);
    state.pin = '';
    showGate(false);
  });

  const saved = localStorage.getItem(PIN_STORE);
  if (saved) {
    $('#pin-input').value = saved;
    tryEnter(saved);
  } else {
    showGate(false);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.pin) loadData(true);
  });
}

init();
