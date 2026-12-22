import type { StoryFigure } from "@/lib/quote-video/story";
import type { DeviceLayout, KnowShow } from "@/lib/quote-video/story-knowledge";
import type { VideoSize } from "@/lib/quote-video/timeline";
import { pictureSatang, type Prices } from "@/lib/wallet/prices";

/** a clip's title and one scene's words on the screen, in characters */
export const TITLE_MAX = 28;
export const SCREEN_MAX = 40;
/** a brief, in characters (owner, 2026-11-02: 600 → 10,000, a whole script may be pasted; mockup https://claude.ai/artifact/7kzsuHRkjEdnEVTXS9N5hs) */
export const BRIEF_MAX = 10_000;
/** how many scenes a script may be written in (owner, 2026-11-02: 10 and 12 added beside 3, 5, 8) */
export const SCENE_COUNTS = [3, 5, 8, 10, 12] as const;
export type SceneCount = (typeof SCENE_COUNTS)[number];
export const isSceneCount = (v: unknown): v is SceneCount => (SCENE_COUNTS as readonly unknown[]).includes(v);

/**
 * How a clip's pictures are painted. The four of คลิปเล่าเรื่อง's looks (owner, 2026-11-13, mockup
 * https://claude.ai/artifact/HHcQYn3umUREhMELrGQyKu) are on the form; "cartoon", "flat" and, on the owner's word
 * after seeing a picture of it the same day, "real" left it, and are kept for the clips made in them.
 * ไวต์บอร์ด นีออน บลูพริ้นท์ (owner, 2026-11-14, spec 2026-11-14-story-looks-board-neon-blueprint) follow the four.
 * Then สไตล์ภาพ AI (owner, 2026-11-14, spec 2026-11-14-ai-picture-styles-design): seven styles only the painter's
 * words make, their screen words on the plain paper band as the retired styles' ("cartoon" was taken, hence "cartoon3d").
 */
export type PictureStyle =
  | "paper" | "warm" | "plot" | "line" | "board" | "neon" | "blueprint"
  | "cartoon3d" | "clay" | "anime" | "watercolor" | "isometric" | "collage" | "pixel"
  | "real" | "cartoon" | "flat";
/** the styles the form offers, in its order; `ai`: a สไตล์ภาพ AI, drawn in its own group on the form */
export const PICTURE_STYLES: { id: PictureStyle; name: string; ai?: true }[] = [
  { id: "paper", name: "สต็อปโมชันกระดาษ" }, { id: "warm", name: "ฉากกระดาษใต้แสงอุ่น" }, { id: "plot", name: "ปากกาพล็อตเตอร์" },
  { id: "line", name: "การ์ตูนลายเส้น" }, { id: "board", name: "ไวต์บอร์ด" }, { id: "neon", name: "นีออน" }, { id: "blueprint", name: "บลูพริ้นท์" },
  { id: "cartoon3d", name: "การ์ตูน 3D", ai: true }, { id: "clay", name: "ดินเคลย์", ai: true }, { id: "anime", name: "อนิเมะ", ai: true },
  { id: "watercolor", name: "สีน้ำ", ai: true }, { id: "isometric", name: "ไอโซเมตริก", ai: true }, { id: "collage", name: "ตัดแปะนิตยสาร", ai: true },
  { id: "pixel", name: "พิกเซล", ai: true },
];

/**
 * A system-drawn device (scene library: health 2026-11-13, ชีวิต ภาษี มรดก 2026-11-14) in place of a scene's
 * AI picture: drawn by the story looks, never painted, never charged as a picture. Its numbers pass
 * checkDevice (check.ts).
 */
export type DeviceScene = Extract<KnowShow, { layout: DeviceLayout }>;

/**
 * a scene: its picture words are drawn by the painter, unless it carries a device or a library part
 * (`asset`, an approved upload's id, คลังแอนิเมชัน phase 3: laid on the look's ground, never painted, never
 * charged); then they may be empty. Never both: the device wins.
 */
