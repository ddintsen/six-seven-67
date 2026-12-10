#!/usr/bin/env bash
# Builds the walkthrough film. Needs the dev server (npm run dev) on port 6767.
#   bash reel/walk/build.sh all            record, type, sound, mux
#   bash reel/walk/build.sh record|type|sound|mux|poster
# Layers go to reel/walk/out/ (ignored by git); the film to previews/reel/.
# On Windows: REEL_BROWSER=chrome PYTHON=python WALK_RESULTS=<a folder> REEL_MUSIC=<the track> bash reel/walk/build.sh all
# The music is a ready-made piece, not a generated score: "Summer Day" by Kevin MacLeod (incompetech.com),
# Creative Commons Attribution 4.0 (the credit is reel/walk/MUSIC.txt). Download
# https://incompetech.com/music/royalty-free/mp3-royaltyfree/Summer%20Day.mp3 and pass the file as REEL_MUSIC.
# Pick the games first: node --experimental-strip-types reel/walk/pick.ts
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT=reel/walk/out
FILM=previews/reel/67-walkthrough.mp4
export REEL_URL=http://127.0.0.1:6767/reel/walk/index.html
mkdir -p "$OUT" previews/reel

record() { WALK_OUT="$OUT" npx playwright test -c reel/walk/pw.config.ts; }
type_layer() {
  node reel/render.mjs cues --out reel/walk/cues.json
  node reel/render.mjs video --layer type --out "$OUT/type.mov"
}
# The piece runs at 60 beats a minute with its beats on whole seconds, so the film's cuts fall on beats.
sound() {
  : "${REEL_MUSIC:?set REEL_MUSIC to the Summer Day MP3 (reel/walk/README.md says where to get it)}"
  bash reel/walk/track.sh "$REEL_MUSIC" "$OUT/score.wav" 52 0 3.2 -16
}
mux() {
  # The film's ground, the recorded interface in its window, the type layer on top.
  ffmpeg -y -loglevel error -i "$OUT/screen.mp4" -i "$OUT/type.mov" -i "$OUT/score.wav" -filter_complex \
    "color=c=0x141A18:s=1920x1080:r=30:d=52[bg];[bg][0:v]overlay=600:48:eof_action=pass[a];[a][1:v]overlay=0:0:format=auto,format=yuv420p[v]" \
    -map '[v]' -map 2:a -c:v libx264 -preset slow -crf 16 -c:a aac -b:a 192k -movflags +faststart \
    -metadata title="67: a 52-second walkthrough" -metadata comment="$(cat reel/walk/MUSIC.txt)" -t 52 "$FILM"
  ffprobe -v error -show_entries format=duration,size -of compact "$FILM"
}
poster() { ffmpeg -y -loglevel error -ss 1.6 -i "$FILM" -frames:v 1 previews/reel/67-walkthrough-poster.png; }

case "${1:-all}" in
  record) record ;; type) type_layer ;; sound) sound ;; mux) mux ;; poster) poster ;;
  all) record; type_layer; sound; mux; poster ;;
esac
