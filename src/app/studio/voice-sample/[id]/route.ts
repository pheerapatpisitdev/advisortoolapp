import { NextResponse } from "next/server";
import { refuseUnless } from "@/lib/auth/viewer";
import { paxaVoice } from "@/lib/voice/paxa";
import { paxaSampleUrl } from "@/lib/voice/paxa-sample";

/** ▶ ฟัง on a clip form for a Paxa voice: sent on to its kept sample, made the first time anyone listens */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = await refuseUnless();
  if (refused) return refused;
  const voice = paxaVoice((await params).id);
  if (!voice) return new NextResponse("not found", { status: 404 });
  try {
    const res = NextResponse.redirect(await paxaSampleUrl(voice), 302);
    res.headers.set("cache-control", "private, max-age=3600");
    return res;
  } catch (e) {
    console.error("paxa sample:", e instanceof Error ? e.message : "unknown error");
    return new NextResponse("no sample now", { status: 503 });
  }
}
