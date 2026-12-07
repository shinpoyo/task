import * as core from './core.js';
import { GitHubStore } from './github.js';

// 他のサイトに iframe で埋め込まれた場合は動かさない（クリックジャッキング対策）
if (window.top !== window.self) {
  document.body.textContent = 'このページは埋め込み表示では使えません。直接開いてください。';
  throw new Error('framed');
}

const LS_STATE = 'aisync.state';
const LS_SETTINGS = 'aisync.settings';
const $ = (id) => document.getElementById(id);

function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// スマホでの入力を減らすため、このリポジトリを初期値にしておく
let settings = { owner: 'shinpoyo', repo: 'task', branch: 'claude/tender-pascal-6h4h19', dir: 'ai-sync', token: '', me: '自分', interval: 30, ...lsGet(LS_SETTINGS, {}) };
let state = core.normalize(lsGet(LS_STATE, null) || core.emptyState());
let store = null;
let dirty = false;
let syncing = false;
let saveTimer = null;
let pollTimer = null;
let currentTaskId = null;

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const me = () => settings.me || '自分';

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2400);
}

function setStatus(text, cls = '') {
  const el = $('syncStatus');
  el.textContent = text;
  el.className = 'sync-status ' + cls;
}

// ---------- 変更と同期 ----------

/** 状態を変更した後に呼ぶ：保存・再描画・自動同期の予約 */
function changed() {
  lsSet(LS_STATE, state);
  dirty = true;
  render();
  if (store) {
    setStatus('未同期の変更あり', 'busy');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => sync(), 2500);
  }
}

async function sync({ quiet = false } = {}) {
  if (!store) {
    if (!quiet) toast('GitHub未接続です（設定から接続できます）');
    return;
  }
  if (syncing) return;
  syncing = true;
  clearTimeout(saveTimer);
  setStatus('同期中…', 'busy');
  try {
    if (dirty) {
      const wasDirtyAt = JSON.stringify(state);
      const res = await store.push(state, `AI Sync Hub: ${me()} が更新`);
      // 同期中にさらに編集されていたら、その分も残す
      state = JSON.stringify(state) === wasDirtyAt ? res.state : core.merge(res.state, state);
      dirty = JSON.stringify(state) !== JSON.stringify(res.state);
    } else {
      const res = await store.pull();
      if (res.state) state = core.merge(state, res.state);
    }
    lsSet(LS_STATE, state);
    setStatus(`同期済み ${fmtTime(core.now())}`, 'ok');
    render();
    if (dirty) saveTimer = setTimeout(() => sync(), 1500);
  } catch (e) {
    console.error(e);
    setStatus('同期エラー', 'err');
    if (!quiet) toast(e.message);
  } finally {
    syncing = false;
  }
}

function connect() {
  clearInterval(pollTimer);
  if (settings.owner && settings.repo && settings.token) {
    store = new GitHubStore(settings);
    sync({ quiet: false });
    if (Number(settings.interval) > 0) {
      pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') sync({ quiet: true });
      }, Number(settings.interval) * 1000);
    }
  } else {
    store = null;
    setStatus('ローカルのみ');
  }
}

// ---------- 描画 ----------

function agentOptions(selected = '', { blank = '担当なし' } = {}) {
  const opts = [`<option value="">${esc(blank)}</option>`];
  const names = state.agents.map((a) => a.name);
  if (selected && !names.includes(selected)) names.push(selected);
  for (const n of names) opts.push(`<option ${n === selected ? 'selected' : ''}>${esc(n)}</option>`);
  return opts.join('');
}

function taskOptions(selected = '', blank = '(タスク指定なし)') {
  const opts = [`<option value="">${esc(blank)}</option>`];
  for (const st of core.STATUSES) {
    const ts = state.tasks.filter((t) => t.status === st.id);
    if (!ts.length) continue;
    opts.push(`<optgroup label="${esc(st.label)}">`);
    for (const t of ts) opts.push(`<option value="${esc(t.id)}" ${t.id === selected ? 'selected' : ''}>${esc(t.title)}</option>`);
    opts.push('</optgroup>');
  }
  return opts.join('');
}

function fillSelect(id, html) {
  const el = $(id);
  const v = el.value;
  el.innerHTML = html;
  if ([...el.options].some((o) => o.value === v)) el.value = v;
}

