import { gateRecruit } from "@/lib/recruit/gate";
import { StartRows } from "../ui/DeckRows";
import { Frame } from "../ui/Frame";

export default async function NewDeckPage() {
  if (!(await gateRecruit())) return null;
  return (
    <Frame title="พรีเซนต์ใหม่" back="/recruit">
      <div className="rc-narrow">
        <h2 className="rc-hello">วันนี้คุยกับคนแบบไหน</h2>
        <StartRows />
        <p className="rc-note">ไม่ต้องใส่ชื่อผู้สมัคร ระบบไม่เก็บข้อมูลของเขา</p>
      </div>
    </Frame>
  );
}