export type PromptScene = { voice: string; screen: string; picture: string; showFigure?: boolean; device?: DeviceScene; asset?: string; motion?: MotionLayout; stage?: StageLayout; shots?: ActShot[] };

/**
 * หน้าตาคลิป (owner, 2026-11-26): none on a row is หน้าตาเดิม, exactly as every clip was made before; "motion" is
 * โมชันกราฟิก (ใหม่), drawn from a layout per scene. Named `design`, never a `style` value: `style` already says
 * what the painter draws and `input.style === "motion"` is a วิดีโอนำเสนอ clip.
 */
export type PromptDesign = "motion" | "stage";

/** the six icons a hook scene may carry: ปรอท โรงพยาบาล เงิน หัวใจ โล่ บ้าน */
export const MOTION_ICONS = ["fever", "hospital", "money", "heart", "shield", "home"] as const;
export type MotionIcon = (typeof MOTION_ICONS)[number];

/** one side of a เทียบสองฝั่ง scene: a heading and two lines */
export type MotionSide = { head: string; lines: [string, string] };

/**
 * a scene's layout in โมชันกราฟิก. Named `motion`, not `layout`: a device scene already carries `device.layout`.
 * Every number is a figure from the brief or the plan, checked by check.ts; the drawing never works one out.
 */
export type MotionLayout =
  | { kind: "hook"; lines: string[]; key: number; icon: MotionIcon }
  | { kind: "card"; tag: string; chips: [string, string] }
  | { kind: "number"; value: number; unit: string; tag: string; bill: string }
  | { kind: "compare"; title: string; bad: MotionSide; good: MotionSide }
  | { kind: "check"; lines: [string, string]; ticks: [string, string, string]; photo: boolean }
  | { kind: "full"; lines: string[]; key: number };

export type MotionKind = MotionLayout["kind"];
/** the layouts the writer and the editor offer, in the owner's order (อุปกรณ์ and ภาพจากคลัง are the existing device and part scenes) */
export const MOTION_KINDS: { id: MotionKind; name: string }[] = [
  { id: "hook", name: "เปิดเรื่อง" }, { id: "card", name: "ภาพการ์ด" }, { id: "number", name: "ตัวเลขใหญ่" },
  { id: "compare", name: "เทียบสองฝั่ง" }, { id: "check", name: "เช็กลิสต์" }, { id: "full", name: "ภาพเต็มจอ" },
];

/** the longest text, in characters, each slot of a layout holds */
export const MOTION_LIMITS = { line: 22, tag: 24, chip: 16, unit: 10, bill: 22, title: 24, head: 16, side: 22, tick: 28 };

/**
 * ละครตัวเส้น (ใหม่): a stick-figure drama the system draws itself, so a stage scene never paints a picture and
 * is never charged for one. Troubles and helps are the props a layout names; every number is a figure from the
 * brief or the plan, checked by check.ts.
 */
export const STAGE_TROUBLES = ["storm", "hospital", "fire", "bills", "closed", "cane"] as const;
export type StageTrouble = (typeof STAGE_TROUBLES)[number];
export const STAGE_HELPS = ["umbrella", "shield", "ring", "net", "pillar", "shop"] as const;
export type StageHelp = (typeof STAGE_HELPS)[number];
export const TROUBLE_NAMES: Record<StageTrouble, string> = {
  storm: "เมฆฝน", hospital: "เตียงโรงพยาบาล", fire: "ไฟไหม้", bills: "บิลค่ารักษาปลิว", closed: "ร้านปิด", cane: "ไม้เท้า",
};
export const HELP_NAMES: Record<StageHelp, string> = {
  umbrella: "ร่ม", shield: "โล่", ring: "ห่วงชูชีพ", net: "ตาข่ายนิรภัย", pillar: "เสาค้ำบ้าน", shop: "ร้านเปิดไฟ",
};