function agentKind(name) {
  return state.agents.find((a) => a.name === name)?.kind || '';
}

function renderBoard() {
  fillSelect('newTaskAssignee', agentOptions(''));
  fillSelect('boardFilter', agentOptions('', { blank: 'すべて' }));
  const filter = $('boardFilter').value;
  const board = $('board');
  board.innerHTML = core.STATUSES.map((st, i) => {
    const tasks = state.tasks.filter((t) => t.status === st.id && (!filter || t.assignee === filter));
    const cards = tasks
      .map((t) => {
        const kind = agentKind(t.assignee);
        return `<div class="task" draggable="true" data-id="${esc(t.id)}">
          <div class="task-title">${esc(t.title)}</div>
          ${t.note ? `<div class="task-note">${esc(t.note)}</div>` : ''}
          <div class="task-meta">
            ${t.assignee ? `<span class="chip kind-${esc(kind)}">${esc(t.assignee)}</span>` : '<span>担当なし</span>'}
            <span>${esc(fmtTime(t.updatedAt))}</span>
            <span class="move">
              ${i > 0 ? `<button class="btn small" data-move="${i - 1}" aria-label="前の列へ">◀</button>` : ''}
              ${i < core.STATUSES.length - 1 ? `<button class="btn small" data-move="${i + 1}" aria-label="次の列へ">▶</button>` : ''}
            </span>
          </div>
        </div>`;
      })
      .join('');
    return `<div class="column" data-status="${st.id}">
      <h3>${esc(st.label)} <span class="count">${tasks.length}</span></h3>
      ${cards || '<div class="empty">なし</div>'}
    </div>`;
  }).join('');
}

function renderHandoff() {
  fillSelect('hoAgent', agentOptions('', { blank: '(相手を選択)' }));
  fillSelect('imAgent', agentOptions('', { blank: '(AIを選択)' }));
  fillSelect('hoTask', taskOptions());
  fillSelect('imTask', taskOptions());
  previewReply();
}

function renderOutputs() {
  fillSelect('outFilter', taskOptions('', 'すべてのタスク'));
  fillSelect('aoAgent', agentOptions('', { blank: '(AIを選択)' }));
  fillSelect('aoTask', taskOptions());
  const f = $('outFilter').value;
  const list = state.outputs.filter((o) => !f || o.taskId === f).slice().reverse();
  const el = $('outputs');
  el.classList.toggle('compare', $('outCompare').checked);
  el.innerHTML = list.length
    ? list
        .map((o) => {
          const t = state.tasks.find((x) => x.id === o.taskId);
          return `<article class="card" data-id="${esc(o.id)}">
            <div class="output-head">
              <span class="chip kind-${esc(agentKind(o.agent))}">${esc(o.agent || '不明')}</span>
              <span class="title">${esc(o.title)}</span>
              <span class="time">${esc(fmtTime(o.createdAt))}${t ? ` ・ ${esc(t.title)}` : ''}</span>
              <span class="actions">
                <button class="btn small" data-copy-out>コピー</button>
                <button class="btn small danger" data-del-out>削除</button>
              </span>
            </div>
            <div class="output-body">${esc(o.content)}</div>
          </article>`;
        })
        .join('')
    : '<div class="empty">まだ成果物はありません。「引き継ぎ」タブでAIの返信を取り込むとここに集まります。</div>';
}

function renderContext() {
  const set = (id, v) => {
    const el = $(id);
    if (document.activeElement !== el) el.value = v || '';
  };
  set('ctxName', state.project.name);
  set('ctxGoal', state.project.goal);
  set('ctxSummary', state.context.summary);
  set('ctxNotes', state.context.notes);
  $('ctxSaved').textContent = state.context.updatedAt > '1971' ? `現状まとめの最終更新: ${fmtTime(state.context.updatedAt)}` : '';
  $('decisions').innerHTML =
    state.decisions
      .map(
        (d) => `<li data-id="${esc(d.id)}"><span class="text">${esc(d.text)}</span>
        <span class="hint inline">${esc(d.by || '')}</span>
        <button class="btn small danger" data-del-decision>削除</button></li>`,
      )
      .join('') || '<li class="hint">まだありません</li>';
  const kindLabel = { chat: 'チャット型', coding: 'コーディング型', human: '人' };
  $('agents').innerHTML = state.agents
    .map(
      (a) => `<li data-id="${esc(a.id)}"><span class="text">${esc(a.name)}</span>
      <span class="chip kind-${esc(a.kind)}">${esc(kindLabel[a.kind] || a.kind)}</span>
      <button class="btn small danger" data-del-agent>削除</button></li>`,
    )
    .join('');
}

