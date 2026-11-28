// AI Sync Hub — 共通ロジック（ブラウザと Node CLI の両方から使う）
// 依存なしの ES Module。

export const STATUSES = [
  { id: 'todo', label: '未着手' },
  { id: 'doing', label: '作業中' },
  { id: 'review', label: '確認待ち' },
  { id: 'done', label: '完了' },
];
const STATUS_IDS = STATUSES.map((s) => s.id);
const COLLECTIONS = ['agents', 'tasks', 'decisions', 'outputs', 'log'];
const LOG_LIMIT = 300;

export function now() {
  return new Date().toISOString();
}

export function newId(prefix = 'x') {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

export function emptyState() {
  // 初期値は最古の時刻にしておき、リモートに既存データがあれば必ずそちらが勝つようにする
  const t = '1970-01-01T00:00:00.000Z';
  return normalize({
    version: 1,
    project: { name: '新しいプロジェクト', goal: '', updatedAt: t },
    context: { summary: '', notes: '', updatedAt: t },
    agents: [
      { id: 'a_human', name: '自分', kind: 'human', updatedAt: t },
      { id: 'a_chatgpt', name: 'ChatGPT', kind: 'chat', updatedAt: t },
      { id: 'a_claude', name: 'Claude', kind: 'chat', updatedAt: t },
      { id: 'a_gemini', name: 'Gemini', kind: 'chat', updatedAt: t },
      { id: 'a_claudecode', name: 'Claude Code', kind: 'coding', updatedAt: t },
      { id: 'a_codex', name: 'Codex', kind: 'coding', updatedAt: t },
    ],
    tasks: [],
    decisions: [],
    outputs: [],
    log: [],
    deleted: {},
  });
}

/** 欠けているフィールドを補い、形をそろえる */
export function normalize(s) {
  s = s && typeof s === 'object' ? s : {};
  const t = '1970-01-01T00:00:00.000Z';
  const out = {
    version: 1,
    project: { name: '', goal: '', updatedAt: t, ...(s.project || {}) },
    context: { summary: '', notes: '', updatedAt: t, ...(s.context || {}) },
    deleted: { ...(s.deleted || {}) },
  };
  for (const c of COLLECTIONS) {
    out[c] = Array.isArray(s[c]) ? s[c].filter((x) => x && x.id).map((x) => ({ ...x })) : [];
    for (const x of out[c]) x.updatedAt = x.updatedAt || x.createdAt || x.ts || t;
  }
  for (const task of out.tasks) {
    if (!STATUS_IDS.includes(task.status)) task.status = 'todo';
  }
  return out;
}

function later(a, b) {
  return (a?.updatedAt || '') >= (b?.updatedAt || '') ? a : b;
}

/**
 * 2つの状態をマージする（項目ごとに updatedAt が新しい方を採用）。
 * 複数のAI・端末が同時に書き込んでも、別々の項目の変更は両方残る。
 */
export function merge(a, b) {
  a = normalize(a);
  b = normalize(b);
  const out = {
    version: 1,
    project: { ...later(a.project, b.project) },
    context: { ...later(a.context, b.context) },
    deleted: { ...a.deleted },
  };
  for (const [id, ts] of Object.entries(b.deleted)) {
    if (!out.deleted[id] || out.deleted[id] < ts) out.deleted[id] = ts;
  }
  for (const c of COLLECTIONS) {
    const map = new Map();
    for (const x of [...a[c], ...b[c]]) {
      const prev = map.get(x.id);
      map.set(x.id, prev ? { ...later(prev, x) } : { ...x });
    }
    out[c] = [...map.values()].filter((x) => !(out.deleted[x.id] && out.deleted[x.id] >= x.updatedAt));
  }
  out.log.sort((x, y) => (x.ts || '').localeCompare(y.ts || ''));
  if (out.log.length > LOG_LIMIT) out.log = out.log.slice(-LOG_LIMIT);
  out.tasks.sort((x, y) => (x.createdAt || '').localeCompare(y.createdAt || ''));
  out.outputs.sort((x, y) => (x.createdAt || '').localeCompare(y.createdAt || ''));
  out.decisions.sort((x, y) => (x.createdAt || '').localeCompare(y.createdAt || ''));
  return out;
}

// ---------- 変更操作（すべて state を直接書き換え、updatedAt を更新） ----------

export function addLog(state, agent, message) {
  const t = now();
  state.log.push({ id: newId('l'), ts: t, agent: agent || '', message, updatedAt: t });
  if (state.log.length > LOG_LIMIT) state.log = state.log.slice(-LOG_LIMIT);
}

export function findTask(state, ref) {
  if (!ref) return null;
  const r = String(ref).trim();
  return (
    state.tasks.find((t) => t.id === r) ||
    state.tasks.find((t) => t.id.endsWith(r)) ||
    state.tasks.find((t) => t.title === r) ||
    null
  );
}

export function addTask(state, { title, detail = '', assignee = '', status = 'todo' }, by = '') {
  const t = now();
  const task = {
    id: newId('t'),
    title: String(title).trim(),
    detail,
    assignee,
    status: STATUS_IDS.includes(status) ? status : 'todo',
    createdAt: t,
    updatedAt: t,
    by,
  };
  state.tasks.push(task);
  addLog(state, by, `タスク追加: ${task.title}`);
  return task;
}

export function updateTask(state, id, patch, by = '') {
  const task = findTask(state, id);
  if (!task) throw new Error(`タスクが見つかりません: ${id}`);
  const before = { ...task };
  for (const k of ['title', 'detail', 'assignee', 'status', 'note']) {
    if (patch[k] !== undefined) task[k] = patch[k];
  }
  if (!STATUS_IDS.includes(task.status)) task.status = before.status;
  task.updatedAt = now();
  if (before.status !== task.status) {
    addLog(state, by, `「${task.title}」を ${statusLabel(before.status)} → ${statusLabel(task.status)}`);
  } else if (before.assignee !== task.assignee) {
    addLog(state, by, `「${task.title}」の担当を ${task.assignee || 'なし'} に変更`);
  }
  return task;
}

export function removeItem(state, collection, id, by = '') {
  const list = state[collection];
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const [item] = list.splice(idx, 1);
  state.deleted[id] = now();
  if (collection === 'tasks') addLog(state, by, `タスク削除: ${item.title}`);
}

export function addDecision(state, text, by = '') {
  const t = now();
  const d = { id: newId('d'), text: String(text).trim(), by, createdAt: t, updatedAt: t };
  state.decisions.push(d);
  addLog(state, by, `決定事項: ${d.text}`);
  return d;
}

export function addOutput(state, { taskId = '', agent = '', title = '', content = '' }) {
  const t = now();
  const task = findTask(state, taskId);
  const o = {
    id: newId('o'),
    taskId: task ? task.id : '',
    agent,
    title: title || (task ? task.title : '成果物'),
    content,
    createdAt: t,
    updatedAt: t,
  };
  state.outputs.push(o);
  addLog(state, agent, `成果物を追加: ${o.title}`);
  return o;
}

export function setContext(state, patch, by = '') {
  Object.assign(state.context, patch, { updatedAt: now() });
  if (by) addLog(state, by, '文脈（現状まとめ）を更新');
}

export function setProject(state, patch) {
  Object.assign(state.project, patch, { updatedAt: now() });
}

export function statusLabel(id) {
  return STATUSES.find((s) => s.id === id)?.label || id;
}

// ---------- AI からの返信（ai-sync ブロック）を取り込む ----------

/** 返信本文から ```ai-sync ... ``` の JSON を取り出す */
export function parseReply(text) {
  const src = String(text || '');
  const re = /```\s*ai-sync\s*\n([\s\S]*?)```/i;
  const m = src.match(re);
  if (!m) return { body: src.trim(), update: null, error: null };
  const body = src.replace(re, '').trim();
  try {
    return { body, update: JSON.parse(m[1]), error: null };
  } catch (e) {
    return { body, update: null, error: `ai-sync ブロックの JSON が読めません: ${e.message}` };
  }
}

/**
 * ai-sync 更新を適用する。
 * update = { agent, summary, tasks:[{id,status,note}], newTasks:[{title,detail,assignee}], decisions:[".."], log:"..", output:{taskId,title,content} }
 */
export function applyUpdate(state, update, { agent = '', taskId = '', body = '' } = {}) {
  const u = update || {};
  const who = agent || u.agent || '';
  const applied = [];
  if (Array.isArray(u.tasks)) {
    for (const p of u.tasks) {
      const task = findTask(state, p.id || p.title);
      if (!task) continue;
      updateTask(state, task.id, { status: p.status, note: p.note, assignee: p.assignee }, who);
      applied.push(`タスク更新: ${task.title}`);
    }
  }
  if (Array.isArray(u.newTasks)) {
    for (const n of u.newTasks) {
      if (!n || !n.title) continue;
      addTask(state, { title: n.title, detail: n.detail || '', assignee: n.assignee || '' }, who);
      applied.push(`タスク追加: ${n.title}`);
    }
  }
  if (Array.isArray(u.decisions)) {
    for (const d of u.decisions) {
      if (!d) continue;
      addDecision(state, typeof d === 'string' ? d : d.text, who);
      applied.push(`決定事項: ${typeof d === 'string' ? d : d.text}`);
    }
  }
  if (u.summary) {
    setContext(state, { summary: String(u.summary) }, who);
    applied.push('現状まとめを更新');
  }
  if (u.log) {
    addLog(state, who, String(u.log));
    applied.push('履歴に記録');
  }
  const out = u.output || (body ? { content: body } : null);
  if (out && (out.content || '').trim()) {
    addOutput(state, {
      taskId: out.taskId || taskId,
      agent: who,
      title: out.title || '',
      content: out.content,
    });
    applied.push('成果物を保存');
  }
  return applied;
}

// ---------- 引き継ぎプロンプト / CONTEXT.md の生成 ----------

function clip(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n) + '…（省略）' : s;
}

