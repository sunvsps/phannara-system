-- true = ลืมตอกออก ระบบใส่เวลาออกให้หลังเที่ยงคืน เจ้าของร้านแก้เวลาแล้วกลับเป็น false
ALTER TABLE attendance ADD COLUMN auto_left boolean NOT NULL DEFAULT false;
