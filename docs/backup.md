# สำรองและกู้คืนข้อมูล

ข้อมูลร้านอยู่ 2 ที่ ต้องสำรองทั้งคู่

| ที่เก็บ | มีอะไร | สำรองด้วย |
|---|---|---|
| PostgreSQL บน Railway | คิว บัญชี ลูกค้า คอร์ส พนักงาน ประวัติ | Backup ของ Railway และไฟล์ `pg_dump` ที่เก็บนอก Railway |
| Cloudflare R2 | รูปหมอนวด รูปใบกรอก | ยังไม่มี backup อัตโนมัติ ดูหัวข้อ "รูปใน R2" |

## ตั้งค่าครั้งแรก (ก่อนเปิดใช้จริง)

1. Railway → service ของ PostgreSQL → แท็บ **Backups** → ดูว่า Daily, Weekly และ Monthly เปิดครบ
   แผน Pro เปิดให้เองเฉพาะฐานข้อมูลที่สร้างใหม่จาก template แผนอื่นต้องเปิดเอง ([เอกสาร Railway](https://docs.railway.com/volumes/backups))
2. Railway เก็บ Daily 6 วัน, Weekly 27 วัน, Monthly 89 วัน และ**การล้าง volume ลบ backup ทั้งหมดด้วย** จึงต้องมีไฟล์เก็บนอก Railway อีกชุด
3. ซ้อมกู้คืนตามหัวข้อด้านล่าง 1 ครั้ง แล้วซ้อมซ้ำทุก 3 เดือน

## สำรองเป็นไฟล์ (สัปดาห์ละครั้ง และก่อนอัปเดตระบบทุกครั้ง)

`PROD_URL` คือ `DATABASE_PUBLIC_URL` จากหน้า Variables ของ PostgreSQL ใน Railway ใส่ใน shell เท่านั้น อย่าเก็บลง git

```bash
docker compose exec -T db pg_dump --format=custom --no-owner "$PROD_URL" > "phannara-$(date +%F).dump"
```

`pg_dump` ต้องเป็นรุ่นเดียวกับหรือใหม่กว่า PostgreSQL บน Railway
ไฟล์นี้มีข้อมูลสุขภาพของลูกค้า เก็บในที่ที่เข้ารหัสและเจ้าของร้านเข้าถึงได้คนเดียว ลบไฟล์ที่เก่ากว่า 90 วัน

## ซ้อมกู้คืน (ไม่แตะของจริง)

```bash
docker compose exec -T db createdb -U phannara phannara_restore
docker compose exec -T db pg_restore -U phannara -d phannara_restore --no-owner --exit-on-error < phannara-2026-12-24.dump
docker compose exec -T db psql -U phannara -d phannara_restore -c "SELECT count(*), sum(net), max(day) FROM jobs WHERE status = 'paid'"
docker compose exec -T db dropdb -U phannara phannara_restore
```

เทียบจำนวนงาน ยอดเงิน และวันล่าสุดกับหน้าบัญชีของร้าน ต้องตรงกัน
ซ้อมกับ backup ของ Railway: กดเมนู (⋮) ของ backup → **Restore into new service** จะได้ฐานข้อมูลแยก ของจริงไม่เปลี่ยน ตรวจเสร็จแล้วลบทิ้ง

## กู้คืนของจริง

1. บอกร้านให้หยุดใช้ระบบ และจดคิวลงกระดาษไปก่อน
2. ทำ `pg_dump` ของสภาพปัจจุบันเก็บไว้ก่อนเสมอ แม้ข้อมูลจะเสีย
3. Railway → Backups → **Restore** → ตรวจการเปลี่ยนแปลงที่ค้างไว้ → **Deploy** volume เดิมยังอยู่ในโปรเจกต์
4. เปิดหน้าบัญชีเทียบยอดวันล่าสุด แล้วลงงานที่หายไประหว่างนั้นจากกระดาษ
5. ลบข้อมูลลูกค้าที่เคยขอให้ลบอีกครั้ง (หัวข้อถัดไป)

## ลูกค้าที่ขอให้ลบข้อมูล

ระบบลบจากฐานข้อมูลและ R2 ทันที แต่ backup เก่ายังมีข้อมูลเดิมจนกว่าจะหมดอายุ (นานสุด 89 วันใน Railway)
ถ้ากู้คืนจาก backup ก่อนวันที่ลบ ลูกค้าคนนั้นจะกลับมา ให้จดวันที่และรหัสลูกค้าที่ลบไว้นอกระบบ (ไม่ต้องจดชื่อ) แล้วลบซ้ำหลังกู้คืน

## รูปใน R2

backup ของฐานข้อมูลเก็บแค่ชื่อไฟล์ ไม่มีตัวรูป ถ้ารูปใน R2 ถูกลบจะกู้จากฐานข้อมูลไม่ได้
คิว เงิน และบัญชีไม่ขึ้นกับรูป ร้านยังทำงานได้ครบ ถ้าต้องการสำรองรูปด้วย ให้คัดลอก bucket ด้วย `rclone sync` ไปที่เก็บแบบปิดอีกที่
