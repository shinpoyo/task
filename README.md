# task

YouTube動画をClaudeで解析するためのツールと解析結果。

## 構成

- `scripts/analyze_youtube.sh` — yt-dlp と ffmpeg で字幕・フレーム画像・音声を取得し、faster-whisper で文字起こしする
- `analysis/` — 動画ごとの解析結果
- `WORKLOG.md` — 作業履歴

## 使い方（手元のPC）

```bash
# 事前に yt-dlp, ffmpeg, python3 をインストール
./scripts/analyze_youtube.sh "https://youtu.be/tI_RF6_mmW8" 30
# Bot判定で弾かれたらブラウザのCookieを使う
COOKIES_BROWSER=chrome ./scripts/analyze_youtube.sh "https://youtu.be/tI_RF6_mmW8"
```

生成された `analysis/<動画ID>/transcript.txt` と `frames/` を Claude Code に読ませて解析を依頼します。
