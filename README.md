# task

## AI Sync Hub（複数AIの作業同期）

ChatGPT・Claude・Gemini などのチャット型AIと、Claude Code・Codex などのコーディング型AIを
同時に使うときに、**タスクの分担・文脈の引き継ぎ・成果物の集約**を1か所で同期する仕組みです。
データは GitHub リポジトリの `ai-sync/state.json` に保存され、ブラウザ画面・CLI・各AIが同じデータを読み書きします。

```
 ブラウザ画面 (app/)   ──GitHub API──┐
                                      ├─▶ ai-sync/state.json ─自動生成─▶ ai-sync/CONTEXT.md
 コーディング型AI ──CLI + git push──┘                                     ▲ AIが作業前に読む
 チャット型AI ⇄ 人がコピペ（引き継ぎプロンプト / ai-syncブロック付き返信）
```

### 画面でできること
- **ボード**: 未着手 / 作業中 / 確認待ち / 完了 のカンバン。担当AIを割り当て、ドラッグや ◀▶ で移動
- **引き継ぎ**: 共有コンテキスト＋依頼内容をまとめたプロンプトを生成 → チャットAIに貼る。返信を貼り戻すと、末尾の `ai-sync` ブロックからタスク状態・決定事項を自動更新し、本文は成果物として保存
- **成果物**: AIごとの出力を集約。タスクで絞り込んで横並び比較
- **文脈**: 目的・現状まとめ・前提・決定事項・参加AIの管理
- **履歴**: 誰（どのAI）が何をしたか
- 他の端末やAIが書き込んだ内容は自動で取り込み（既定30秒ごと）。同時に書き込んでも項目単位でマージ

### 使い始める
1. GitHub の Settings → Pages で「Deploy from a branch」→ ブランチを選び、フォルダを `/docs` にして公開
   （※2026-12-07 現在、公開を停止中。アプリ本体は `app/` にあり、`docs/` には「公開停止中」ページだけを置いている。再公開するときは `app/` の中身を `docs/` に戻す）
2. GitHub の Settings → Developer settings → Fine-grained tokens でトークンを作成
   - Repository access: このリポジトリだけ / Permissions: **Contents: Read and write**
3. 画面の「設定」にオーナー・リポジトリ・トークンを入れて「保存して接続」
   - トークンはそのブラウザの localStorage にだけ保存されます。共用PCでは使わないでください

### コーディング型AIから使う
`AGENTS.md`（Codex・Cursor など）、`CLAUDE.md`（Claude Code）、`.github/copilot-instructions.md`（Copilot）で、
作業前に `ai-sync/CONTEXT.md` を読み、CLI で記録するよう指示しています。詳細は `ai-sync/PROTOCOL.md`。

```bash
node scripts/ai-sync.mjs help
```

```bash
node scripts/ai-sync.mjs claim <タスクid> --agent "Claude Code"
```

```bash
node scripts/ai-sync.mjs install-merge-driver
```

最後のコマンドを各クローンで一度実行すると、ブランチ間で `state.json` が競合しても自動マージされます。

---

## YouTube動画解析

YouTube動画をClaudeで解析するためのツールと解析結果。

### 構成

- `scripts/analyze_youtube.sh` — yt-dlp と ffmpeg で字幕・フレーム画像・音声を取得し、faster-whisper で文字起こしする
- `analysis/` — 動画ごとの解析結果
- `WORKLOG.md` — 作業履歴

### 使い方（手元のPC）

```bash
# 事前に yt-dlp, ffmpeg, python3 をインストール
./scripts/analyze_youtube.sh "https://youtu.be/tI_RF6_mmW8" 30
# Bot判定で弾かれたらブラウザのCookieを使う
COOKIES_BROWSER=chrome ./scripts/analyze_youtube.sh "https://youtu.be/tI_RF6_mmW8"
```

生成された `analysis/<動画ID>/transcript.txt` と `frames/` を Claude Code に読ませて解析を依頼します。
