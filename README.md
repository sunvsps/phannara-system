# Phannara Massage หลังร้าน (MVP1)

คิวหมอนวด, ตารางเตียง, Walk-in, health screen, เก็บเงิน, บัญชีเจ้าของร้าน, คอร์ส & โปรโมชั่น, ลูกค้า, พนักงาน และประวัติการทำงาน
TypeScript ทั้งหมด: React (`web/`) + Node Fastify (`server/`) + PostgreSQL ผ่าน Prisma (`prisma/`)

Requirement และ flow: [docs/requirements.md](docs/requirements.md)

## รันในเครื่อง

ต้องมี Node 22.18 ขึ้นไป และ Docker

```bash
npm install
cp .env.example .env
npm run db
npm run build
npm start
```

เปิด http://localhost:3100 บัญชี `owner` และ `reception` ใช้รหัสผ่านใน `.env`
`FAKE_NOW` ใน `.env` ตรึงเวลาร้านไว้ให้ลองได้ทั้งวัน ลบบรรทัดนี้เพื่อใช้เวลาจริง

ตอนแก้หน้าจอ เปิด `npm run dev` กับ `npm run dev:web` คนละหน้าต่าง แล้วใช้ http://localhost:5173
`npm run demo` ล้างฐานข้อมูลในเครื่องแล้วใส่ข้อมูลตัวอย่าง ห้ามใช้กับข้อมูลจริง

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