function taskLine(t) {
  const who = t.assignee ? ` / 担当: ${t.assignee}` : '';
  return `- [${statusLabel(t.status)}] ${t.title} (id: ${t.id}${who})`;
}

function contextSections(state) {
  const s = normalize(state);
  const lines = [];
  lines.push(`## プロジェクト: ${s.project.name || '(名称未設定)'}`);
  if (s.project.goal) lines.push('', `**目的**: ${s.project.goal}`);
  lines.push('', '## 現状まとめ', '', s.context.summary || '(まだありません)');
  if (s.context.notes) lines.push('', '## 前提・メモ', '', s.context.notes);
  lines.push('', '## 決定事項');
  lines.push(s.decisions.length ? s.decisions.map((d) => `- ${d.text}${d.by ? `（${d.by}）` : ''}`).join('\n') : '- (なし)');
  lines.push('', '## タスク一覧');
  for (const st of STATUSES) {
    const ts = s.tasks.filter((t) => t.status === st.id);
    if (!ts.length) continue;
    lines.push(...ts.map(taskLine));
  }
  if (!s.tasks.length) lines.push('- (なし)');
  return lines;
}

export const REPLY_FORMAT = [
  '```ai-sync',
  '{',
  '  "tasks": [{ "id": "タスクid", "status": "todo|doing|review|done", "note": "一言メモ" }],',
  '  "newTasks": [{ "title": "新しく必要になったタスク", "detail": "" }],',
  '  "decisions": ["今回決まったこと"],',
  '  "summary": "プロジェクト全体の現状まとめ（更新が必要な時だけ）"',
  '}',
  '```',
].join('\n');