/** a scene's layout in ละครตัวเส้น. Named `stage`, beside `motion` and `device` */
export type StageLayout =
  | { kind: "hook"; lines: [string, string] }
  | { kind: "split"; bad: string; good: string; trouble: StageTrouble; troubleWord: string; help: StageHelp; helpWord: string }
  | { kind: "number"; value: number; unit: string; tag: string; who: string; trouble: StageTrouble }
  | { kind: "rescue"; who: string; help: StageHelp; helpWord: string; ticks: [string, string] }
  | { kind: "alone"; who: string; trouble: StageTrouble; troubleWord: string }
  | { kind: "end"; lines: [string, string, string] };

export type StageKind = StageLayout["kind"];
/** the layouts the writer and the editor offer, in the owner's order */
export const STAGE_KINDS: { id: StageKind; name: string }[] = [
  { id: "hook", name: "เปิดคำถาม" }, { id: "split", name: "เทียบสองคน" }, { id: "number", name: "ตัวเลขใหญ่" },
  { id: "rescue", name: "ของมาช่วย" }, { id: "alone", name: "คนเดียวเจอเรื่อง" }, { id: "end", name: "คำปิดท้าย" },
];

/** the longest text, in characters, each slot of a stage layout holds */
export const STAGE_LIMITS = { small: 22, big: 22, pill: 16, word: 12, tag: 22, unit: 10, tick: 24, endSmall: 10, endBig: 8, endBottom: 26 };

/**
 * a stage scene's layout when the writer's failed twice: its screen words as the hook's big line. A screen longer than
 * the big line is split at the last space that leaves both lines within STAGE_LIMITS (small = the first part, big = the
 * rest); with no such space the screen stays whole in the big line, fails checkStage, and the writer takes its fixed outline.
 */
export function plainStage(screen: string): StageLayout {
  const len = (t: string) => [...t].length;
  if (len(screen) <= STAGE_LIMITS.big) return { kind: "hook", lines: ["", screen] };
  for (let at = screen.lastIndexOf(" "); at > 0; at = screen.lastIndexOf(" ", at - 1)) {
    const small = screen.slice(0, at).trim();
    const big = screen.slice(at + 1).trim();
    if (small && big && len(small) <= STAGE_LIMITS.small && len(big) <= STAGE_LIMITS.big) return { kind: "hook", lines: [small, big] };
  }
  return { kind: "hook", lines: ["", screen] };
}

/** ละครตัวเส้น round 2: story shots composed from a library (spec 2026-11-30-stage-storyboard-design.md). A stage scene has `stage` xor `shots` (1–3) */
export type StageLook = "white" | "dark" | "reflection" | "cream" | "cinematic";
/** Unset and unrecognized looks use the original default. */
export const readStageLook = (v: unknown): StageLook =>
  v === "dark" || v === "reflection" || v === "cream" || v === "cinematic" ? v : "white";

export const STAGE_ACTIONS = ["stand", "walk", "run", "sit", "clutch", "kneel", "lie", "cry", "sad", "cheer", "phone", "think", "point", "carry"] as const;
export type StageAction = (typeof STAGE_ACTIONS)[number];
export const STAGE_PLACES = ["shop", "hospital", "home", "office", "street", "empty"] as const;
export type StagePlace = (typeof STAGE_PLACES)[number];
export const STAGE_PROPS = ["box", "bill", "number", "phone", "umbrella", "shield", "money", "closed", "cloud", "heart"] as const;
export type StagePropKind = (typeof STAGE_PROPS)[number];
export const STAGE_CAMERAS = ["wide", "zoomIn", "zoomOut", "follow", "split"] as const;
export type StageCamera = (typeof STAGE_CAMERAS)[number];

