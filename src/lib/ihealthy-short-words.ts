import type { Lang } from "@/lib/ihealthy-lang";

/**
 * The words of the short quote (src/lib/ihealthy-short.ts) and of the two PDF buttons, in the
 * page's seven languages. Beside ihealthy-words.ts for the reason ihealthy-send-words.ts gives:
 * that file is part of what the clips' Remotion image is built from.
 */
export interface ShortWords {
  /** over the benefits */
  cover: string;
  /** categories 18 and 19, paid from one yearly limit */
  opd: string;
  /** over one plan's premium */
  yearly: string;
  /** after "25 ล้าน", where the language needs more than the currency's name */
  ofBaht: string;
  /** the waiting periods, which the short quote has no page of conditions to say */
  waiting: (days: number, specialDays: number) => string;
  firstYear: string;
  notQuote: string;
  /** the two PDF buttons */
  pdfShort: string;
  pdfFull: string;
  /** what the send panel calls the short quote's picture */
  kit: string;
  /** under the phone's table: the categories only plans not on it have */
  onlyOn: (categories: string, plans: string[]) => string;
}

export const SHORT_WORDS: Record<Lang, ShortWords> = {
  th: {
    cover: "ความคุ้มครองหลัก",
    opd: "ผู้ป่วยนอก OPD รวมกายภาพบำบัด",
    yearly: "เบี้ยรวมรายปี",
    ofBaht: "บาท",
    waiting: (d, s) => `ไม่คุ้มครองการป่วยใน ${d} วันแรก และ ${s} วันแรกสำหรับบางโรค`,
    firstYear: "เบี้ยปีแรกของอาชีพชั้น 1 ปีต่อไปคิดตามอายุที่เพิ่มขึ้น",
    notQuote: "ไม่ใช่ใบเสนอราคา เบี้ยและความคุ้มครองจริงเป็นไปตามผลการพิจารณารับประกันและที่ระบุในกรมธรรม์",
    pdfShort: "PDF ย่อ (1 หน้า)",
    pdfFull: "PDF เต็ม (ครบทุกหมวดและเงื่อนไข)",
    kit: "แบบย่อ",
    onlyOn: (c, p) => `หมวด ${c} มีเฉพาะแผน ${p.join(" และ ")} แตะเลือกแผนด้านบนเพื่อดู`,
  },
  en: {
    cover: "Main benefits",
    opd: "OPD, physiotherapy included",
    yearly: "Total premium per year",
    ofBaht: "baht",
    waiting: (d, s) => `Illness is not covered in the first ${d} days, and some illnesses in the first ${s} days`,
    firstYear: "First-year premium for occupational class 1; later years follow the higher age",
    notQuote: "Not a quotation. Actual premiums and cover depend on underwriting and on the policy",
    pdfShort: "Short PDF (1 page)",
    pdfFull: "Full PDF (every category and condition)",
    kit: "Short",
    onlyOn: (c, p) => `Categories ${c} are on ${p.join(" and ")} only. Tap the plan above to see them`,
  },
  zh: {
    cover: "主要保障",
    opd: "门诊（含物理治疗）",
    yearly: "每年总保费",
    ofBaht: "泰铢",
    waiting: (d, s) => `前${d}天内的疾病不保障，部分疾病前${s}天不保障`,
    firstYear: "职业等级1的首年保费，之后按增长的年龄计算",
    notQuote: "非正式报价，实际保费及保障以核保结果及保单为准",
    pdfShort: "简版PDF（1页）",
    pdfFull: "完整PDF（全部项目及条款）",
    kit: "简版",
    onlyOn: (c, p) => `第${c}项仅 ${p.join(" 和 ")} 方案提供，点击上方方案查看`,
  },
  ru: {
    cover: "Основное покрытие",
    opd: "Амбулаторно, с физиотерапией",
    yearly: "Общий взнос за год",
    ofBaht: "бат",
    waiting: (d, s) => `Болезни не покрываются первые ${d} дней, некоторые болезни — первые ${s} дней`,
    firstYear: "Взнос за первый год для 1-го класса профессии; далее — по возрасту",
    notQuote: "Не является коммерческим предложением: взносы и покрытие зависят от андеррайтинга и условий полиса",
    pdfShort: "Краткий PDF (1 страница)",
    pdfFull: "Полный PDF (все пункты и условия)",
    kit: "Кратко",
    onlyOn: (c, p) => `Пункты ${c} есть только в планах ${p.join(" и ")}. Выберите план выше`,
  },
  my: {
    cover: "အဓိက အကာအကွယ်",
    opd: "ပြင်ပလူနာ (ကိုယ်ကာယကုထုံး အပါအဝင်)",
    yearly: "တစ်နှစ် စုစုပေါင်း ပရီမီယံ",
    ofBaht: "ဘတ်",
    waiting: (d, s) => `ပထမ ${d} ရက်အတွင်း ဖျားနာမှုနှင့် အချို့ရောဂါများအတွက် ပထမ ${s} ရက် အကာအကွယ်မရပါ`,
    firstYear: "အလုပ်အကိုင်အဆင့် 1 ၏ ပထမနှစ် ပရီမီယံ ဖြစ်ပြီး နောက်နှစ်များတွင် အသက်အလိုက် တွက်ချက်သည်",
    notQuote: "ဈေးနှုန်းကမ်းလှမ်းချက် မဟုတ်ပါ၊ အမှန်တကယ် ပရီမီယံနှင့် အကာအကွယ်မှာ အာမခံလက်ခံစိစစ်မှုရလဒ်နှင့် ပေါ်လစီပါအတိုင်း ဖြစ်သည်",
    pdfShort: "PDF အကျဉ်း (1 မျက်နှာ)",
    pdfFull: "PDF အပြည့်အစုံ (အမျိုးအစားနှင့် စည်းကမ်းချက်အားလုံး)",
    kit: "အကျဉ်း",
    onlyOn: (c, p) => `အမျိုးအစား ${c} သည် ${p.join(" နှင့် ")} တွင်သာ ပါသည်။ ကြည့်ရန် အပေါ်မှ အစီအစဉ်ကို နှိပ်ပါ`,
  },
  fr: {
    cover: "Garanties principales",
    opd: "OPD, kinésithérapie incluse",
    yearly: "Prime totale par an",
    ofBaht: "de bahts",
    waiting: (d, s) => `Maladies non couvertes les ${d} premiers jours, et les ${s} premiers jours pour certaines maladies`,
    firstYear: "Prime de la première année pour la classe professionnelle 1 ; ensuite selon l'âge atteint",
    notQuote: "Ceci n'est pas un devis : les primes et garanties réelles dépendent de l'acceptation médicale et de la police",
    pdfShort: "PDF court (1 page)",
    pdfFull: "PDF complet (toutes les garanties et conditions)",
    kit: "Résumé",
    onlyOn: (c, p) => `Les garanties ${c} n'existent qu'avec ${p.join(" et ")}. Touchez la formule ci-dessus pour les voir`,
  },
  de: {
    cover: "Hauptleistungen",
    opd: "OPD inkl. Physiotherapie",
    yearly: "Gesamtprämie pro Jahr",
    ofBaht: "Baht",
    waiting: (d, s) => `Krankheiten sind in den ersten ${d} Tagen nicht gedeckt, einige Krankheiten in den ersten ${s} Tagen`,
    firstYear: "Prämie im ersten Jahr für Berufsklasse 1; spätere Jahre richten sich nach dem höheren Alter",
    notQuote: "Kein Angebot: Die tatsächlichen Prämien und Leistungen hängen von der Risikoprüfung und der Police ab",
    pdfShort: "Kurz-PDF (1 Seite)",
    pdfFull: "Vollständiges PDF (alle Leistungen und Bedingungen)",
    kit: "Kurzfassung",
    onlyOn: (c, p) => `Leistungen ${c} gibt es nur bei ${p.join(" und ")}. Tarif oben antippen, um sie zu sehen`,
  },
};
