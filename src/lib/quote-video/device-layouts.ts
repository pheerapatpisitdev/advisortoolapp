export const HEALTH_LAYOUTS = ["split", "limit", "room", "overflow", "waiting", "cashless", "groupgap", "agecost"] as const;
export type HealthLayout = (typeof HEALTH_LAYOUTS)[number];
export const LIFE_LAYOUTS = ["lifeneed", "beneficiary", "cilump", "incomestop", "taxback", "taxcap", "moneysplit", "threegen"] as const;
export type LifeLayout = (typeof LIFE_LAYOUTS)[number];
export const META_LAYOUTS = ["umbrella", "housepillar", "lifering", "safetynet", "seedtree", "balance", "bridge", "shield"] as const;
export type MetaLayout = (typeof META_LAYOUTS)[number];
export const SAVE_LAYOUTS = ["savejar", "paidgot", "pricerise", "pensionsteps"] as const;
export type SaveLayout = (typeof SAVE_LAYOUTS)[number];
export const HEALTH2_LAYOUTS = ["ipdopd", "deductible", "copay", "renew98", "parentshealth", "groupcost", "hospitals", "paclaim"] as const;
export type Health2Layout = (typeof HEALTH2_LAYOUTS)[number];
/** any system-drawn device: health (round 1), ชีวิต ภาษี มรดก (round 2), อุปมา (round 3), ออมเงิน (round 4) or สุขภาพเพิ่มเติม (round 5) */
export type DeviceLayout = HealthLayout | LifeLayout | MetaLayout | SaveLayout | Health2Layout;
export const DEVICE_LAYOUTS: readonly DeviceLayout[] = [...HEALTH_LAYOUTS, ...LIFE_LAYOUTS, ...META_LAYOUTS, ...SAVE_LAYOUTS, ...HEALTH2_LAYOUTS];

/** the longest each metaphor word may be, in characters (spec: refused, not cut) */
export const META_LIMITS = { titleLine: 20, note: 34, word: 12, arrow: 14, arrows: 5 } as const;
/**
 * What a saving device may carry (spec, "Limits"): words refused over their length, never cut; whole numbers, baht
 * up to `baht`, an age 1 to `age`, paying years 1 to `years`, one to `rows` steps
 */
export const SAVE_LIMITS = { titleLine: 20, note: 34, baht: 1_000_000_000, age: 99, years: 60, rows: 5 } as const;
/** the note a device draws when its optional note is left out */
export const SAVE_DEFAULTS = { pricerise: "ราคาของสูงขึ้นทุกปี", pensionsteps: "ค่าครองชีพก็สูงขึ้น วางแผนเผื่อไว้" } as const;
/** the words the four saving devices draw themselves, and the marks their figures use (never a percent, a rate or a return word) */
export const SAVE_WORDS = {
  year: "ปีที่",
  years: "ปี",
  sent: "ส่งรวม",
  each: "ส่งทีละปี",
  got: "บำนาญรวม",
  age: "อายุ",
  foot: "ตามตารางผลประโยชน์ของแผน",
  today: "วันนี้",
  later: "อีกหลายปี",
  fewer: "เงินก้อนเดิม ของในตะกร้าน้อยลง",
  living: "ค่าครองชีพ",
  perYear: "บาทต่อปี ตามช่วงอายุ",
  marks: "0123456789,บาท–-",
} as const;
/**
 * What a round-5 health device may carry (spec, "The eight devices"): words refused over their length, never cut
 * (`label` is a plan name or a province); whole baht up to `baht`, an age 1 to `age`, one to `rows` provinces.
 */
export const HEALTH2_LIMITS = { titleLine: 20, note: 34, label: 14, baht: 1_000_000_000, age: 99, rows: 5 } as const;
/** the head-count bands a group quote may name, and the words the drawer puts to each (no digit is ever a word the writer supplies) */
export const GROUP_BANDS = ["10-25", "26-50", "51-100"] as const;
export type GroupBand = (typeof GROUP_BANDS)[number];
/** the words the eight round-5 devices draw themselves (never a percent but the co-payment's drawn figure, never a return word) */
export const HEALTH2_WORDS = {
  inpatient: "ผู้ป่วยใน",
  outpatient: "ผู้ป่วยนอก",
  room: "ค่าห้อง",
  perDay: "บาท/วัน",
  opdLimit: "วงเงินรวม/ปี",
  noOpd: "แผนนี้ไม่มีวงเงินผู้ป่วยนอกทั่วไป",
  actual: "ตามที่จ่ายจริง",
  opdIncludes: "ผู้ป่วยนอกรวมค่าแพทย์ ยา และกายภาพ",
  weOwn: "เราจ่าย",
  insurerPays: "ประกันจ่าย",
  notYet: "ยังไม่ถึงส่วนที่ประกันจ่าย",
  deductibleCard: "ส่วนรับผิดชอบแรกของแผน",
  deductibleWhen: "เมื่อเลือกแบบมีส่วนรับผิดชอบแรก",
  copayWhen: "เมื่อเลือกแบบร่วมจ่าย",
  perYear: "บาทต่อปี",
  bill: "บิล",
  restPays: "ประกันจ่ายส่วนที่เหลือ",
  today: "วันนี้",
  renewTo: "ต่อได้ถึง อายุ",
  notBeyond: "ไม่เกินระยะเวลาของสัญญาหลัก",
  byAge: "เบี้ยปรับตามช่วงอายุ",
  insured: "ผู้เอาประกัน",
  childPays: "ลูกจ่ายเบี้ย",
  taxCut: "ลูกนำเบี้ยไปลดหย่อนภาษีได้",
  upTo: "ไม่เกิน",
  bothParents: "ต่อปี รวมพ่อและแม่",
  taxFoot: "ตามเกณฑ์กรมสรรพากร",
  perHeadYear: "ประกันผู้ป่วยใน ต่อคนต่อปี",
  perHeadMonth: "เฉลี่ยต่อคนต่อเดือน",
  band10: "พนักงาน 10–25 คน",
  band26: "พนักงาน 26–50 คน",
  band51: "พนักงาน 51–100 คน",
  nationwide: "แห่งทั่วประเทศ",
  asOf: "ข้อมูล ณ",
  fullList: "ดูรายชื่อเต็มได้ที่เว็บบริษัท",
  perAccident: "ค่ารักษาต่ออุบัติเหตุ ไม่เกิน",
  offWork: "ทำงานไม่ได้ชั่วคราว สัปดาห์ละ",
  atMost: "สูงสุด",
  weeks: "สัปดาห์",
  baht: "บาท",
  marks: "0123456789,%–-.",
} as const;
/** the words one head-count band is drawn with: from the code, never a word field (so no digit is ever written by the AI) */
export const BAND_WORDS: Record<GroupBand, string> = { "10-25": HEALTH2_WORDS.band10, "26-50": HEALTH2_WORDS.band26, "51-100": HEALTH2_WORDS.band51 };