export const ACTION_NAMES: Record<StageAction, string> = {
  stand: "ยืน", walk: "เดิน", run: "วิ่ง", sit: "นั่ง", clutch: "เจ็บหน้าอก", kneel: "คุกเข่า", lie: "นอน", cry: "ร้องไห้",
  sad: "เศร้า", cheer: "ดีใจ", phone: "โทรศัพท์", think: "คิด", point: "ชี้", carry: "ยกกล่อง",
};
export const PLACE_NAMES: Record<StagePlace, string> = { shop: "ร้านค้า", hospital: "โรงพยาบาล", home: "บ้าน", office: "ออฟฟิศ", street: "ถนน", empty: "เวทีว่าง" };
export const PROP_NAMES: Record<StagePropKind, string> = {
  box: "กล่องพัสดุ", bill: "บิลค่ารักษา", number: "ตัวเลขใหญ่", phone: "โทรศัพท์", umbrella: "ร่ม", shield: "โล่", money: "กองเงิน",
  closed: "ป้ายปิดร้าน", cloud: "เมฆฝน", heart: "หัวใจ",
};
export const CAMERA_NAMES: Record<StageCamera, string> = { wide: "ภาพกว้าง", zoomIn: "ซูมเข้า", zoomOut: "ซูมออก", follow: "เลื่อนตามตัวละคร", split: "แบ่งจอเทียบ" };

/** `then` is a second action the actor moves into at 40% of the shot; `label` a pill */
export type StageActor = { action: StageAction; then?: StageAction; label?: string };
/** `word` on umbrella, shield, closed, cloud; `value` + `unit` only on `number`, the value a figure in the brief or plan */
export type StageProp = { kind: StagePropKind; word?: string; value?: number; unit?: string };
/** the props that carry a word of their own (checkShot requires it; the editor asks for it) */
export const WORD_PROPS: readonly StagePropKind[] = ["umbrella", "shield", "closed", "cloud"];
/** one story shot; `words` = the heading [small, big], small may be "" */
export type ActShot = { family?: import("./stage/family").Beat; place: StagePlace; cast: StageActor[]; props: StageProp[]; camera: StageCamera; words?: [string, string] };

export const SHOT_LIMITS = { small: 22, big: 22, label: 16, word: 12, unit: 10, cast: 2, props: 2, shots: 3 };

/** Legacy shots keep equal time. Family weights scale to the actual voice timeline. */
export function shotTimes(n: number, dur: number, shots?: ActShot[]): { at: number; dur: number }[] {
  if (shots?.length === n && shots.every(s => s.family && s.family.weight > 0)) {
    const sum = shots.reduce((v,s) => v+s.family!.weight,0);
    let weight = 0;
    return shots.map(s => {
      const at = dur * weight / sum;
      weight += s.family!.weight;
      return { at, dur: dur * weight / sum - at };
    });
  }
  const each = dur / n;
  return Array.from({ length: n }, (_, i) => ({ at: i * each, dur: each }));
}

/** a shot's fallback: an empty stage, one actor standing, the screen words (split as plainStage splits them) as the heading */
export function plainShot(screen: string): ActShot {
  const plain = plainStage(screen);
  const words = plain.kind === "hook" ? plain.lines : (["", screen] as [string, string]);
  return { place: "empty", cast: [{ action: "stand" }], props: [], camera: "wide", words };
}

/**
 * does this scene carry an AI picture, and so is it charged? A device or a library part never; with no design
 * (หน้าตาเดิม) every other scene, a figure scene too; in motion only the layouts that show a picture: a card, a
 * full screen, a check with its photo, or a scene the writer gave no layout. A figure scene paints nothing there.
 */
export function paints(scene: PromptScene, design?: PromptDesign): boolean {
  if (design === "stage") return false;
  if (scene.device || scene.asset) return false;
  if (!design) return true;
  if (scene.showFigure) return false;
  const m = scene.motion;
  if (!m) return true;
  return m.kind === "card" || m.kind === "full" || (m.kind === "check" && m.photo);
}

/** how the writer shapes the script (owner, 2026-11-13, 2ก): none on a row means ตามโจทย์ */
export type PromptFormat = "free" | "drama3" | "claimreview";
/** the formats the form offers, in its order */
export const PROMPT_FORMATS: { id: PromptFormat; name: string }[] = [
  { id: "free", name: "ตามโจทย์" }, { id: "drama3", name: "ละครสั้น 3 ฉาก" }, { id: "claimreview", name: "รีวิวเคสเคลม" },
];
export const isPromptFormat = (v: unknown): v is PromptFormat => PROMPT_FORMATS.some((f) => f.id === v);

