#!/usr/bin/env bash
# The Remotion job for the drawing the code names, made before that code reaches main (Remotion move phase 0,
# owner chose ก ก ก ก, 2026-10-19). The app starts `remotion-<REMOTION_DRAWING>` (src/lib/quote-video/remotion.ts),
# so each drawing has a job of its own: the app as deployed and the job it starts always agree, and no
# image has to wait for Vercel. Run by .githooks/pre-push on a push to main; by hand: remotion/cloudrun/ship.sh
#
# When the job is there already it ends at once. Otherwise (5–10 minutes):
#   1. the prepare step (both runs: the four themes, then iHealthy's languages) and the bundle
#   2. the image, :drawing-<fingerprint> (skipped when a stopped run built it already)
#   3. smoke renders of it on the trial job remotion-port (a paper วิดีโอนำเสนอ, กองกลาง 48 คน, a คลิปตามโจทย์, a แบบปกติ,
#      a สูตรคลิป Motion เปิดด้วยคำถาม, ประกันสุขภาพ ค่าห้องเกิน ใครจ่าย, นีออน's waiting episode, ทุนชีวิตเท่าไหร่ถึงพอ,
#      two เขียนบน iPad clips (over the quote; a mind map on black),
#      “ซื้อประกันเหมือนแช่งตัวเอง”, เก็บเงินไว้ใช้ตอนเกษียณ, ผู้ป่วยใน ผู้ป่วยนอก ต่างกันยังไง, a วิดีโอโฆษณา,
#      ละครตัวเส้น's round-1 pair and its round-2 story-shot pair, white and dark), which must end in clips
#   4. the job remotion-<fingerprint> (8 vCPU / 8 GiB, as clip-runner), startable by clip-render
#   5. the drawing jobs past the newest three deleted (no app still deployed names them)
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
PROJECT=advisortool-video
REGION=asia-southeast1
FP="$(sed -n 's/^export const REMOTION_DRAWING = "\([0-9a-f]*\)";.*/\1/p' "$ROOT/src/lib/quote-video/remotion.ts")"
[ -n "$FP" ] || { echo "ship: REMOTION_DRAWING not found in remotion.ts" >&2; exit 1; }
JOB="remotion-$FP"
IMAGE="$REGION-docker.pkg.dev/$PROJECT/clip/remotion-render:drawing-$FP"
g() { gcloud --project "$PROJECT" --quiet "$@"; }

command -v gcloud >/dev/null || { echo "ship: gcloud is not installed" >&2; exit 1; }
gcloud auth print-access-token >/dev/null 2>&1 || { echo "ship: gcloud is not signed in (gcloud auth login)" >&2; exit 1; }

if g run jobs describe "$JOB" --region "$REGION" >/dev/null 2>&1; then
  echo "ship: $JOB is ready."
  exit 0
fi
echo "ship: the drawing changed — making $JOB (5–10 minutes)…"

# 1. props, fonts, pictures and the bundle
[ -d "$ROOT/remotion/node_modules" ] || (cd "$ROOT/remotion" && npm ci --no-audit --no-fund)
(cd "$ROOT" && npx vitest run --config remotion/prepare/vitest.config.ts --reporter=dot)
(cd "$ROOT" && IHEALTHY=th:paper,zh:navy,ru:paper,my:navy npx vitest run --config remotion/prepare/vitest.config.ts --reporter=dot)
(cd "$ROOT/remotion" && rm -rf build && npm run bundle)

# 2. the image
if g artifacts docker images describe "$IMAGE" >/dev/null 2>&1; then
  echo "ship: image drawing-$FP is built already."
else
  (cd "$ROOT/remotion" && g builds submit . --config cloudrun/cloudbuild.yaml --region "$REGION" --substitutions "_TAG=drawing-$FP")
fi

