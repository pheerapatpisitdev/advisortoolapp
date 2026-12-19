// Local demo soundtrack. macOS narration, original piano, room tone and foley.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const story = JSON.parse(fs.readFileSync(path.join(here, "story.json"), "utf8"));
const dest = path.resolve(process.argv[2]);
fs.mkdirSync(dest, { recursive: true });
for (const font of ["IBMPlexSansThai-SemiBold", "Trirong-SemiBold"]) {
  fs.copyFileSync(path.resolve(here, "../../../src/app/api/card", font + ".ttf"), path.join(dest, font + ".ttf"));
}
const R = 44100,
  N = story.seconds * R,
  M = new Float32Array(N),
  V = new Float32Array(N),
  S = new Float32Array(N),
  { PI, sin, exp, pow } = Math;
let seed = 71;
function noise() {
  seed = (seed * 16807) % 2147483647;
  return seed / 1073741824 - 1;
}
function add(buf, at, d, fn) {
  let a = Math.floor(at * R);
  for (let i = 0; i < d * R && i + a < N; i++) buf[a + i] += fn(i / R, i);
}
function key(at, m, g, d = 4) {
  let r = PI * 2 * 440 * pow(2, (m - 69) / 12);
  add(M, at, d, (t) => {
    let x = t * r;
    return (
      g *
      (1 - exp(-t * 120)) *
      Math.min(1, (d - t) * 4) *
      exp(-t * (m > 60 ? 1.38 : 0.91)) *
      (sin(x) + 0.29 * sin(2.002 * x) * exp(-t * 2) + 0.16 * sin(3.01 * x) * exp(-t * 3) + 0.15 * sin(0.997 * x))
    );
  });
}
const chords = [
  [40, 47, 52, 56, 63],
  [35, 42, 51, 54, 59],
  [37, 44, 52, 56, 63],
  [33, 45, 52, 56, 61],
  [42, 49, 52, 57, 61],
  [44, 51, 59, 63],
  [33, 40, 52, 56, 59],
];
for (let [i, j] of [0, 1, 2, 3, 4, 2, 3, 5, 2, 6, 0, 1, 3, 0, 6, 0].entries()) {
  let a = [0.1, 3.9, 7.5, 11.7, 16.65, 21.1, 25.5, 29, 33.35, 37.87, 41, 44.3, 47.2, 50, 52.7, 54][i],
    g = i === 7 ? 0.13 : i === 8 ? 0.36 : i === 6 ? 0.45 : 1;
  chords[j].forEach((n, k) => key(a + [0, 0.48, 0.94, 1.42, 1.87][k], n, 0.033 * g));
  if (i !== 7 && i !== 8)
    for (let m of chords[j].slice(1, 4)) {
      let r = PI * 880 * 2 ** ((m - 69) / 12);
      add(M, a, 4.5, (t) => 0.006 * g * (sin(t * r) + sin(t * r * 1.004)) * sin((PI * t) / 4.5) ** 2);
    }
}
for (let [at, n] of [
  [0.25, 71],
  [1.23, 68],
  [2, 66],
  [4.31, 64],
  [5.55, 66],
  [6.55, 68],
  [7.13, 71],
  [12, 73],
  [13.3, 71],
  [15.1, 68],
  [16.7, 66],
  [18.3, 64],
  [20.2, 63],
  [22.1, 59],
  [23.6, 61],
  [30.4, 68],
  [32.8, 63],
  [35, 64],
  [36.5, 66],
  [38.3, 68],
  [39.15, 71],
  [41.5, 76],
  [43, 71],
  [44.4, 73],
  [46.8, 71],
  [48, 68],
  [49.8, 66],
  [51, 64],
])
  key(at > 19 ? at + 3 : at, n, 0.026);
for (let at of [0.8, 1.2, 4.55, 5.1, 6.55, 7.16, 42, 42.6, 44.7, 47.1, 47.48, 50.5])
  add(
    S,
    at > 40 ? at + 3 : at,
    0.22,
    (t) => 0.009 * sin((PI * t) / 0.22) ** 2 * sin(2 * PI * (2020 * t + 530 * t * t + 11 * sin(27 * t))),
  );
for (let a = 21; a <= 32; a++)
  add(S, a, 0.081, (t) => 0.022 * (sin(PI * (a % 2 ? 1960 : 2310) * t) + 0.8 * noise()) * exp(-90 * t));