/** เขียนฉากนี้ใหม่: free, so capped per written draft (owner, 2026-11-13); the count is kept in the draft's script. Here, not in checked.ts, so the editor may read it */
export const REWRITES_PER_DRAFT = 3;
export const REWRITES_DONE = `เขียนฉากใหม่ครบ ${REWRITES_PER_DRAFT} ครั้งแล้ว`;

/** a คลิปตามโจทย์: the agent's own brief turned into a script, pictures and a clip */
export interface PromptStoryInput {
  product: "FREESTORY";
  /** ลูกเล่นคลิปใหม่ (fx.ts): made with the music, the sounds and the new joins; the agent turned the music off */
  fx?: true;
  noMusic?: true;
  brief: string;
  title: string;
  caption: string;
  scenes: PromptScene[];
  /** the writer's structure; none on rows made before 2026-11-13 */
  format?: PromptFormat;
  style: PictureStyle;
  /** หน้าตาคลิป: none = หน้าตาเดิม (every clip before 2026-11-26) */
  design?: PromptDesign;
  /** ละครตัวเส้น's look; none reads as white (readStageLook) */
  stageLook?: StageLook;
  familyRevision?: string;
  /**
   * ภาพสไตล์ (คลังแอนิเมชัน phase 3): an approved style picture's upload id, sent to the painter as the
   * reference whose palette and line it follows; the words, subtitles and cards still follow `style`
   */
  styleRef?: string;
  painter: "standard" | "sharp" | "gemini";
  size?: VideoSize;
  narrator?: "F" | "M";
  voice?: string;
  /** one of Gemini's 30 voices by name (owner, 2026-10-17); none = the narrator's own */
  gemini?: string;
  /** one of Paxa Labs' voices by id (owner, 2026-12-20; src/lib/voice/paxa.ts); none = the voice order on ตั้งค่า AI decides */
  paxa?: string;
  faces: { narrator: string };
  figure?: StoryFigure;
  /** each scene's picture in the clip's folder ("<id>/pic-<n>.png", n from 0; a library part's too), null where it fell back to paper or the scene is a device */
  pictures?: (string | null)[];
  /** the written draft this clip was made from: a second press of the same draft is refused */
  draftId?: string;
  /** a picture redrawn and being cut in: its wallet hold, taken when the cut is done, given back if it fails */
  redraw?: { hold: string; satang: number; thb: number };
  /** who puts the clip together: Remotion (set by createVideo, never by the form; ดีไซน์พิเศษ by Shotstack removed 2026-11-11) */
  engine?: "remotion";
}

export const isPromptStory = (v: { product?: string }): v is PromptStoryInput => v.product === "FREESTORY";

/** one of the clip's pictures, at its painter's price (a redraw costs this) */
export const promptPicturePrice = (v: Pick<PromptStoryInput, "painter">, prices: Prices): number => pictureSatang(prices, v.painter) ?? 0;

/** the scenes the painter draws (paints): in หน้าตาเดิม every scene but a device's or a library part's */
export const pictureScenes = (v: Pick<PromptStoryInput, "scenes" | "design">): number => v.scenes.filter((s) => paints(s, v.design)).length;

/** every picture scene's picture (a device scene is drawn by the system, a library part laid in, at no charge) */
export const promptPicturesPrice = (v: PromptStoryInput, prices: Prices): number => pictureScenes(v) * promptPicturePrice(v, prices);

/** what a free clip still pays from the wallet (spec, Money): its pictures */
export const promptFreePrice = (v: PromptStoryInput, prices: Prices): number => promptPicturesPrice(v, prices);

/** the clip, a picture per picture scene, and the ElevenLabs extra when a voice is chosen */
export const promptStoryPrice = (v: PromptStoryInput, prices: Prices): number =>
  prices.videoPrompt + promptPicturesPrice(v, prices) + (v.voice ? prices.elevenExtra : 0);
