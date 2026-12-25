import { gateRecruit } from "@/lib/recruit/gate";
import { DEFAULT_LOOK, LOOKS } from "@/lib/recruit/looks";
import { Frame } from "../ui/Frame";
import { Icon } from "../ui/icons";

/** the three looks the owner picked; the two not built yet are named and not offered */
export default async function LookPage() {
  if (!(await gateRecruit())) return null;
  return (
    <Frame title="หน้าตา" back="/recruit">
      <ul className="rc-looks">
        {LOOKS.map((l) => (
          <li key={l.id} className="rc-card" data-on={l.id === DEFAULT_LOOK || undefined}>
            <span className="rc-look-mini" data-mini={l.id} aria-hidden="true"><i /><i /><i /></span>
            <strong>{l.label}</strong>
            <span>{l.note}</span>
            <small>{l.id === DEFAULT_LOOK ? <><Icon name="check" size={18} />ใช้อยู่</> : l.ready ? "" : "กำลังทำ"}</small>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