/** チャット型AIに貼り付ける引き継ぎプロンプト */
export function buildHandoffPrompt(state, { agent = '', taskId = '', extra = '' } = {}) {
  const s = normalize(state);
  const task = findTask(s, taskId);
  const lines = [];
  lines.push(`あなた（${agent || 'AI'}）は、複数のAIで分担して進めているプロジェクトに参加しています。`);
  lines.push('以下の共有コンテキストを前提に作業してください。', '', '---', '');
  lines.push(...contextSections(s));
  if (task) {
    lines.push('', '---', '', '## あなたへの依頼', '', `**タスク**: ${task.title} (id: ${task.id})`);
    if (task.detail) lines.push('', task.detail);
    if (task.note) lines.push('', `メモ: ${task.note}`);
    const outs = s.outputs.filter((o) => o.taskId === task.id).slice(-3);
    if (outs.length) {
      lines.push('', '### このタスクに関する他のAIの成果（抜粋）');
      for (const o of outs) lines.push('', `#### ${o.agent || '不明'}: ${o.title}`, '', clip(o.content, 1500));
    }
  }
  if (extra) lines.push('', '## 追加の指示', '', extra);
  lines.push(
    '',
    '---',
    '',
    '## 返信のルール',
    '',
    '1. まず普通に回答・成果物を書いてください。',
    '2. 回答の最後に、共有ボードを更新するための次のブロックを必ず付けてください（不要な項目は省略可）。',
    '',
    REPLY_FORMAT,
  );
  return lines.join('\n');
}

/** リポジトリに置く CONTEXT.md（コーディング型AIが読む） */
export function renderContextMd(state) {
  const s = normalize(state);
  const lines = [
    '<!-- このファイルは AI Sync Hub が state.json から自動生成します。直接編集しないでください。 -->',
    '# 共有コンテキスト',
    '',
    `最終更新: ${latestUpdate(s)}`,
    '',
    ...contextSections(s),
  ];
  const recent = s.outputs.slice(-5).reverse();
  if (recent.length) {
    lines.push('', '## 最近の成果物');
    for (const o of recent) {
      const t = s.tasks.find((x) => x.id === o.taskId);
      lines.push(`- ${o.agent || '不明'}: ${o.title}${t ? `（タスク: ${t.title}）` : ''} — id: ${o.id}`);
    }
  }
  const log = s.log.slice(-15).reverse();
  if (log.length) {
    lines.push('', '## 最近の動き');
    for (const l of log) lines.push(`- ${l.ts.slice(0, 16).replace('T', ' ')} ${l.agent ? `[${l.agent}] ` : ''}${l.message}`);
  }
  lines.push('', '---', '', '更新方法は `ai-sync/PROTOCOL.md` を参照。', '');
  return lines.join('\n');
}

export function latestUpdate(s) {
  let max = '';
  const all = [s.project, s.context, ...COLLECTIONS.flatMap((c) => s[c])];
  for (const x of all) if (x && x.updatedAt > max) max = x.updatedAt;
  return max ? max.slice(0, 16).replace('T', ' ') + ' (UTC)' : '-';
}

export function serialize(state) {
  return JSON.stringify(normalize(state), null, 2) + '\n';
}
