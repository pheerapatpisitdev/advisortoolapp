#!/usr/bin/env bash
# ละครตัวเส้น's ambience (design "stage", owner 2026-11-29, spec "Sound"): every sound made here by ffmpeg from noise and
# sine waves, so none has a licence. Run once from the repo root; the files are committed into remotion/sounds/
# (prepare copies them to the bundle's public/fx, src/lib/prompt-story/stage/sound.ts names them).
#
#   bash scripts/stage-sounds.sh
#
# The loops wrap without a seam (fix round 1, 2026-11-30): each is rendered a crossfade longer than it plays, and that
# extra tail is faded over its head, so its last sample runs on into its first; no fade at either end. Noise crosses
# with equal power (quarter-sine), the beat loops (the monitor's beep, the clock's tick), whose tail is their head
# again, with a straight line. Their beats come once a second and their slow swells a whole number of times per file,
# so the crossfade lands on the same beat. The two cues (thunder, chime) keep their attack (5 ms in) and fade 0.2 s
# out. Each is mono 44.1 kHz, its peak brought to -3 dBFS, at most 300 KB. The noise is seeded: a second run writes
# the same files.
set -euo pipefail

FFMPEG="${FFMPEG:-$(command -v ffmpeg || echo /opt/homebrew/bin/ffmpeg)}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/remotion/sounds"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
SR=44100

# encode <name> <wav> <kbps> [peak dB]: bring the peak to -3 dBFS (or the peak given: the fire's clicks overshoot in the
# encoder, so it is set lower) and write the mp3
encode() {
  local name="$1" wav="$2" kbps="$3" target="${4:--3}" peak
  peak="$("$FFMPEG" -hide_banner -nostats -i "$wav" -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(-*[0-9.]*\) dB.*/\1/p')"
  "$FFMPEG" -hide_banner -loglevel error -y -i "$wav" -af "volume=$(echo "$target - ($peak)" | bc)dB" \
    -c:a libmp3lame -b:a "${kbps}k" -ac 1 -ar "$SR" -map_metadata -1 -fflags +bitexact -flags:a +bitexact "$OUT/$name.mp3"
  echo "stage-sounds: $name.mp3 (peak was $peak dB)"
}

# loop <name> <seconds> <crossfade s> <qsin|tri> <kbps> <lavfi graph> [peak dB]: render seconds + crossfade, fade the
# extra tail over the head, keep exactly <seconds>
loop() {
  local name="$1" len="$2" x="$3" curve="$4" kbps="$5" graph="$6" target="${7:--3}"
  local raw="$TMP/$name-raw.wav" wav="$TMP/$name.wav"
  local n=$((len * SR)) xn
  xn="$(echo "$x * $SR / 1" | bc)"
  "$FFMPEG" -hide_banner -loglevel error -y -f lavfi -i "$graph" -t "$(echo "$len + $x" | bc)" -ac 1 -ar "$SR" -c:a pcm_f32le "$raw"
  "$FFMPEG" -hide_banner -loglevel error -y -i "$raw" -filter_complex "[0]asplit=3[a][b][c];\
[a]atrim=start_sample=0:end_sample=$xn,asetpts=N/SR/TB,afade=t=in:d=$x:curve=$curve[head];\
[b]atrim=start_sample=$n:end_sample=$((n + xn)),asetpts=N/SR/TB,afade=t=out:d=$x:curve=$curve[tail];\
[head][tail]amix=inputs=2:normalize=0[joined];\
[c]atrim=start_sample=$xn:end_sample=$n,asetpts=N/SR/TB[body];\
[joined][body]concat=n=2:v=0:a=1[out]" -map "[out]" -c:a pcm_f32le "$wav"
  encode "$name" "$wav" "$kbps" "$target"
}

