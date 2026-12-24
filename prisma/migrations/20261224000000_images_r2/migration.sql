-- รูปย้ายไปอยู่ใน Cloudflare R2 ฐานข้อมูลเก็บแค่ชื่อไฟล์
-- คอลัมน์เดิม (bytea) ยังอยู่ จนกว่าเซิร์ฟเวอร์จะย้ายรูปขึ้น R2 ให้ตอนเปิด
ALTER TABLE therapists ADD photo_key text, ADD CONSTRAINT therapists_photo_one_place CHECK (photo IS NULL OR photo_key IS NULL);
ALTER TABLE job_forms ADD image_key text, ALTER image DROP NOT NULL, ADD CONSTRAINT job_forms_image_one_place CHECK (num_nonnulls(image, image_key) = 1);
