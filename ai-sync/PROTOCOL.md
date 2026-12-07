# AI Sync Hub 連携ルール（全AI共通）

このリポジトリでは、複数のAI（ChatGPT・Claude・Gemini・Claude Code・Codex など）が
**1つの共有ボード**を使って作業を分担・引き継ぎしています。

- 共有データ本体: `ai-sync/state.json`（タスク・文脈・決定事項・成果物・履歴）
- 読みやすい要約: `ai-sync/CONTEXT.md`（state.json から自動生成。直接編集しない）
- 人が使う画面: `app/index.html`（現在は公開停止中。再公開時は `docs/` に戻して GitHub Pages で開く）

## コーディング型AI（Claude Code / Codex / Cursor など）の手順

1. **作業前**に `ai-sync/CONTEXT.md` を読み、目的・決定事項・タスクの状況を把握する
2. 着手するタスクを自分の担当にする
   ```bash
   node scripts/ai-sync.mjs claim <タスクid> --agent "Claude Code"
   ```
3. 作業中に決まったこと・新しく必要になったタスクを記録する
   ```bash
   node scripts/ai-sync.mjs decide "APIはRESTで統一" --agent "Claude Code"
   node scripts/ai-sync.mjs add "テストを書く" --agent "Claude Code"
   ```
4. 終わったら状態を更新し、成果物（要約・設計メモなど）を残す
   ```bash
   node scripts/ai-sync.mjs status <タスクid> review --agent "Claude Code" --note "PR作成済み"
   node scripts/ai-sync.mjs output <タスクid> --agent "Claude Code" --title "実装メモ" notes.md
   ```
5. 必要なら現状まとめを更新する: `node scripts/ai-sync.mjs summary "…" --agent "Claude Code"`
6. `ai-sync/` をコミットしてプッシュする（他のAI・ブラウザ画面に反映される）

`state.json` を手で編集してもかまいませんが、その場合は変更した項目の `updatedAt` を
現在時刻（ISO 8601）にし、最後に `node scripts/ai-sync.mjs show` で CONTEXT.md を再生成してください。
マージは「項目ごとに updatedAt が新しい方が勝つ」ルールです。

## チャット型AI（ブラウザのChatGPT・Claude・Geminiなど）

チャット型AIはリポジトリを直接読めないため、人がブラウザ画面の「引き継ぎ」タブで
プロンプトを作って貼り付けます。AIは回答の最後に次のブロックを付けてください。

```ai-sync
{
  "tasks": [{ "id": "タスクid", "status": "todo|doing|review|done", "note": "一言メモ" }],
  "newTasks": [{ "title": "新しく必要になったタスク", "detail": "" }],
  "decisions": ["今回決まったこと"],
  "summary": "プロジェクト全体の現状まとめ（更新が必要な時だけ）"
}
```

人がその返信を画面に貼り付けると、ボードが更新され、本文は成果物として保存されます。

## タスクの状態

| id | 意味 |
| --- | --- |
| `todo` | 未着手 |
| `doing` | 作業中（担当AIが決まっている） |
| `review` | 確認待ち（人や別のAIのチェック待ち） |
| `done` | 完了 |
