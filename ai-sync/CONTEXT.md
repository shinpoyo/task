<!-- このファイルは AI Sync Hub が state.json から自動生成します。直接編集しないでください。 -->
# 共有コンテキスト

最終更新: 2026-12-07 05:38 (UTC)

## プロジェクト: AI Sync Hub の導入

**目的**: 複数のAI（チャット型・コーディング型）の作業をタスク・文脈・成果物の単位で同期する

## 現状まとめ

AI Sync Hub（複数AIの作業同期の仕組み）を構築した。次は GitHub Pages で公開し、実際のプロジェクトで使い始める。

## 決定事項
- AI間の共有データは ai-sync/state.json に集約し、GitHubで同期する（Claude Code）
- チャット型AIとは引き継ぎプロンプト＋ai-syncブロックでやり取りする（Claude Code）
- トークンはこのリポジトリ専用・Contents のみ・有効期限付きの Fine-grained token を使う（Claude Code）

## タスク一覧
- [未着手] 共有データを専用の非公開リポジトリに分けるか検討する (id: t_mxbsp7d4l6hiz)
- [未着手] Cloudflare Access で shinpoyo.com/task を自分だけ開けるようにする (id: t_mxcqiwumf1abn / 担当: ぽよのしん)
- [作業中] 最初の本番プロジェクトの目的・現状まとめを書く (id: t_mx0dkdtpbalgk / 担当: ChatGPT)
- [完了] AI Sync Hub を GitHub Pages で公開する (id: t_mx0dkdrorfftv / 担当: 自分)
- [完了] GitHubトークン（Fine-grained）を作成して画面に設定する (id: t_mx0dkdsub8ls9 / 担当: 自分)

## 最近の動き
- 2026-12-07 05:38 [Claude Code] ユーザーの依頼でWeb公開を一時停止（アプリを app/ に移し、docs/ は公開停止中ページのみ）
- 2026-12-07 03:52 [Claude Code] タスク追加: Cloudflare Access で shinpoyo.com/task を自分だけ開けるようにする
- 2026-12-06 12:44 [ぽよのしん] 「最初の本番プロジェクトの目的・現状まとめを書く」を 未着手 → 作業中
- 2026-12-06 12:16 [ぽよのしん] 「GitHubトークン（Fine-grained）を作成して画面に設定する」を 未着手 → 完了
- 2026-12-06 12:14 [Claude Code] Pagesの公開元を /docs に変更。デプロイ成功を確認（公開物はアプリのみ）
- 2026-12-06 12:11 [Claude Code] Pagesが root 公開だったため、_config.yml で docs 以外を非公開にし、トップを docs/ に転送
- 2026-12-06 12:06 [Claude Code] スマホ対応: 貼り付けボタン追加、設定の初期値を入れてトークン入力だけで接続できるように
- 2026-12-06 12:06 [Claude Code] タスク追加: 共有データを専用の非公開リポジトリに分けるか検討する
- 2026-12-06 12:06 [Claude Code] 決定事項: トークンはこのリポジトリ専用・Contents のみ・有効期限付きの Fine-grained token を使う
- 2026-12-06 12:06 [Claude Code] 「AI Sync Hub を GitHub Pages で公開する」を 未着手 → 完了
- 2026-11-28 12:16 [Claude Code] 文脈（現状まとめ）を更新
- 2026-11-28 12:16 [Claude Code] 決定事項: チャット型AIとは引き継ぎプロンプト＋ai-syncブロックでやり取りする
- 2026-11-28 12:16 [Claude Code] 決定事項: AI間の共有データは ai-sync/state.json に集約し、GitHubで同期する
- 2026-11-28 12:16 [Claude Code] タスク追加: 最初の本番プロジェクトの目的・現状まとめを書く
- 2026-11-28 12:16 [Claude Code] タスク追加: GitHubトークン（Fine-grained）を作成して画面に設定する

---

更新方法は `ai-sync/PROTOCOL.md` を参照。
