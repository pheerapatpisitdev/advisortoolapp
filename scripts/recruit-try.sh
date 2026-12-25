#!/usr/bin/env bash
# ลอง Advisor Recruit บนเครื่องนี้: ข้อมูลสมมติล้วน ไม่ต่อฐานข้อมูล ไม่ต้องล็อกอิน (src/lib/recruit/test-mode.ts)
#   scripts/recruit-try.sh            แล้วเปิด http://localhost:3210/recruit
# The keys are emptied on purpose: a .env.local beside this copy points at the live database, and Next never writes
# over a variable that is already set.
set -euo pipefail
cd "$(dirname "$0")/.."
export RECRUIT_TEST=1 NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= NEXT_PUBLIC_META_PIXEL_ID= STRIPE_SECRET_KEY= LINE_CHANNEL_ACCESS_TOKEN=
exec node_modules/.bin/next dev -H "${RECRUIT_HOST:-localhost}" -p "${PORT:-3210}"
