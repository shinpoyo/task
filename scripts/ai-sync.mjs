#!/usr/bin/env node
// AI Sync Hub の CLI（コーディング型AI・人がターミナルから共有ボードを読み書きする）
// 使い方は `node scripts/ai-sync.mjs help`
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../docs/core.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = resolve(ROOT, process.env.AI_SYNC_DIR || 'ai-sync');
const STATE = join(DIR, 'state.json');
const CONTEXT = join(DIR, 'CONTEXT.md');

function load(path = STATE) {
  if (!existsSync(path)) return core.emptyState();
  return core.normalize(JSON.parse(readFileSync(path, 'utf8')));
}
function save(state) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(STATE, core.serialize(state));
  writeFileSync(CONTEXT, core.renderContextMd(state));
}
function readInput(arg) {
  if (!arg || arg === '-') return readFileSync(0, 'utf8');
  return existsSync(arg) ? readFileSync(arg, 'utf8') : arg;
}
function opts(args) {
  const o = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : 'true';
      o[k] = v;
    } else o._.push(a);
  }
  return o;
}
function need(v, msg) {
  if (!v) {
    console.error(`エラー: ${msg}`);
    process.exit(1);
  }
  return v;
}

const HELP = `AI Sync Hub CLI

  node scripts/ai-sync.mjs show                         共有コンテキストを表示（CONTEXT.md を再生成）
  node scripts/ai-sync.mjs list [--status doing]        タスク一覧
  node scripts/ai-sync.mjs add "タイトル" --agent 名前 [--detail ".."] [--assignee 名前]
  node scripts/ai-sync.mjs claim <タスクid> --agent 名前  自分の担当にして「作業中」に
  node scripts/ai-sync.mjs status <タスクid> <todo|doing|review|done> --agent 名前 [--note ".."]
  node scripts/ai-sync.mjs decide "決定事項" --agent 名前
  node scripts/ai-sync.mjs summary "現状まとめ" --agent 名前
  node scripts/ai-sync.mjs log "やったこと" --agent 名前
  node scripts/ai-sync.mjs output <タスクid|-> --agent 名前 --title ".." <ファイル|-(標準入力)|本文>
  node scripts/ai-sync.mjs apply <ファイル|-> --agent 名前 [--task id]   ai-sync ブロック付きの返信を取り込む
  node scripts/ai-sync.mjs prompt --agent 名前 [--task id]               チャットAI用の引き継ぎプロンプトを出力
  node scripts/ai-sync.mjs install-merge-driver         git の自動マージ設定（競合を自動解決）

タスクidは末尾の数文字やタイトルでも指定できます。
書き込み後は git add ai-sync && git commit && git push で他のAIと共有されます。`;

const [cmd = 'help', ...rest] = process.argv.slice(2);
const o = opts(rest);
const agent = o.agent || process.env.AI_SYNC_AGENT || '';

switch (cmd) {
  case 'show': {
    const s = load();
    save(s);
    process.stdout.write(core.renderContextMd(s));
    break;
  }
  case 'list': {
    const s = load();
    for (const t of s.tasks.filter((t) => !o.status || t.status === o.status)) {
      console.log(`${t.id}\t[${core.statusLabel(t.status)}]\t${t.assignee || '-'}\t${t.title}`);
    }
    break;
  }
  case 'add': {
    const s = load();
    const t = core.addTask(s, { title: need(o._[0], 'タイトルを指定してください'), detail: o.detail || '', assignee: o.assignee || '' }, agent);
    save(s);
    console.log(`追加しました: ${t.id} ${t.title}`);
    break;
  }
  case 'claim': {
    const s = load();
    need(agent, '--agent で自分の名前を指定してください');
    const t = core.updateTask(s, need(o._[0], 'タスクidを指定してください'), { status: 'doing', assignee: agent }, agent);
    save(s);
    console.log(`担当しました: ${t.title}`);
    break;
  }
  case 'status': {
    const s = load();
    const t = core.updateTask(s, need(o._[0], 'タスクidを指定してください'), { status: need(o._[1], '状態を指定してください'), note: o.note }, agent);
    save(s);
    console.log(`更新しました: ${t.title} → ${core.statusLabel(t.status)}`);
    break;
  }
  case 'decide': {
    const s = load();
    core.addDecision(s, need(o._[0], '内容を指定してください'), agent);
    save(s);
    console.log('決定事項を追加しました');
    break;
  }
  case 'summary': {
    const s = load();
    core.setContext(s, { summary: readInput(need(o._[0], '内容を指定してください')).trim() }, agent);
    save(s);
    console.log('現状まとめを更新しました');
    break;
  }
  case 'log': {
    const s = load();
    core.addLog(s, agent, need(o._[0], '内容を指定してください'));
    save(s);
    console.log('記録しました');
    break;
  }
  case 'output': {
    const s = load();
    const taskId = o._[0] === '-' ? '' : o._[0];
    const content = readInput(o._[1] ?? '-');
    const out = core.addOutput(s, { taskId, agent, title: o.title || '', content });
    save(s);
    console.log(`成果物を保存しました: ${out.id}`);
    break;
  }
  case 'apply': {
    const s = load();
    const r = core.parseReply(readInput(o._[0] ?? '-'));
    if (r.error) console.error(r.error);
    const applied = core.applyUpdate(s, r.update, { agent: agent || r.update?.agent, taskId: o.task || '', body: r.body });
    save(s);
    console.log(applied.length ? applied.join('\n') : '取り込む内容がありませんでした');
    break;
  }
  case 'prompt': {
    process.stdout.write(core.buildHandoffPrompt(load(), { agent, taskId: o.task || '', extra: o.extra || '' }) + '\n');
    break;
  }
  case 'merge-driver': {
    // git から呼ばれる: %O(共通祖先) %A(自分, ここに結果を書く) %B(相手)
    const [, ours, theirs] = o._;
    const merged = core.merge(load(ours), load(theirs));
    writeFileSync(ours, core.serialize(merged));
    break;
  }
  case 'install-merge-driver': {
    execSync('git config merge.ai-sync.name "AI Sync Hub state merge"', { cwd: ROOT });
    execSync('git config merge.ai-sync.driver "node scripts/ai-sync.mjs merge-driver %O %A %B"', { cwd: ROOT });
    execSync('git config merge.ai-sync-ours.name "keep ours (regenerated later)"', { cwd: ROOT });
    execSync('git config merge.ai-sync-ours.driver true', { cwd: ROOT });
    console.log('設定しました。ai-sync/state.json の競合は自動でマージされます（CONTEXT.md はマージ後に `show` で再生成してください）。');
    break;
  }
  default:
    console.log(HELP);
}