function renderLog() {
  $('log').innerHTML =
    state.log
      .slice()
      .reverse()
      .map((l) => `<li><span class="time">${esc(fmtTime(l.ts))}</span>${l.agent ? `<span class="chip">${esc(l.agent)}</span> ` : ''}${esc(l.message)}</li>`)
      .join('') || '<li class="hint">まだ履歴はありません</li>';
}

function render() {
  $('projectName').textContent = state.project.name || '(名称未設定)';
  document.title = `${state.project.name ? state.project.name + ' - ' : ''}AI Sync Hub`;
  renderBoard();
  renderHandoff();
  renderOutputs();
  renderContext();
  renderLog();
}

// ---------- イベント ----------

function switchTab(name) {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
  try {
    sessionStorage.setItem('aisync.tab', name);
  } catch {}
}

document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (b) switchTab(b.dataset.tab);
});

$('addTaskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = $('newTaskTitle').value.trim();
  if (!title) return;
  core.addTask(state, { title, assignee: $('newTaskAssignee').value }, me());
  $('newTaskTitle').value = '';
  changed();
});
$('boardFilter').addEventListener('change', renderBoard);

$('board').addEventListener('click', (e) => {
  const card = e.target.closest('.task');
  if (!card) return;
  const mv = e.target.closest('[data-move]');
  if (mv) {
    e.stopPropagation();
    core.updateTask(state, card.dataset.id, { status: core.STATUSES[Number(mv.dataset.move)].id }, me());
    changed();
    return;
  }
  openTask(card.dataset.id);
});
// ドラッグ＆ドロップで列を移動
$('board').addEventListener('dragstart', (e) => {
  const card = e.target.closest('.task');
  if (card) e.dataTransfer.setData('text/plain', card.dataset.id);
});
$('board').addEventListener('dragover', (e) => {
  const col = e.target.closest('.column');
  if (!col) return;
  e.preventDefault();
  document.querySelectorAll('.column.drop').forEach((c) => c !== col && c.classList.remove('drop'));
  col.classList.add('drop');
});
$('board').addEventListener('dragleave', (e) => {
  const col = e.target.closest('.column');
  if (col && !col.contains(e.relatedTarget)) col.classList.remove('drop');
});
$('board').addEventListener('drop', (e) => {
  const col = e.target.closest('.column');
  if (!col) return;
  e.preventDefault();
  col.classList.remove('drop');
  const id = e.dataTransfer.getData('text/plain');
  const t = core.findTask(state, id);
  if (t && t.status !== col.dataset.status) {
    core.updateTask(state, id, { status: col.dataset.status }, me());
    changed();
  }
});

function openTask(id) {
  const t = core.findTask(state, id);
  if (!t) return;
  currentTaskId = t.id;
  $('tdTitle').value = t.title;
  $('tdDetail').value = t.detail || '';
  $('tdNote').value = t.note || '';
  $('tdAssignee').innerHTML = agentOptions(t.assignee);
  $('tdStatus').innerHTML = core.STATUSES.map((s) => `<option value="${s.id}" ${s.id === t.status ? 'selected' : ''}>${s.label}</option>`).join('');
  $('tdMeta').textContent = `id: ${t.id} ・ 作成 ${fmtTime(t.createdAt)}${t.by ? `（${t.by}）` : ''} ・ 更新 ${fmtTime(t.updatedAt)}`;
  $('taskDialog').showModal();
}

$('taskDialog').addEventListener('close', () => {
  const action = $('taskDialog').returnValue;
  const id = currentTaskId;
  if (!id) return;
  if (action === 'save' || action === 'handoff') {
    core.updateTask(
      state,
      id,
      {
        title: $('tdTitle').value.trim() || '(無題)',
        detail: $('tdDetail').value,
        note: $('tdNote').value,
        assignee: $('tdAssignee').value,
        status: $('tdStatus').value,
      },
      me(),
    );
    changed();
    if (action === 'handoff') {
      switchTab('handoff');
      $('hoTask').value = id;
      const a = core.findTask(state, id).assignee;
      if (a) $('hoAgent').value = a;
      buildPrompt();
    }
  } else if (action === 'delete') {
    if (confirm('このタスクを削除しますか？')) {
      core.removeItem(state, 'tasks', id, me());
      changed();
    }
  }
  currentTaskId = null;
});

