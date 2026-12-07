# 作業履歴

## 2026-12-07 Web公開を一時停止

### 依頼
Cloudflare Access を設定するまで、とりあえず誰もページに入れないようにしてほしい。

### 実施内容
1. GitHub Pages の公開停止を API で試した → この環境からは許可されておらず不可
2. 代わりに、公開されている `docs/` からアプリを外した
   - アプリ本体を `app/` に移動（`git mv docs app`）
   - `docs/index.html` は「このページは現在公開していません」だけのページにした（検索エンジンにも載せない設定）
   - `_config.yml` の除外に `app` を追加（公開元が root に戻っても app は公開されない）
   - CLI（`scripts/ai-sync.mjs`）の読み込み先を `app/core.js` に変更
3. README・PROTOCOL の記述を更新

### 再公開するとき
`app/` の中身を `docs/` に戻してプッシュする（Cloudflare Access の設定が終わってから）

## 2026-12-07 ページを自分だけが開けるようにする方法の検討

- 前提: データは非公開リポジトリにあり他人は読めない。誰でも開けるのは空の画面だけ
- 選んだ方法: Cloudflare Access（自分のメール宛てのワンタイムコードでログインした人だけが開ける）
- スマホでの設定手順をユーザーに案内。共有ボードに設定タスクを追加
- 未確認: shinpoyo.com のDNSが Cloudflare で管理されているか（この環境からは確認できなかった）

## 2026-12-06 Pages の公開元を /docs に変更

- ユーザーが Pages の公開元を「/ (root)」から「/docs」に変更
- デプロイ（run 47648018219）は成功。公開物のサイズは約30KBで、root公開だった時（約48KB）より小さく、アプリのファイルだけが公開されていると判断
- アプリの URL は https://shinpoyo.com/task/ （`/task/docs/` は使わなくなった）

## 2026-12-06 公開ページにアプリではなく README が出る問題を修正

### 状況
スマホで https://shinpoyo.com/task/ を開くと README が表示され、設定ボタンが無かった。

### 原因
Pages の公開元が「/ (root)」になっていた。この状態ではリポジトリ全体（`ai-sync/state.json`・作業履歴・解析結果など）がWebに公開される。

### 対応
1. `_config.yml` を追加し、`docs/` 以外（ai-sync・analysis・scripts・README など）を公開対象から外した
2. トップに `index.html` を置き、`docs/`（アプリ）へ自動転送するようにした
3. 公開元を `/docs` に切り替える手順をユーザーに案内（切り替えれば上記1・2は不要になるが、残しても問題ない）

### メモ
- それまで公開されていた内容は初期データと作業履歴のみ。トークンやパスワードは含まれていない

## 2026-12-06 スマホだけで使えるように調整

### 依頼
操作はスマホしかできない。

### 実施内容
1. iPhone 13 の画面サイズで動作確認（ボード・タップで列移動・引き継ぎ・設定）。横スクロールなし
2. 「クリップボードから貼り付け」ボタンを追加（AIの返信を長押しせずに貼れる）
3. 設定の初期値にオーナー `shinpoyo`・リポジトリ `task`・ブランチを入れ、トークンを貼るだけで接続できるようにした

## 2026-12-06 GitHub Pages の公開確認とセキュリティ確認

### 依頼
Pages を有効にしたので確認してほしい。セキュリティに問題がないかも知りたい。

### 実施内容
1. 公開状況の確認
   - デプロイ（`pages build and deployment`）は最新コミットで成功していた
   - `shinpoyo.github.io/task/` は独自ドメイン `https://shinpoyo.com/task/` に転送されていた
   - この環境から `shinpoyo.com` に接続する許可は得られなかったため、公開ページそのものの表示は未確認
2. セキュリティ確認と対策
   - XSS: 画面に出すデータはすべてエスケープ済み。悪意のある文字列を全項目に入れて試し、スクリプトが動かないことを確認
   - 追加: Content-Security-Policy（自サイトのスクリプトと api.github.com への通信だけを許可）、リファラーを送らない設定
   - 追加: 他サイトに iframe で埋め込まれたら動かさない（クリックジャッキング対策）
   - 追加: AIの返信を取り込む前に、何が変わるか（タスク・決定事項・現状まとめ）を具体的に表示