for (let a of [
  0.3, 1.2, 2.22, 3.1, 35.52, 36.7, 37.91, 38.9, 41.65, 42.23, 42.83, 43.42, 44, 44.6, 45.2, 45.8, 46.4, 47, 47.6, 48.2,
  48.8, 49.4, 50, 50.6, 51.2,
]) {
  let h = 0;
  add(S, a > 30 ? a + 3 : a, 0.32, (t) => {
    h = 0.75 * h + 0.25 * noise();
    return a > 40
      ? (0.037 * sin(490 * t) + 0.06 * h) * exp(-22 * t) * Math.min(t * 180, 1)
      : 0.026 * h * sin((t * PI) / 0.32) ** 2 * (0.7 + 0.28 * sin(t * 45));
  });
}
const cache = fs.mkdtempSync(path.join(os.tmpdir(), "shoe-voice-"));
try {
  for (const [i, [a, end, text, rate]] of story.lines.entries()) {
    const voice = i === 1 ? "Kanya (Enhanced)" : "Narisa (Enhanced)";
    const file = path.join(cache, "line.wav");
    execFileSync("say", [
      "-v",
      voice,
      "-r",
      String(rate),
      "-o",
      file,
      "--file-format=WAVE",
      "--data-format=LEI16@44100",
      text.replace("|", " "),
    ]);
    const wav = fs.readFileSync(file);
    let offset = 12;
    while (offset < wav.length && wav.toString("ascii", offset, offset + 4) !== "data")
      offset += 8 + wav.readUInt32LE(offset + 4);
    if (offset >= wav.length || wav.readUInt16LE(wav.indexOf("fmt ") + 10) !== 1) throw Error("Expected mono WAV");
    const size = wav.readUInt32LE(offset + 4) / 2;
    const x = Float32Array.from({ length: size }, (_, k) => wav.readInt16LE(offset + 8 + 2 * k) / 32768);
    if (x.length / R > end - a) throw Error("Line exceeds time slot " + (i + 1) + " " + x.length / R);
    const gain = 0.107 / Math.sqrt(x.reduce((n, v) => n + v * v, 0) / x.length);
    console.log(i + 1, x.length / R);
    add(V, a, x.length / R, (t, k) => 0.73 * Math.tanh(((x[k] || 0) * gain) / 0.73));
  }
} finally {
  fs.rmSync(cache, { recursive: true, force: true });
}
let o = new Float32Array(2 * N),
  d = 0;
for (let i = 0; i < N; i++) {
  d = Math.max(d * 0.99975, Math.abs(V[i]));
  let gain = (1 - 0.36 * Math.min(1, 5 * d)) * Math.min(1, (N - i) / 71000);
  let v = V[i] + 0.06 * (V[i - 2301] || 0) + S[i];
  for (let k = 0; k < 2; k++)
    o[i * 2 + k] =
      v +
      gain *
        (M[i] +
          0.24 * (M[i - 5321 - k * 2141] || 0) +
          0.17 * (M[i - 11175 + k * 3011] || 0) +
          0.1 * (M[i - 15931 + k * 1113] || 0));
}
const header = Buffer.alloc(44);
header.write("RIFF");
header.writeUInt32LE(36 + o.length * 2, 4);
header.write("WAVEfmt ", 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(2, 22);
header.writeUInt32LE(R, 24);
header.writeUInt32LE(4 * R, 28);
header.writeUInt16LE(4, 32);
header.writeUInt16LE(16, 34);
header.write("data", 36);
header.writeUInt32LE(o.length * 2, 40);
const pcm = Int16Array.from(o, (v) => Math.round(32767 * Math.max(-0.98, Math.min(0.98, v * 1.2))));
fs.writeFileSync(path.join(dest, "story.wav"), Buffer.concat([header, Buffer.from(pcm.buffer)]));

const timestamp = (seconds) => new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23).replace(".", ",");
const cues = story.lines.map(([start, end, caption], index) =>
  [index + 1, timestamp(start) + " --> " + timestamp(end), caption.replaceAll("|", "\n")].join("\n")
);
fs.writeFileSync(path.join(dest, "Shoelaces-A.th.srt"), cues.join("\n\n") + "\n");