// 引き継ぎ
function buildPrompt() {
  const agent = $('hoAgent').value;
  const taskId = $('hoTask').value;
  $('hoPrompt').value = core.buildHandoffPrompt(state, { agent, taskId, extra: $('hoExtra').value.trim() });
  return { agent, taskId };
}
$('hoBuild').addEventListener('click', () => {
  const { agent, taskId } = buildPrompt();
  if (taskId && $('hoClaim').checked) {
    const t = core.findTask(state, taskId);
    if (t && (t.status !== 'doing' || (agent && t.assignee !== agent))) {
      core.updateTask(state, taskId, { status: 'doing', assignee: agent || t.assignee }, me());
      changed();
    }
  }
  $('imAgent').value = agent;
  $('imTask').value = taskId;
  toast('プロンプトを作りました。コピーしてAIに貼り付けてください');
});
$('hoCopy').addEventListener('click', async () => {
  if (!$('hoPrompt').value) buildPrompt();
  try {
    await navigator.clipboard.writeText($('hoPrompt').value);
    toast('コピーしました');
  } catch {
    $('hoPrompt').select();
    document.execCommand('copy');
    toast('コピーしました');
  }
});

function previewReply() {
  const el = $('imPreview');
  const text = $('imReply').value;
  if (!text.trim()) {
    el.textContent = '';
    el.className = 'preview';
    return null;
  }
  const r = core.parseReply(text);
  if (r.error) {
    el.textContent = r.error + '（本文は成果物として保存できます）';
    el.className = 'preview err';
    return r;
  }
  const u = r.update || {};
  const lines = [];
  for (const p of u.tasks || []) {
    const t = core.findTask(state, p.id || p.title);
    lines.push(`・タスク更新: ${t ? t.title : `（見つからないid: ${p.id}）`} → ${core.statusLabel(p.status || t?.status)}${p.note ? `（${p.note}）` : ''}`);
  }
  for (const n of u.newTasks || []) lines.push(`・新規タスク: ${n?.title || ''}`);
  for (const d of u.decisions || []) lines.push(`・決定事項: ${typeof d === 'string' ? d : d?.text}`);
  if (u.summary) lines.push(`・現状まとめを置き換え: ${String(u.summary).slice(0, 120)}${String(u.summary).length > 120 ? '…' : ''}`);
  if (r.body) lines.push(`・成果物として保存（${r.body.length}文字）`);
  el.textContent =
    (r.update ? 'ai-sync ブロックを検出。取り込むと次の変更をします（内容を確認してください）:\n' : 'ai-sync ブロックなし:\n') +
    (lines.join('\n') || '内容なし');
  el.className = 'preview';
  return r;
}
$('imReply').addEventListener('input', previewReply);
$('imPaste').addEventListener('click', async () => {
  try {
    $('imReply').value = await navigator.clipboard.readText();
    previewReply();
  } catch {
    $('imReply').focus();
    toast('自動で貼り付けできませんでした。入力欄を長押しして「ペースト」してください');
  }
});
$('imApply').addEventListener('click', () => {
  const r = previewReply();
  if (!r) return toast('返信を貼り付けてください');
  const agent = $('imAgent').value;
  if (!agent) return toast('返信したAIを選んでください');
  const applied = core.applyUpdate(state, r.update, { agent, taskId: $('imTask').value, body: r.body });
  $('imReply').value = '';
  changed();
  toast(applied.length ? `取り込みました: ${applied.join('、')}` : '取り込む内容がありませんでした');
});

