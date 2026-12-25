import { Icon } from "./icons";

/** in place of any income while the year has no figures (src/lib/recruit/store.ts) */
export function NoFigures({ year }: { year: number }) {
  return (
    <section className="rc-card rc-nofig">
      <Icon name="alert" size={28} />
      <h2>ยังไม่มีอัตราของปี {year}</h2>
      <p>หน้านี้จะเปิดเมื่อใส่อัตราของปีนี้แล้ว ระบบไม่ใช้อัตราปีเก่ามาคิดแทน</p>
    </section>
  );
}