3. 共有ボードを更新（Pages公開タスクを完了、トークン方針を決定事項に、データ分離の検討タスクを追加）

### 次の作業
- ブラウザで https://shinpoyo.com/task/ を開いて表示を確認する
- データ専用リポジトリへの分離を検討する

## 2026-11-28 複数AIの作業を同期する仕組み（AI Sync Hub）を作成

### 依頼
様々なAIを同時に使っているので、作業をそれぞれで同期できる仕組みを作りたい。Webブラウザで動くと良い。

### 確認した要件
- 対象AI: チャット型（ChatGPT・Claude・Gemini）とコーディング型（Claude Code・Codex など）の両方
- 同期したいもの: タスクの共有・分担、文脈の引き継ぎ、成果物の集約（すべて）
- 保存先: GitHub リポジトリ

### 実施内容
1. 共通ロジック `docs/core.js` を作成（データ形式・項目単位のマージ・引き継ぎプロンプト生成・`ai-sync` ブロックの解析・CONTEXT.md 生成）。ブラウザと Node CLI で共用
2. ブラウザ画面 `docs/index.html` / `app.js` / `style.css` を作成（ボード・引き継ぎ・成果物・文脈・履歴の5タブ、ダークモード・スマホ対応）
3. `docs/github.js`: GitHub API（Git Data API）で `state.json` と `CONTEXT.md` を1コミットで書き込む。先に別の更新があれば取り直してマージし再試行
4. CLI `scripts/ai-sync.mjs` を作成（claim / status / add / decide / output / apply / prompt など）。git のマージドライバーも用意
5. AI向けの指示: `AGENTS.md`、`CLAUDE.md`、`.github/copilot-instructions.md`、`ai-sync/PROTOCOL.md`
6. 初期データ `ai-sync/state.json` を作成（導入タスク3件・決定事項2件）
7. 動作確認（Playwright + GitHub API のモック）
   - 接続 → 取得 → タスク追加 → 自動保存の途中で別AIの書き込みを挟んでも、両方のタスクが残ることを確認
   - 引き継ぎプロンプト生成 → 返信取り込みで、状態更新・新規タスク・決定事項・成果物が反映されることを確認
   - スマホ幅（390px）で横スクロールが出ないことを確認
   - 別ブランチで `state.json` を変更して git merge → マージドライバーで自動マージされることを確認
8. 修正: 新しいブラウザの初期データがリモートのプロジェクト名を上書きしていた → 初期データの時刻を最古にして解消

### 次の作業
- GitHub Pages を有効にする（Settings → Pages → `/docs`）
- Fine-grained トークンを作成して画面に設定する
- 実際の GitHub API との接続は未確認（トークンが必要なため）。初回接続時に動作を確認する

## 2026-10-04 YouTube動画の解析（tI_RF6_mmW8）

### 依頼
yt-dlp、ffmpeg、Whisper などの外部ツールを使って、YouTube動画 https://youtu.be/tI_RF6_mmW8 を解析する。

### 実施内容
1. 環境確認: ffmpeg と python3 は入っていた。yt-dlp と whisper は入っていなかった
2. `pip install yt-dlp`（2026.08.19）をインストール
3. yt-dlp で取得を試した → **失敗**
   - web / android / ios / tv / mweb の各クライアントと、JSランタイム（node）指定も試した
   - HTTP 429 や「Sign in to confirm you're not a bot」が返った（クラウドIPがBot判定でブロックされている）
4. 代わりの手段で取得
   - oEmbed API → タイトルとチャンネル名を取得できた
   - `i.ytimg.com` のサムネイル（maxresdefault と 1/2/3.jpg）→ 取得できた。ffmpeg でつなげて画像解析した
   - timedtext API → 中身は空だった
5. 解析結果を `analysis/tI_RF6_mmW8.md` にまとめた
6. 手元で完全な解析（文字起こしと一定間隔のフレーム抽出）をするためのスクリプト `scripts/analyze_youtube.sh` を作った

### 結果
- 動画の内容: 段ボールでオプティマスプライムのコスチュームを作るDIYシリーズの第3回（全4回）
- 音声の文字起こし: クラウド環境からはできなかった。手元のPCでスクリプトを実行すれば可能

### 次の作業
- 手元のPCで `scripts/analyze_youtube.sh` を実行し、生成した transcript とフレーム画像で再解析する