// 成果物
$('outFilter').addEventListener('change', renderOutputs);
$('outCompare').addEventListener('change', renderOutputs);
$('addOutputForm').addEventListener('submit', (e) => {
  e.preventDefault();
  core.addOutput(state, {
    agent: $('aoAgent').value,
    taskId: $('aoTask').value,
    title: $('aoTitle').value.trim(),
    content: $('aoContent').value,
  });
  $('aoTitle').value = '';
  $('aoContent').value = '';
  changed();
});
$('outputs').addEventListener('click', async (e) => {
  const art = e.target.closest('article[data-id]');
  if (!art) return;
  const o = state.outputs.find((x) => x.id === art.dataset.id);
  if (!o) return;
  if (e.target.closest('[data-copy-out]')) {
    try {
      await navigator.clipboard.writeText(o.content);
      toast('コピーしました');
    } catch {
      toast('コピーできませんでした');
    }
  } else if (e.target.closest('[data-del-out]') && confirm('この成果物を削除しますか？')) {
    core.removeItem(state, 'outputs', o.id, me());
    changed();
  }
});

// 文脈
let ctxTimer = null;
function onCtxInput() {
  clearTimeout(ctxTimer);
  ctxTimer = setTimeout(() => {
    const p = { name: $('ctxName').value, goal: $('ctxGoal').value };
    const c = { summary: $('ctxSummary').value, notes: $('ctxNotes').value };
    if (p.name !== state.project.name || p.goal !== state.project.goal) core.setProject(state, p);
    if (c.summary !== state.context.summary || c.notes !== state.context.notes) core.setContext(state, c);
    changed();
  }, 800);
}
['ctxName', 'ctxGoal', 'ctxSummary', 'ctxNotes'].forEach((id) => $(id).addEventListener('input', onCtxInput));

$('addDecisionForm').addEventListener('submit', (e) => {
  e.preventDefault();
  core.addDecision(state, $('newDecision').value, me());
  $('newDecision').value = '';
  changed();
});
$('decisions').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-id]');
  if (li && e.target.closest('[data-del-decision]')) {
    core.removeItem(state, 'decisions', li.dataset.id, me());
    changed();
  }
});
$('addAgentForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('newAgentName').value.trim();
  if (!name) return;
  if (state.agents.some((a) => a.name === name)) return toast('同じ名前のAIがすでにあります');
  const t = core.now();
  state.agents.push({ id: core.newId('a'), name, kind: $('newAgentKind').value, updatedAt: t });
  $('newAgentName').value = '';
  changed();
});
$('agents').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-id]');
  if (li && e.target.closest('[data-del-agent]') && confirm('このAIを一覧から削除しますか？（タスクや成果物は残ります）')) {
    core.removeItem(state, 'agents', li.dataset.id, me());
    changed();
  }
});

// 設定
$('settingsBtn').addEventListener('click', () => {
  $('stOwner').value = settings.owner;
  $('stRepo').value = settings.repo;
  $('stBranch').value = settings.branch;
  $('stDir').value = settings.dir;
  $('stToken').value = settings.token;
  $('stMe').value = settings.me;
  $('stInterval').value = settings.interval;
  $('settingsDialog').showModal();
});
$('settingsDialog').addEventListener('close', () => {
  const action = $('settingsDialog').returnValue;
  if (action === 'save') {
    settings = {
      owner: $('stOwner').value.trim(),
      repo: $('stRepo').value.trim(),
      branch: $('stBranch').value.trim(),
      dir: $('stDir').value.trim() || 'ai-sync',
      token: $('stToken').value.trim(),
      me: $('stMe').value.trim() || '自分',
      interval: Math.max(0, Number($('stInterval').value) || 0),
    };
    lsSet(LS_SETTINGS, settings);
    connect();
  } else if (action === 'local') {
    settings = { ...settings, token: '', me: $('stMe').value.trim() || '自分' };
    lsSet(LS_SETTINGS, settings);
    connect();
    toast('ローカルのみで使います（このブラウザに保存）');
  }
});
$('syncBtn').addEventListener('click', () => sync());

$('exportBtn').addEventListener('click', () => {
  const blob = new Blob([core.serialize(state)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ai-sync-state-${core.now().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    state = core.merge(state, JSON.parse(await file.text()));
    changed();
    toast('読み込んでマージしました');
  } catch (err) {
    toast('読み込めませんでした: ' + err.message);
  }
  e.target.value = '';
});

// ページを閉じる前に未同期なら警告
window.addEventListener('beforeunload', (e) => {
  if (store && dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// 起動
try {
  const tab = sessionStorage.getItem('aisync.tab');
  if (tab) switchTab(tab);
} catch {}
render();
connect();
if (!settings.token && !lsGet(LS_STATE, null)) {
  lsSet(LS_STATE, state);
  setTimeout(() => $('settingsBtn').click(), 300);
}