# cue <name> <seconds> <kbps> <lavfi graph>: 5 ms in, 0.2 s out
cue() {
  local name="$1" dur="$2" kbps="$3" graph="$4" wav="$TMP/$1.wav"
  "$FFMPEG" -hide_banner -loglevel error -y -f lavfi -i "$graph" -t "$dur" -ac 1 -ar "$SR" \
    -af "afade=t=in:d=0.005,afade=t=out:st=$(echo "$dur - 0.2" | bc):d=0.2" -c:a pcm_f32le "$wav"
  encode "$name" "$wav" "$kbps"
}

# rain: pink noise in the band of falling drops, 1–6 kHz (the bed under the rain scenes)
loop st-rain 30 2 qsin 64 "anoisesrc=color=pink:seed=11:sample_rate=$SR:amplitude=0.8,highpass=f=1000:poles=2,lowpass=f=6000:poles=2"

# storm: heavier rain, wider and lower, with a low roar under it
loop st-storm 30 2 qsin 64 "anoisesrc=color=pink:seed=23:sample_rate=$SR:amplitude=0.8,highpass=f=400,lowpass=f=8000[r];anoisesrc=color=brown:seed=29:sample_rate=$SR:amplitude=0.8,lowpass=f=250[l];[r][l]amix=inputs=2:weights=1 0.6:normalize=0"

# thunder: a 3 s burst of brown noise, low-passed, a crack then a long decay
cue st-thunder 3 96 "anoisesrc=color=brown:seed=37:sample_rate=$SR:amplitude=1,lowpass=f=320,lowpass=f=320,volume='min(1,t/0.04)*exp(-1.6*t)*(1+0.5*sin(2*PI*2.3*t))':eval=frame"

# hospital monitor: a 1 kHz beep 0.12 s long every second (0.4 s into each), 8 s
loop st-monitor 8 1 tri 64 "sine=f=1000:sample_rate=$SR,volume='if(between(mod(t,1),0.4,0.52),min(1,min(mod(t,1)-0.4,0.52-mod(t,1))/0.005),0)':eval=frame"

# fire: low-passed noise with random crackles on it, 20 s
loop st-fire 20 1.5 qsin 64 "anoisesrc=color=brown:seed=41:sample_rate=$SR:amplitude=0.7,lowpass=f=700[b];aevalsrc='if(lt(random(0),0.0006),(random(1)*2-1),0)':s=$SR,highpass=f=1800,lowpass=f=7000,volume=3[c];[b][c]amix=inputs=2:weights=1 1:normalize=0" -6

# bills flying: high-passed noise in short flutters (two swells that meet every 10 s)
loop st-paper 10 1 qsin 64 "anoisesrc=color=white:seed=43:sample_rate=$SR:amplitude=0.6,highpass=f=3000,lowpass=f=9000,volume='0.08+0.92*pow(max(0,sin(2*PI*0.7*t)*sin(2*PI*1.9*t)),2)':eval=frame"

# wind: band-passed noise with a slow tremolo (4 and 7 swells in 20 s)
loop st-wind 20 2 qsin 64 "anoisesrc=color=pink:seed=47:sample_rate=$SR:amplitude=0.8,bandpass=f=500:width_type=q:w=0.8,volume='0.35+0.4*(0.5+0.5*sin(2*PI*0.2*t))+0.25*(0.5+0.5*sin(2*PI*0.35*t))':eval=frame"

# clock: a short wooden click every second (0.5 s into each), 8 s
loop st-clock 8 1 tri 64 "sine=f=1800:sample_rate=$SR,volume='if(between(mod(t,1),0.5,0.56),min(1,(mod(t,1)-0.5)/0.001)*exp(-(mod(t,1)-0.5)*120),0)':eval=frame"

# chime: two sine partials, a fifth apart, ringing out over 1.5 s
cue st-chime 1.6 96 "aevalsrc='0.6*sin(2*PI*1046.5*t)*exp(-3*t)+0.4*sin(2*PI*1568*t)*exp(-4.2*t)':s=$SR"