# 3. clips from it before anyone gets it: a วิดีโอนำเสนอ (paper), กองกลาง 48 คน, a คลิปตามโจทย์, a แบบปกติ, a
#    สูตรคลิป Motion (เปิดด้วยคำถาม), ประกันสุขภาพ's ค่าห้องเกิน ใครจ่าย (its room and bill devices), the นีออน
#    look's waiting episode (its glow and Sriracha in the image's Chrome), ทุนชีวิตเท่าไหร่ถึงพอ (round 2's
#    lifeneed, beneficiary and moneysplit on typed figures), “ซื้อประกันเหมือนแช่งตัวเอง” (round 3's umbrella
#    metaphor as its opener) and เก็บเงินไว้ใช้ตอนเกษียณ (round 4's pricerise, savejar and paidgot on the pension's own figures) and ผู้ป่วยใน ผู้ป่วยนอก ต่างกันยังไง (round 5's ipdopd, renew98 and hospitals on iHealthy Gold's sheet and the hospital list) and a วิดีโอโฆษณา (its two photos, the closing words and the regulator's line) and both ละครตัวเส้น clips (every
#    stage kind, trouble and help, portrait and landscape, with their rain, dust and ambience), at once
g run jobs update remotion-port --region "$REGION" --image "$IMAGE"
# One smoke render. Google now and then takes its machine back in the middle: the execution then ends "Internal error"
# with exit code 0, as no container of ours ends a failed run. Only that is tried again, twice at most (owner,
# 2026-12-20); a clip that fails by itself stops the ship at once.
smoke() {
  local theme="$1" try out ex why
  for try in 1 2 3; do
    if out="$(g run jobs execute remotion-port --region "$REGION" --wait --args=node,cloudrun/smoke.mjs \
      --update-env-vars "THEME=$theme,PUBLIC=build/public,PREFIX=ship" 2>&1)"; then return 0; fi
    ex="$(grep -oE 'remotion-port-[a-z0-9]{5}' <<<"$out" | head -1 || true)"
    [ -n "$ex" ] || { echo "ship: $theme did not start: $(tail -3 <<<"$out")" >&2; return 1; }
    why="$(g run jobs executions describe "$ex" --region "$REGION" --format='value(status.conditions[0].message)' 2>/dev/null || true)"
    case "$why" in
      *"exit code: 0 and message: Internal error"*) echo "ship: Google took back the machine of $theme ($ex), try $try of 3" >&2 ;;
      *) echo "ship: $theme ($ex): ${why:-no reason given}" >&2; return 1 ;;
    esac
  done
  return 1
}
pids=()
for theme in paper cinematic st-pool48 st-free c-lp ip-smoke-quote ip-smoke-mind r-ask st-health-roomcost st-neon-health st-money-lifeneed st-meta-mythjinx st-save-retiresave st-health2-ipdopd ad-lp st-free-stage st-free-stage-2 st-free-stage-white st-free-stage-mix st-free-stage-cinematic; do
  smoke "$theme" &
  pids+=("$!:$theme")
done
for p in "${pids[@]}"; do
  wait "${p%%:*}" || { echo "ship: the smoke render ${p#*:} of drawing-$FP failed (gcloud run jobs executions list --job remotion-port)" >&2; exit 1; }
done

# 4. the job the app will start
#    (another run of this script for the same drawing may have made it while this one rendered)
if ! g run jobs describe "$JOB" --region "$REGION" >/dev/null 2>&1; then
  g run jobs create "$JOB" --region "$REGION" --image "$IMAGE" --cpu 8 --memory 8Gi --max-retries 0 --task-timeout 900 \
    --service-account "clip-runner@$PROJECT.iam.gserviceaccount.com"
fi
g run jobs add-iam-policy-binding "$JOB" --region "$REGION" \
  --member "serviceAccount:clip-render@$PROJECT.iam.gserviceaccount.com" --role roles/run.jobsExecutorWithOverrides >/dev/null

# 5. the drawing jobs no deployed app names any more. Never the one main names: a pull request's job is made before
#    its merge (.github/workflows/remotion-job.yml), so main's may not be among the newest three. SHIP_NO_PRUNE=1
#    (a pull request's run) deletes nothing.
[ -z "${SHIP_NO_PRUNE:-}" ] || { echo "ship: $JOB is ready."; exit 0; }
MAIN_FP="$(git -C "$ROOT" show origin/main:src/lib/quote-video/remotion.ts 2>/dev/null | sed -n 's/^export const REMOTION_DRAWING = "\([0-9a-f]*\)";.*/\1/p')"
g run jobs list --region "$REGION" --sort-by=~metadata.creationTimestamp --format="value(metadata.name)" \
  | { grep -E '^remotion-[0-9a-f]{12}$' || true; } | tail -n +4 | { grep -vx "remotion-${MAIN_FP:-none}" || true; } | while read -r old; do
    echo "ship: deleting $old"
    g run jobs delete "$old" --region "$REGION" || echo "ship: $old not deleted (left as it is)" >&2
  done

echo "ship: $JOB is ready."
