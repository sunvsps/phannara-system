# Phannara Massage หลังร้าน (MVP1)

คิวหมอนวด, ตารางเตียง, Walk-in, health screen, เก็บเงิน, บัญชีเจ้าของร้าน, คอร์ส & โปรโมชั่น, ลูกค้า, พนักงาน และประวัติการทำงาน
Node (Fastify) + PostgreSQL + vanilla HTML (`public/`)

## รันในเครื่อง

ต้องมี Node 22.9 ขึ้นไป และ Docker

```bash
npm install
cp .env.example .env
npm run db
npm start
```

เปิด http://localhost:3100 บัญชี `owner` และ `reception` ใช้รหัสผ่านใน `.env`
`FAKE_NOW` ใน `.env` ตรึงเวลาร้านไว้ให้ลองได้ทั้งวัน ลบบรรทัดนี้เพื่อใช้เวลาจริง

`npm run demo` ล้างฐานข้อมูลในเครื่องแล้วใส่ข้อมูลตัวอย่าง ห้ามใช้กับข้อมูลจริง
`npm run css` สร้าง `public/style.css` ใหม่ ต้องรันทุกครั้งที่แก้ class หรือ `src/style.css`

## ทดสอบ

สร้างฐานข้อมูลทดสอบครั้งแรกครั้งเดียว ชุดทดสอบจะล้างฐานนี้ทุกครั้งที่รัน

```bash
docker compose exec -T db createdb -U phannara phannara_test
npm test
```

## โครงสร้าง

- `src/queue.js` กติกาจัดคิวที่ร้านยืนยันแล้ว
- `src/app.js` API คิว เงิน และการคำนวณบัญชี, `src/admin.js` คอร์ส ลูกค้า พนักงาน ประวัติ, `src/reports.js` รายงาน 9 แบบ, `src/xlsx.js` เขียนไฟล์ Excel
- `db/*.sql` ตาราง รันตามลำดับเลขตอนเริ่มระบบ
- `public/shop.js` คิวและเตียง, `money.js` บัญชี (วันนี้ / ปิดร้าน / ดูย้อนหลัง), `report.js` กราฟและรายงาน, `admin.js` หน้าจัดการ
- `mockups/` แบบและภาพ flow ที่ใช้อ้างอิง
- `index.html`, `images/` หน้าเว็บจองเดิมจาก branch `winner` ยังไม่ได้ต่อกับระบบนี้
