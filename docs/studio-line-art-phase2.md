# Phase 2 · เชือกรองเท้า

ต้นแบบแนวตั้ง 56 วินาที 1080 × 1920 ที่ 30 fps ใช้จังหวะ A จาก [Phase 1](studio-line-art-phase1.md) รันแยกจากหน้า Studio ใช้เสียงสังเคราะห์ทดลองในเครื่อง ไม่มีการเรียกโมเดลวิดีโอ

| วินาที | ภาพและจังหวะ |
|---|---|
| 0–8 | มือพ่อผูกเชือกรองเท้าสีแดง ก่อนขึ้นชื่อเรื่อง |
| 8–12 | ลูกเงยหน้าถามว่าพ่อจะมารับทุกวันไหม |
| 12–20 | พ่อยิ้ม ลูบหัวลูกช้า ๆ แล้วสบตากัน |
| 20–28 | พ่อนั่งคิดใต้โคมไฟ ตัดเข้าหาภาพถ่ายคู่ |
| 28–38 | พ่อจินตนาการถึงเก้าอี้ว่างและลูกพยายามผูกเชือกเอง |
| 38–44 | พ่อเขียนแผน ตัดไปที่รายละเอียดในสมุด |
| 44–56 | กลับสู่แสงเช้า พ่อลูกเดินจับมือกัน |

ดูรอบแรกโดยปิดเสียงเพื่อเช็กว่าช่วงเก้าอี้ว่างอ่านเป็นภาพในความคิดของพ่อหรือไม่ รอบสองเปิดเสียงเพื่อประเมินจังหวะคำถาม ช่วงเงียบ และท่าเดินตอนจบ เชือกรองเท้าใช้เส้นโค้งตามท่ามือ ยังไม่ได้จำลองแรงดึงและการผูกปมจริง

## เรนเดอร์ซ้ำบน macOS

ติดตั้งเสียง Narisa (Enhanced) และ Kanya (Enhanced) พร้อม dependencies ของโปรเจกต์หลักและ remotion แล้วรันจากรากโปรเจกต์

```sh
D=$(mktemp -d)
echo "$D"
node remotion/src/line-art/score.mjs "$D/assets"
cd remotion
node_modules/.bin/remotion bundle src/line-art/story-entry.tsx --out-dir="$D/bundle" --public-dir="$D/assets"
node_modules/.bin/remotion render "$D/bundle" Shoelaces "$D/Shoelaces-A.mp4" --concurrency=4 --crf=16 --image-format=jpeg --jpeg-quality=96 --audio-bitrate=192k
```

แก้เสียงและซับที่ [story.json](../remotion/src/line-art/story.json) แล้วเรนเดอร์ใหม่ ซับติดอยู่บนภาพ ส่วน assets/Shoelaces-A.th.srt ใช้ตรวจบทแยกต่างหาก

รอบต้นแบบผ่าน 28 การทดสอบใน family-motion, head-stroke และ stage-rig ตรวจไฟล์จริงได้ 1,680 เฟรม เสียง −15.9 LUFS และ true peak −4.4 dBTP
