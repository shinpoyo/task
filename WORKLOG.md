# 作業履歴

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
