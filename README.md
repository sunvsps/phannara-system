# Phannara Massage หลังร้าน (MVP1)

คิวหมอนวด, ตารางเตียง, Walk-in, health screen, เก็บเงิน, บัญชีเจ้าของร้าน, คอร์ส & โปรโมชั่น, ลูกค้า, พนักงาน และประวัติการทำงาน
TypeScript ทั้งหมด: React (`web/`) + Node Fastify (`server/`) + PostgreSQL ผ่าน Prisma (`prisma/`)

Requirement และ flow: [docs/requirements.md](docs/requirements.md)  
ตารางในฐานข้อมูลและความสัมพันธ์: [docs/database.md](docs/database.md)  
สำรองและกู้คืนข้อมูล: [docs/backup.md](docs/backup.md)  
คู่มือผู้ใช้ แก้ไฟล์แล้ว build ใหม่ หน้าเว็บเปลี่ยนตาม: [docs/how-to-owner.md](docs/how-to-owner.md), [docs/how-to-reception.md](docs/how-to-reception.md) ภาพประกอบอยู่ใน `docs/guide/` ถ้าหน้าจอเปลี่ยน ถ่ายใหม่ด้วย `npm run guide:shots` ชื่อและเบอร์ผู้ดูแลที่ท้ายคู่มือ ตั้งที่ `SUPPORT_NAME` และ `SUPPORT_PHONE` ใน `.env` หรือ Variables ของ Railway

## รันในเครื่อง

ต้องมี Node 22.18 ขึ้นไป และ Docker

```bash
npm install
cp .env.example .env
npm run db
npm run build
npm start
```

เปิด http://localhost:3000 บัญชี `owner` และ `reception` ใช้รหัสผ่านใน `.env`
`FAKE_NOW` ใน `.env` ตรึงเวลาร้านไว้ให้ลองได้ทั้งวัน ลบบรรทัดนี้เพื่อใช้เวลาจริง

ตอนแก้หน้าจอ เปิด `npm run dev` กับ `npm run dev:web` คนละหน้าต่าง แล้วใช้ http://localhost:5173
`npm run demo` ล้างฐานข้อมูลในเครื่องแล้วใส่ข้อมูลตัวอย่าง ห้ามใช้กับข้อมูลจริง

## ที่เก็บรูป (Cloudflare R2)

รูปหมอนวดและรูปใบกรอกข้อมูลเดิม (เลิกแนบใหม่แล้ว) อยู่ใน R2 ฐานข้อมูลเก็บแค่ชื่อไฟล์ หน้าจอขอรูปผ่าน API ที่ต้องเข้าสู่ระบบ

1. ใน Cloudflare เปิด R2 แล้วสร้าง bucket แยกสำหรับเครื่องพัฒนาและของจริง **ห้ามเปิด public access** เพราะใบกรอกมีข้อมูลสุขภาพลูกค้า
2. สร้าง R2 API token สิทธิ์ Object Read & Write เฉพาะ bucket นั้น
3. ใส่ `R2_ENDPOINT` (`https://<account id>.r2.cloudflarestorage.com` ไม่มีชื่อ bucket ต่อท้าย), `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` ใน `.env` หรือ Variables ของ Railway แล้วเปิดเซิร์ฟเวอร์ใหม่

รูปเดิมในฐานข้อมูลย้ายขึ้น R2 เองตอนเปิดเซิร์ฟเวอร์ ในเครื่องพัฒนาไม่ใส่ค่าก็ได้ รูปจะอยู่ในฐานข้อมูลไปก่อน แต่ production ต้องมีครบจึงเปิดได้

## ทดสอบ

สร้างฐานข้อมูลทดสอบครั้งแรกครั้งเดียว ชุดทดสอบจะล้างฐานนี้ทุกครั้งที่รัน

```bash
docker compose exec -T db createdb -U phannara phannara_test
npm run typecheck
npm test
npm run test:e2e
```

- `npm run test:api` กติกาคิว เงิน สิทธิ์ และการปิดยอด ผ่าน API จริงกับ PostgreSQL
- `npm run test:web` การคำนวณและฟอร์มหน้าบ้าน (Vitest)
- `npm run test:e2e` เปิด Chrome เดิน flow จริงหนึ่งวันของร้าน และเช็คทุกหน้าใน 4 ขนาดจอ (Playwright ต้องมี Google Chrome)

## โครงสร้าง

- `web/src/App.tsx` รายการ route ทั้งหมด
- `web/src/pages/` หนึ่งไฟล์ต่อหนึ่งหน้า หน้าที่เห็นเฉพาะเจ้าของร้านอยู่ใน `pages/owner/`
- `web/src/features/` หน้าต่างและตารางแยกตามงาน (booking, jobs, money, courses, customers, staff)
- `web/src/components/`, `hooks/`, `lib/` ชิ้นส่วนกลางและการคำนวณ
- `server/routes/` API แยกตามเรื่อง, `server/services/` กติกาธุรกิจ (`queue.ts` คือกติกาคิวที่ร้านยืนยันแล้ว)
- `prisma/schema.prisma` ตาราง, `prisma/migrations/` รันเองตอน `npm start`
- `mockups/` แบบและภาพ flow ที่ใช้อ้างอิง
- `index.html`, `images/` หน้าเว็บจองเดิมจาก branch `winner` ยังไม่ได้ต่อกับระบบนี้

## แก้ตาราง

แก้ `prisma/schema.prisma` แล้วรัน `npx prisma migrate dev --create-only` ตรวจ SQL ก่อนใช้
กติกากันคิวซ้อน (`EXCLUDE`) และ `CHECK` อยู่ใน SQL ของ migration เท่านั้น Prisma ไม่รู้จัก อย่าให้ migration ใหม่ลบทิ้ง
ทุกตารางมี `id` เป็น UUID ตารางใหม่ใช้ `@id @default(dbgenerated("uuid_v7()")) @db.Uuid` และห้ามใช้วันที่เป็นรหัสหลัก
