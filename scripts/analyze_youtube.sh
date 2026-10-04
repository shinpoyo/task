#!/usr/bin/env bash
# YouTube動画をClaudeに読ませるための素材（字幕・文字起こし・フレーム画像）を生成する
# 使い方: ./scripts/analyze_youtube.sh <YouTube URL> [フレーム間隔秒(既定30)]
# 必要: yt-dlp, ffmpeg, python3（文字起こしに faster-whisper を自動インストール）
# Bot判定で弾かれる場合: COOKIES_BROWSER=chrome ./scripts/analyze_youtube.sh <URL>
set -euo pipefail

URL="${1:?YouTube URLを指定してください}"
INTERVAL="${2:-30}"
ID=$(yt-dlp --get-id "$URL" ${COOKIES_BROWSER:+--cookies-from-browser "$COOKIES_BROWSER"})
OUT="analysis/$ID"
mkdir -p "$OUT/frames"
COOKIE_OPT=(${COOKIES_BROWSER:+--cookies-from-browser "$COOKIES_BROWSER"})

echo "[1/4] メタデータ取得"
yt-dlp "${COOKIE_OPT[@]}" --skip-download --write-info-json -o "$OUT/video" "$URL"

echo "[2/4] 字幕取得（あれば）"
yt-dlp "${COOKIE_OPT[@]}" --skip-download --write-subs --write-auto-subs \
  --sub-langs "ja,en" --convert-subs srt -o "$OUT/subs" "$URL" || true

echo "[3/4] 動画ダウンロード & フレーム抽出（${INTERVAL}秒ごと）"
yt-dlp "${COOKIE_OPT[@]}" -f "bv*[height<=480]+ba/b[height<=480]" \
  --merge-output-format mp4 -o "$OUT/video.mp4" "$URL"
ffmpeg -loglevel error -y -i "$OUT/video.mp4" -vf "fps=1/${INTERVAL},scale=640:-1" \
  "$OUT/frames/frame_%03d.jpg"
# 一覧性のため4x4のタイル画像も作る
ffmpeg -loglevel error -y -i "$OUT/video.mp4" \
  -vf "fps=1/${INTERVAL},scale=320:-1,tile=4x4" "$OUT/frames/tile_%02d.jpg"

echo "[4/4] 音声文字起こし（字幕が無い場合の代替）"
ffmpeg -loglevel error -y -i "$OUT/video.mp4" -vn -ac 1 -ar 16000 "$OUT/audio.wav"
python3 -m pip install -q faster-whisper
python3 - "$OUT" <<'PY'
import sys
from faster_whisper import WhisperModel
out = sys.argv[1]
model = WhisperModel("small", compute_type="int8")
segments, info = model.transcribe(f"{out}/audio.wav")
with open(f"{out}/transcript.txt", "w") as f:
    for s in segments:
        m, sec = divmod(int(s.start), 60)
        f.write(f"[{m:02d}:{sec:02d}] {s.text.strip()}\n")
print("言語:", info.language)
PY

echo "完了: $OUT"
echo "Claude Code で「$OUT/transcript.txt と $OUT/frames/ を読んで動画を解析して」と依頼してください"
