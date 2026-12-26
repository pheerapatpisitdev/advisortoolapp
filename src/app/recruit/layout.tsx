import type { Metadata } from "next";
import "./recruit.css";
import "./ticks.css";
import "./clip.css";
import { gateRecruit } from "@/lib/recruit/gate";
import { DEFAULT_LOOK } from "@/lib/recruit/looks";
import { recruitTest } from "@/lib/recruit/test-mode";

export const metadata: Metadata = { title: "Advisor Recruit", description: "เครื่องมือชวนคนเข้าอาชีพตัวแทน", robots: { index: false, follow: false } };

/**
 * Advisor Recruit (owner, 2026-12-25: "หลังบ้านใช้อันเดียวกัน แค่แยกหน้าตาอินเตอร์เฟสออกมา"): Advisor Tool's sign-in,
 * database and wallet, and a face of its own. None of the application's shell is drawn here, no page of the
 * application is changed by it, and no menu there leads to it yet.
 */
export default async function RecruitLayout({ children }: { children: React.ReactNode }) {
  const viewer = await gateRecruit();
  return (
    <div className="rc" data-look={DEFAULT_LOOK}>
      {recruitTest() && <p className="rc-trial">โหมดทดลอง ตัวเลขและเกณฑ์ทั้งหมดเป็นเลขสมมติ ไม่ใช่ของบริษัท</p>}
      {/* the development server's own badge sits on the presentation's back button */}
      {recruitTest() && <style>{"nextjs-portal{display:none}"}</style>}
      {viewer ? children : (
        <main className="rc-shut">
          <h1>Advisor Recruit ยังไม่เปิดให้บัญชีนี้</h1>
          <p>ตอนนี้อยู่ในช่วงทดลอง ใช้ Advisor Tool ได้ตามปกติ</p>
          <a className="rc-btn rc-btn-main" href="/home">ไป Advisor Tool</a>
        </main>
      )}
    </div>
  );
}
