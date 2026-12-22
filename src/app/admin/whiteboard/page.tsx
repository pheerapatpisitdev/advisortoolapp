import type { Metadata } from "next";
import { gatePage } from "@/lib/auth/viewer";
import { artLinks, listArt } from "@/lib/quote-video/whiteboard-store";
import { PageHead } from "../ui";
import { LibraryBoard } from "./LibraryBoard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "คลังรูปไวท์บอร์ด | หลังบ้าน" };

/**
 * คลังรูปไวท์บอร์ด (owner, 2026-12-21: "ตัวแอดมินหรือผมผู้สร้างระบบสามารถมีระบบจัดการคลังให้ผมไหม เช่นจะเพิ่มเข้ามาเองได้
 * หรือว่าลบออกได้", "รวมไปเลยครับผม"): the line-art pictures the whiteboard style of วิดีโอนำเสนอ draws from.
 */
export default async function AdminWhiteboardPage() {
  await gatePage("/admin/whiteboard", "backoffice");
  const rows = await listArt();
  const links = await artLinks(rows.map((r) => r.path), 60 * 60);
  return (
    <>
      <PageHead title="คลังรูปไวท์บอร์ด" hint="รูปลายเส้นที่วิดีโอแบบไวท์บอร์ดดึงไปวาด เพิ่มรูปเอง สั่ง AI วาด จัดหมวด หรือลบได้ คลิปใหม่ใช้รูปที่เปิดอยู่ทันที" />
      <LibraryBoard rows={rows.map((r) => ({ ...r, url: links.get(r.path) ?? "" }))} />
    </>
  );
}
