/**
 * When each word of a spoken line is really said (owner, 2026-12-17: "ซิงก์ตัวหนังสือกับเสียงจริง"), read from the
 * line's own voice rather than guessed from its letters (timeline.ts wordTimes). Free: no aligner is asked, so it
 * works the same for Gemini's voice and ElevenLabs'.
 *
 * The voice is 16-bit mono PCM (speakLine's). Its loudness is read every 10 ms; where the reader starts and stops,
 * and every pause long enough to be a break between phrases, are found. The script's words are split at spaces,
 * which is where a Thai reader breathes: each pause is matched to the word break nearest to it by share of the
 * spoken line, and the words between two matched points share that stretch by how long each takes to say.
 * A pause that falls far from any break (a breath inside a phrase) is left unmatched. A voice with no speech in
 * it gives null, and the caller keeps the letter-share guess.
 */

const FRAME = 0.01;
/** the shortest silence counted as a break between phrases */
const PAUSE = 0.14;
/** silences shorter than this inside speech are speech (stops between syllables) */
const GAP = 0.06;
/** a pause is matched to a break only this near it, as a share of the spoken line (a reader slows on figures and names) */
const NEAR = 0.3;

export interface WordTime { word: string; from: number; to: number }

/** Thai marks above and below a letter take no time of their own */
const MARKS = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g;

/** how long a word takes to say, roughly: its letters, a digit read as about two and a half letters ("2,583") */
export function sayWeight(word: string): number {
  const digits = (word.match(/\d/g) ?? []).length;
  const letters = [...word.replace(MARKS, "").replace(/[\d,.]/g, "")].length;
  return Math.max(1, letters + digits * 2.5);
}

/** each 10 ms frame's loudness, 0..1 */
function loudness(pcm: Buffer, rate: number): number[] {
  const per = Math.max(1, Math.round(rate * FRAME));
  const n = Math.floor(pcm.length / 2);
  const out: number[] = [];
  for (let s = 0; s < n; s += per) {
    let sum = 0;
    const end = Math.min(n, s + per);
    for (let i = s; i < end; i++) {
      const v = pcm.readInt16LE(i * 2) / 32768;
      sum += v * v;
    }
    out.push(Math.sqrt(sum / Math.max(1, end - s)));
  }
  return out;
}

/** the speech and the pauses in a voice, in seconds from its start; null when it holds no speech */
export function speechSpans(pcm: Buffer, rate = 24000): { start: number; end: number; pauses: [number, number][] } | null {
  const rms = loudness(pcm, rate);
  if (!rms.length) return null;
  const sorted = [...rms].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  if (loud < 0.004) return null;
  const thr = Math.max(0.004, loud * 0.1);
  const on = rms.map((r) => r > thr);
  // short gaps inside speech are speech
  const gap = Math.round(GAP / FRAME);
  for (let i = 0; i < on.length; ) {
    if (on[i]) { i++; continue; }
    let j = i;
    while (j < on.length && !on[j]) j++;
    if (i > 0 && j < on.length && j - i <= gap) for (let k = i; k < j; k++) on[k] = true;
    i = j;
  }
  const first = on.indexOf(true);
  const last = on.lastIndexOf(true);
  if (first < 0) return null;
  const pauses: [number, number][] = [];
  const min = Math.round(PAUSE / FRAME);
  for (let i = first; i <= last; ) {
    if (on[i]) { i++; continue; }
    let j = i;
    while (j <= last && !on[j]) j++;
    if (j - i >= min) pauses.push([i * FRAME, j * FRAME]);
    i = j;
  }
  return { start: first * FRAME, end: (last + 1) * FRAME, pauses };
}

/**
 * Each word of `voice` and when it is said in this voice, in seconds from the voice's start; null when the voice
 * has no speech or the line no words.
 */
export function spokenWordTimes(voice: string, pcm: Buffer, rate = 24000): WordTime[] | null {
  const words = voice.split(" ").filter(Boolean);
  const spans = speechSpans(pcm, rate);
  if (!words.length || !spans) return null;
  const weights = words.map(sayWeight);
  const total = weights.reduce((a, b) => a + b, 0);
  // the share of the line said before each break k (the break before word k), k = 1..n-1
  const cum: number[] = [0];
  for (let k = 0; k < words.length; k++) cum.push(cum[k] + weights[k] / total);
  const speech = spans.end - spans.start - spans.pauses.reduce((s, [a, b]) => s + (b - a), 0);
  if (speech <= 0) return null;

  // anchors: word k starts at `at`, the word before it ends at `endBefore`
  const anchors: { k: number; at: number; endBefore: number }[] = [{ k: 0, at: spans.start, endBefore: spans.start }];
  // each pause's share of the speech said before it
  const shares: number[] = [];
  let said = 0;
  let prevEnd = spans.start;
  for (const [a, b] of spans.pauses) {
    said += a - prevEnd;
    prevEnd = b;
    shares.push(said / speech);
  }
  // pauses matched to breaks in order, as many and as near as can be (a small alignment: m pauses × n breaks)
  const m = shares.length;
  const n = words.length - 1;
  const gain = (j: number, k: number) => {
    const d = Math.abs(cum[k] - shares[j]);
    return d <= NEAR ? 1 - d / NEAR / 2 : 0;
  };
  const best: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let j = 1; j <= m; j++) {
    for (let k = 1; k <= n; k++) {
      best[j][k] = Math.max(best[j - 1][k], best[j][k - 1], best[j - 1][k - 1] + gain(j - 1, k));
    }
  }
  const matched: [number, number][] = [];
  for (let j = m, k = n; j > 0 && k > 0;) {
    const g = gain(j - 1, k);
    if (g > 0 && best[j][k] === best[j - 1][k - 1] + g) { matched.push([j - 1, k]); j--; k--; }
    else if (best[j][k] === best[j - 1][k]) j--;
    else k--;
  }
  for (const [j, k] of matched.reverse()) anchors.push({ k, at: spans.pauses[j][1], endBefore: spans.pauses[j][0] });
  anchors.push({ k: words.length, at: spans.end, endBefore: spans.end });

  const out: WordTime[] = [];
  for (let s = 0; s < anchors.length - 1; s++) {
    const from = anchors[s];
    const to = anchors[s + 1];
    const t0 = from.at;
    const t1 = to.endBefore;
    const w = weights.slice(from.k, to.k).reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    for (let k = from.k; k < to.k; k++) {
      const a = t0 + ((t1 - t0) * acc) / w;
      acc += weights[k];
      out.push({ word: words[k], from: a, to: t0 + ((t1 - t0) * acc) / w });
    }
  }
  return out.length === words.length ? out : null;
}
