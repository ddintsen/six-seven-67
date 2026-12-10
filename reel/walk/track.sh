#!/usr/bin/env bash
# Fits a ready-made piece of music to the film: a lead-in, the film's length, fades, one level.
#   bash reel/walk/track.sh <track> <out.wav> <seconds> [lead=0] [fade_out=3.2] [lufs=-16] [filter]
# An optional last argument is an ffmpeg audio filter applied to the piece first (a shelf, for one that is too bright).
# The level is one fixed gain to the target loudness (EBU R 128, integrated), with a ceiling at
# -1.5 dB for the rare peak; nothing is compressed, so the piece keeps its own dynamics.
set -euo pipefail
src=$1; out=$2; len=$3; lead=${4:-0}; fade=${5:-3.2}; target=${6:--16}; extra=${7:-}
cut="${out%.wav}.cut.wav"
lead_ms=$(awk -v s="$lead" 'BEGIN{printf "%d", s * 1000}')
fade_at=$(awk -v l="$len" -v f="$fade" 'BEGIN{printf "%.3f", l - f}')
ffmpeg -y -loglevel error -i "$src" -af "${extra:+$extra,}adelay=${lead_ms}:all=1,atrim=0:${len},afade=t=in:d=0.3,afade=t=out:st=${fade_at}:d=${fade}" \
  -ar 48000 -ac 2 -c:a pcm_s24le "$cut"
measured=$(ffmpeg -hide_banner -nostats -i "$cut" -af ebur128 -f null - 2>&1 | awk '/^ *I:/{v=$2} END{print v}')
gain=$(awk -v t="$target" -v i="$measured" 'BEGIN{printf "%.2f", t - i}')
ffmpeg -y -loglevel error -i "$cut" -af "volume=${gain}dB,alimiter=limit=0.84:level=false" -ar 48000 -c:a pcm_s24le "$out"
rm -f "$cut"
ffmpeg -hide_banner -nostats -i "$out" -af ebur128=peak=true -f null - 2>&1 |
  awk -v g="$gain" '/^ *I:/{i=$2} /^ *LRA:/{r=$2} /^ *Peak:/{p=$2} END{printf "music: %s LUFS integrated, range %s LU, true peak %s dBFS (gain %s dB)\n", i, r, p, g}'
